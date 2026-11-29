import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { downloadQuestionImportTemplate } from "@/api/lecturer";
import { describeError } from "@/app/providers";
import { Button } from "@/shared/ui/primitives/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/shared/ui/primitives/dialog";
import { toast } from "@/shared/ui/primitives/toast";
import { saveImportTemplate } from "@/lib/excelImport";
import { ChoiceField } from "./QuestionFields";

type Subject = { subjectId: string; subjectCode: string; subjectNameEn?: string | null };

export function QuestionTemplateButton({ subjects, subjectId = "", onSubjectChange, disabled = false, label = "Download Excel template" }: {
  subjects: Subject[]; subjectId?: string; onSubjectChange?: (id: string) => void; disabled?: boolean; label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState("");
  const download = useMutation({
    mutationFn: downloadQuestionImportTemplate,
    onSuccess: ({ blob, fileName }, id) => {
      saveImportTemplate({ blob, fileName }, "LearnAble-question-import-template.xlsx");
      if (id !== subjectId) onSubjectChange?.(id);
      setOpen(false);
    },
    onError: (error) => toast({ title: "Template could not be downloaded", description: describeError(error), variant: "error" }),
  });
  return <>
    <Button type="button" size="xl" variant="outline" aria-label={download.isPending ? "Downloading Excel template" : "Download Excel template"} disabled={disabled || !subjects.length || download.isPending} onClick={() => {
      if (subjects.some((subject) => subject.subjectId === subjectId)) download.mutate(subjectId);
      else { setSelected(""); setOpen(true); }
    }}><Download aria-hidden />{download.isPending ? "Downloading…" : label}</Button>
    <Dialog open={open} onOpenChange={(value) => { if (!download.isPending) setOpen(value); }}>
      <DialogContent>
        <DialogHeader><DialogTitle variant="accent">Download question template</DialogTitle><DialogDescription>Select a subject to get its current topics and exam types.</DialogDescription></DialogHeader>
        <ChoiceField label="Template subject" value={selected} placeholder="Select a subject" disabled={download.isPending} options={subjects.map((subject) => ({ value: subject.subjectId, label: `${subject.subjectCode} · ${subject.subjectNameEn ?? "Unnamed subject"}` }))} onChange={setSelected} />
        <DialogFooter><Button type="button" size="xl" disabled={!selected || download.isPending} onClick={() => download.mutate(selected)}>{download.isPending ? "Downloading…" : "Download template"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
