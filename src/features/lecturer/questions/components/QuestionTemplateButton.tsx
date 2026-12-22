import { useState } from "react";
import { cn } from "@/shared/ui/cn";
import { useMutation } from "@tanstack/react-query";
import { Download, FileCode2, FileQuestion, Shapes } from "lucide-react";
import { downloadQuestionImportTemplate } from "@/api/lecturer";
import { describeError } from "@/app/providers";
import { Button } from "@/shared/ui/primitives/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/features/shared/AcademicDialog";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/primitives/select";
import { toast } from "@/shared/ui/primitives/toast";
import { saveImportTemplate } from "@/lib/excelImport";
import { prepareQuestionImportTemplate, type QuestionImportTemplateKind } from "../model/questionImportTemplate";
import { ChoiceField } from "./QuestionFields";

type Subject = { subjectId: string; subjectCode: string; subjectNameEn?: string | null };

const templateNames: Record<QuestionImportTemplateKind, string> = {
  general: "Single, Multiple & Essay",
  coding: "Coding",
  plantuml: "PlantUML (SWR)",
};

export function QuestionTemplateButton({ subjects, subjectId = "", examPaperId, purpose, triggerClassName, onSubjectChange, disabled = false, label = "Download Excel template" }: {
  subjects: Subject[]; triggerClassName?: string; purpose?: "Official" | "Practice"; subjectId?: string; examPaperId?: string; onSubjectChange?: (id: string) => void; disabled?: boolean; label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState("");
  const [kind, setKind] = useState<QuestionImportTemplateKind>("general");
  const download = useMutation({
    mutationFn: async ({ id, templateKind }: { id: string; templateKind: QuestionImportTemplateKind }) => {
      const result = await downloadQuestionImportTemplate(id, examPaperId, purpose);
      return prepareQuestionImportTemplate(result.blob, templateKind);
    },
    onSuccess: (blob, { id, templateKind }) => {
      const code = subjects.find((subject) => subject.subjectId === id)?.subjectCode ?? "questions";
      saveImportTemplate({ blob, fileName: `LearnAble-${code}-${templateKind}-template-v6.xlsx` }, "LearnAble-question-import-template.xlsx");
      if (id !== subjectId) onSubjectChange?.(id);
      setOpen(false);
    },
    onError: (error) => toast({ title: "Template could not be downloaded", description: describeError(error), variant: "error" }),
  });
  const choose = (templateKind: QuestionImportTemplateKind) => {
    setKind(templateKind);
    if (subjects.some((subject) => subject.subjectId === subjectId)) download.mutate({ id: subjectId, templateKind });
    else { setSelected(""); setOpen(true); }
  };
  return <>
    <Select value="" onValueChange={(value) => choose(value as QuestionImportTemplateKind)} disabled={disabled || !subjects.length || download.isPending}>
      <SelectTrigger size="exam" aria-label="Download Excel template" className={cn("min-w-48", triggerClassName)}><Download aria-hidden /><SelectValue placeholder={download.isPending ? "Downloading…" : label} /></SelectTrigger>
      <SelectContent position="popper" align="end"><SelectGroup>
        <SelectItem className="min-h-11" value="general"><FileQuestion className="text-primary" aria-hidden />Single, Multiple & Essay</SelectItem>
        <SelectItem className="min-h-11" value="coding"><FileCode2 className="text-primary" aria-hidden />Coding</SelectItem>
        <SelectItem className="min-h-11" value="plantuml"><Shapes className="text-primary" aria-hidden />PlantUML (SWR)</SelectItem>
      </SelectGroup></SelectContent>
    </Select>
    <Dialog open={open} onOpenChange={(value) => { if (!download.isPending) setOpen(value); }}>
      <DialogContent>
        <DialogHeader><DialogTitle variant="accent">Download {templateNames[kind]} template</DialogTitle><DialogDescription>Select a subject to get its current topics and exam types.</DialogDescription></DialogHeader>
        <ChoiceField label="Template subject" value={selected} placeholder="Select a subject" disabled={download.isPending} options={subjects.map((subject) => ({ value: subject.subjectId, label: `${subject.subjectCode} · ${subject.subjectNameEn ?? "Unnamed subject"}` }))} onChange={setSelected} />
        <DialogFooter><Button type="button" size="exam-compact" disabled={!selected || download.isPending} onClick={() => download.mutate({ id: selected, templateKind: kind })}>{download.isPending ? "Downloading…" : "Download template"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
