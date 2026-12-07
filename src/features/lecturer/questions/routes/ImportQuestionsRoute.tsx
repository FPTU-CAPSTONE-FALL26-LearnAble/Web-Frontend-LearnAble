import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, FileSpreadsheet, Upload } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { ApiFailure } from "@/api/client";
import { getExamPaper, getExamPaperBank, setExamPaperQuestions } from "@/api/exams";
import { importQuestions, queueMissingSubjectAudioGeneration, setQuestionStatus, validateQuestionImport, type QuestionImportValidation } from "@/api/lecturer";
import { QuestionTemplateButton } from "../components/QuestionTemplateButton";
import { AudioGenerationPanel, audioGenerationKey } from "@/features/lecturer/questions/components/AudioGenerationStatus";
import { useAuthStore } from "@/features/auth/store/authStore";
import { useAcademicOptions } from "@/features/lecturer/shared/api/useLecturerData";
import { Breadcrumb, PageHeading } from "@/features/lecturer/shared/components/Workbench";
import { Badge } from "@/shared/ui/primitives/badge";
import { Button } from "@/shared/ui/primitives/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/primitives/card";
import { Checkbox } from "@/shared/ui/primitives/checkbox";
import { Input } from "@/shared/ui/primitives/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/primitives/select";
import { toast } from "@/shared/ui/primitives/toast";
import { assertExcelImportFile } from "@/lib/excelImport";

function failureMessage(error: unknown, fallback: string) {
  if (error instanceof ApiFailure) {
    if (error.serverMessage) return error.serverMessage;
    if (error.detail.kind === "server") return [error.detail.message, ...(error.detail.errors ?? [])].filter(Boolean).join(" ") || fallback;
    if (error.detail.kind === "network") return "The server could not be reached. Check your connection and try again.";
    if (error.detail.kind === "unauthorized") return "Your session has expired. Sign in again before importing.";
    if (error.detail.kind === "parse") return "The server returned an unexpected validation response. Please try again or contact support.";
    return fallback;
  }
  if (error instanceof Error) return error.message;
  return fallback;
}

const pendingPaperKey = "learnable:pending-question-import-paper";
type PendingPaper = { paperId: string; questionIds: string[] };
function savedPendingPaper(): PendingPaper | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(pendingPaperKey) ?? "null");
    return saved && typeof saved.paperId === "string" && Array.isArray(saved.questionIds) && saved.questionIds.every((id: unknown) => typeof id === "string") ? saved : null;
  } catch {
    return null;
  }
}

export function ImportQuestionsRoute() {
  const [params] = useSearchParams();
  const purpose = params.get("purpose") === "practice" ? "Practice" : "Official";
  const bankPath = purpose === "Practice" ? "/lecturer/questions/practice" : "/lecturer/questions/exam";
  const [subjectId, setSubjectId] = useState(params.get("subjectId") ?? "");
  const [examPaperId, setExamPaperId] = useState("");
  const [importedSubjectId, setImportedSubjectId] = useState("");
  const [pendingPaper, setPendingPaper] = useState<PendingPaper | null>(savedPendingPaper);
  const [paperMessage, setPaperMessage] = useState(() => savedPendingPaper() ? "Imported questions are waiting to be added to the draft paper. Try again after their audio is ready." : "");
  useEffect(() => {
    if (pendingPaper) sessionStorage.setItem(pendingPaperKey, JSON.stringify(pendingPaper));
    else sessionStorage.removeItem(pendingPaperKey);
  }, [pendingPaper]);
  const [file, setFile] = useState<File | null>(null);
  const [validation, setValidation] = useState<QuestionImportValidation | null>(null);
  const [acknowledgeWarnings, setAcknowledgeWarnings] = useState(false);
  const [error, setError] = useState("");
  const userId = useAuthStore((state) => state.user?.id);
  const academic = useAcademicOptions();
  const subjects = academic.subjects.data?.items ?? [];
  const hasSubject = subjects.some((subject) => subject.subjectId === subjectId);
  const papersQuery = useQuery({ queryKey: ["lecturer", "import", "draft-papers"], queryFn: getExamPaperBank, enabled: hasSubject, staleTime: 60_000 });
  const draftPapers = (papersQuery.data ?? []).filter((paper) => paper.status === "Draft" && (paper.examSubject.purpose === "Practice" ? "Practice" : "Official") === purpose && paper.examSubject.subjectId === subjectId && (!userId || paper.examSubject.createdBy === userId));
  const queryClient = useQueryClient();
  const validFile = useMemo(() => Boolean(file && /\.xlsx$/i.test(file.name)), [file]);
  const addToPaper = useMutation({
    mutationFn: async ({ paperId, questionIds }: { paperId: string; questionIds: string[] }) => {
      for (const questionId of questionIds) await setQuestionStatus(questionId, "Active");
      const paper = await getExamPaper(paperId);
      const existing = paper.questions.map((question) => ({ questionId: question.questionId, maxScore: question.maxScore }));
      const existingIds = new Set(existing.map((question) => question.questionId));
      const added = questionIds.filter((id) => !existingIds.has(id));
      if (existing.length + added.length > 100) throw new Error("This paper can hold at most 100 questions. Remove some questions before trying again.");
      if (added.length) await setExamPaperQuestions(paperId, [...existing, ...added.map((questionId) => ({ questionId }))], paper.eTag);
      return added.length;
    },
    onSuccess: async (added) => {
      setPendingPaper(null);
      setPaperMessage(`${added} imported question${added === 1 ? "" : "s"} added to the draft paper.`);
      await queryClient.invalidateQueries({ queryKey: ["lecturer", "import", "draft-papers"] });
    },
    onError: (reason) => setPaperMessage(`The questions are in the Question Bank, but could not yet be added to the paper. Finish their audio and try again. ${failureMessage(reason, "")}`.trim()),
  });
  const review = useMutation({ mutationFn: () => {
    if (!hasSubject || !file) throw new Error("Choose a subject and an XLSX file before validating.");
    assertExcelImportFile(file);
    return validateQuestionImport(subjectId, file, examPaperId || undefined);
  }, onSuccess: (result) => { if ((result.purpose ?? "Official") !== purpose) { setValidation(null); setError(`Workbook purpose must be ${purpose}. Download the template for this bank.`); return; } setValidation(result); setAcknowledgeWarnings(false); setError(""); }, onError: (reason) => setError(failureMessage(reason, "The workbook could not be validated. Check its format and try again.")) });
  const submit = useMutation({
    mutationFn: () => importQuestions(subjectId, file!, validation!, acknowledgeWarnings, examPaperId || undefined),
    onSuccess: async (result) => {
      toast({ title: "Questions imported", description: `${result.importedQuestions} draft questions and ${result.importedOptions} answer options were added.` });
      setImportedSubjectId(subjectId);
      const paperId = examPaperId;
      const imported = result.items.map((item) => item.questionId);
      if (paperId && imported.length) {
        setPendingPaper({ paperId, questionIds: imported });
        setPaperMessage("Questions were imported into the Question Bank. Waiting for audio before adding them to the draft paper.");
      }
      try {
        await queueMissingSubjectAudioGeneration(subjectId);
      } catch {
        toast({
          title: "Audio generation was not queued",
          description: "The questions were imported successfully, so do not import them again. Use the retry button in Audio generation.",
          variant: "error",
        });
      }
      await queryClient.invalidateQueries({ queryKey: audioGenerationKey });
      await queryClient.invalidateQueries({ queryKey: ["lecturer", "question-bank"] });
      await queryClient.invalidateQueries({ queryKey: ["lecturer", "import", "draft-papers"] });
      setFile(null); setValidation(null); setAcknowledgeWarnings(false); setError("");
      if (paperId && imported.length) addToPaper.mutate({ paperId, questionIds: imported });
    },
    onError: (reason) => setError(failureMessage(reason, "The questions could not be imported. Review the validation result and try again.")),
  });
  const chooseFile = (next: File | null) => { setFile(next); setValidation(null); setAcknowledgeWarnings(false); setError(next && !/\.xlsx$/i.test(next.name) ? "Choose an .xlsx workbook generated from the LearnAble template." : ""); };
  const changeSubject = (value: string) => { setSubjectId(value); setExamPaperId(""); setValidation(null); setAcknowledgeWarnings(false); setError(""); };
  const changePaper = (value: string) => { setExamPaperId(value === "none" ? "" : value); setValidation(null); setAcknowledgeWarnings(false); setError(""); };
  const busy = review.isPending || submit.isPending;
  const issues = validation ? [...validation.errors, ...validation.warnings] : [];
  return <div className="space-y-6">
    <Breadcrumb parent="Question Bank" path={bankPath} current="Import questions" currentClassName="text-primary" />
    <PageHeading title="Import questions"><Button size="exam-compact" variant="outline" asChild><Link to={bankPath}>Back to question bank</Link></Button><QuestionTemplateButton purpose={purpose} subjects={subjects} subjectId={subjectId} examPaperId={examPaperId || undefined} onSubjectChange={changeSubject} disabled={busy} /></PageHeading>
    {error ? <div role="alert" className="flex gap-3 rounded-xl border border-destructive p-4 text-destructive"><AlertCircle className="size-5 shrink-0" aria-hidden /><p className="font-semibold">{error}</p></div> : null}
    {paperMessage ? <div role="status" className="space-y-3 rounded-xl border border-border bg-card p-4"><p className="font-semibold">{paperMessage}</p>{pendingPaper ? <Button disabled={addToPaper.isPending} onClick={() => addToPaper.mutate(pendingPaper)}>{addToPaper.isPending ? "Checking questions…" : "Try adding to paper"}</Button> : null}</div> : null}
    {importedSubjectId ? <AudioGenerationPanel compact filters={{ subjectId: importedSubjectId }} /> : null}
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <Card className="shadow-none"><CardHeader><CardTitle className="flex items-center gap-2 text-primary"><Upload className="size-5" aria-hidden />Select an import file</CardTitle></CardHeader><CardContent className="space-y-5">
        <div className="grid items-start gap-4 md:grid-cols-2">
          <div className="min-w-0 space-y-2">
            <label htmlFor="question-import-subject" className="block text-sm font-semibold">Subject (required)</label>
            <Select value={subjectId} onValueChange={changeSubject} disabled={busy || academic.subjects.isPending}>
              <SelectTrigger id="question-import-subject" size="exam" className="w-full" aria-required="true" aria-describedby={file && !hasSubject ? "question-import-next-step" : undefined}>
                <SelectValue placeholder={academic.subjects.isPending ? "Loading subjects…" : "Select a subject"} />
              </SelectTrigger>
              <SelectContent position="popper">
                {subjects.map((subject) => <SelectItem key={subject.subjectId} value={subject.subjectId}><span className="font-semibold">{subject.subjectCode}</span><span className="text-muted-foreground">{subject.subjectNameEn ?? "Unnamed subject"}</span></SelectItem>)}
              </SelectContent>
            </Select>
            {academic.subjects.isError ? <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive"><span>Subjects could not be loaded.</span><Button type="button" variant="outline" onClick={() => void academic.subjects.refetch()}>Retry subjects</Button></div> : !academic.subjects.isPending && !subjects.length ? <p role="alert" className="text-sm text-destructive">No subjects are available for import.</p> : null}
          </div>
          <div className="min-w-0 space-y-2">
            <label htmlFor="question-import-paper" className="block text-sm font-semibold">Add to a draft paper (optional)</label>
            <Select value={hasSubject ? examPaperId || "none" : ""} onValueChange={changePaper} disabled={!hasSubject || busy || papersQuery.isPending}>
              <SelectTrigger id="question-import-paper" size="exam" className="w-full"><SelectValue placeholder={!hasSubject ? "Select a subject first" : papersQuery.isPending ? "Loading draft papers…" : "Import questions only"} /></SelectTrigger>
              <SelectContent position="popper"><SelectItem value="none">Import questions only</SelectItem>{draftPapers.map((paper) => <SelectItem key={paper.examPaperId} value={paper.examPaperId}>{paper.paperCode || paper.name || "Untitled paper"}</SelectItem>)}</SelectContent>
            </Select>
            {papersQuery.isError ? <p role="alert" className="text-sm text-destructive">Draft papers could not be loaded. You can still import questions without a paper.</p> : null}
          </div>
        </div>
        {hasSubject && examPaperId ? <p className="text-xs text-muted-foreground">The Exam sheet updates this paper’s scenario and instructions. Imported questions are added after their audio is ready; you can retry here if they are still being processed.</p> : null}
        <label htmlFor="question-import-file" className="flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-border px-6 text-center transition-colors hover:bg-accent focus-within:ring-2 focus-within:ring-ring"><FileSpreadsheet className="size-9 text-primary" aria-hidden /><span className="mt-3 font-bold">Choose a LearnAble Excel workbook</span><span className="mt-1 text-sm text-muted-foreground">Accepted format: XLSX</span><Input id="question-import-file" className="sr-only" type="file" disabled={busy} accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => chooseFile(event.target.files?.[0] ?? null)} /></label>
        {file ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4"><div className="min-w-0"><p className="truncate font-bold">{file.name}</p><p className="mt-1 text-sm text-muted-foreground">{Math.max(1, Math.round(file.size / 1024))} KB</p></div><Badge variant={validFile ? "outline" : "destructive"}>{!validFile ? "Unsupported file" : !hasSubject ? "Select a subject" : "Ready to validate"}</Badge></div> : null}
        {file && validFile && !hasSubject ? <p id="question-import-next-step" role="status" className="text-sm font-semibold text-warning-foreground">File selected. Choose its subject above to enable validation.</p> : null}
        <Button size="exam-compact" disabled={!hasSubject || !validFile || busy} aria-describedby={file && !hasSubject ? "question-import-next-step" : undefined} onClick={() => review.mutate()}>{review.isPending ? "Validating…" : "Validate workbook"}</Button>

      </CardContent></Card>
      <aside className="space-y-5" aria-label="Import validation and help">        {validation ? <section className="space-y-4 rounded-xl border border-border bg-card p-5" aria-labelledby="validation-heading"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 id="validation-heading" className="text-lg font-bold text-primary">Validation result</h2><p className="text-sm text-muted-foreground">{validation.validRows} of {validation.totalRows} rows are valid.</p></div><Badge variant={validation.canImport ? "default" : "destructive"}>{validation.canImport ? "Ready to import" : "Needs changes"}</Badge></div>
          {examPaperId && (validation.scenario || validation.instructions) ? <div className="space-y-2 rounded-lg border border-border p-3 text-sm"><p className="font-bold">Paper content to update</p>{validation.scenario ? <p className="whitespace-pre-wrap"><strong>Scenario:</strong> {validation.scenario}</p> : null}{validation.instructions ? <p className="whitespace-pre-wrap"><strong>Instructions:</strong> {validation.instructions}</p> : null}</div> : null}
          {validation.rows.some((row) => row.questionType === "Coding") ? <div className="space-y-2 rounded-lg border border-border p-3 text-sm"><h3 className="font-semibold">Coding questions</h3><ul className="space-y-2">{validation.rows.filter((row) => row.questionType === "Coding").map((row) => <li key={row.rowNumber} className="flex flex-wrap justify-between gap-x-3 border-t border-border pt-2"><span>Row {row.rowNumber}</span><span className="text-muted-foreground">{row.coding ? `${row.coding.languages.join(", ")} · ${row.coding.publicTestCount} public · ${row.coding.hiddenTestCount} hidden tests` : "Check Coding sheets for missing settings or tests"}</span></li>)}</ul></div> : null}
          {issues.length ? <div className="max-h-64 overflow-auto rounded-lg border border-border"><ul className="divide-y divide-border">{issues.map((issue, index) => <li key={`${issue.code}-${issue.sheet ?? "Questions"}-${issue.rowNumber}-${index}`} className="p-3 text-sm"><span className="font-bold">{issue.sheet ?? "Questions"}{issue.rowNumber ? ` · row ${issue.rowNumber}` : ""}{issue.column ? ` · ${issue.column}` : ""}</span><span className="ml-2 text-muted-foreground">{issue.message}</span></li>)}</ul></div> : <p className="flex items-center gap-2 text-sm font-semibold"><CheckCircle2 className="size-5 text-success-foreground" aria-hidden />No validation issues found.</p>}
          {validation.requiresWarningAcknowledgement ? <label htmlFor="question-import-warning" className="flex items-start gap-3 rounded-lg border border-warning-border p-4 text-sm"><Checkbox id="question-import-warning" checked={acknowledgeWarnings} onCheckedChange={(value) => setAcknowledgeWarnings(value === true)} /><span><strong>I reviewed the warnings.</strong><br /><span className="text-muted-foreground">Import the valid rows with the server validation fingerprint.</span></span></label> : null}
          <Button className="w-full" disabled={!validation.canImport || submit.isPending || (Boolean(examPaperId) && validation.paperRevision == null) || (validation.requiresWarningAcknowledgement && !acknowledgeWarnings)} onClick={() => submit.mutate()}>{submit.isPending ? "Importing…" : "Import draft questions"}</Button></section> : null}<Card className="shadow-none"><CardHeader><CardTitle className="text-primary">Official templates</CardTitle></CardHeader><CardContent><p className="text-sm leading-6 text-muted-foreground">Choose Single/Multiple/Essay, Coding, or PlantUML (SWR). Keep the downloaded workbook’s columns and sheets unchanged.</p></CardContent></Card>
        <Card className="shadow-none"><CardHeader><CardTitle className="text-primary">Import rules</CardTitle></CardHeader><CardContent><ul className="space-y-3 text-sm">{["Use the latest XLSX template for the selected subject", "Keep one question per row in Questions", "Supported types: Single, Multiple, Essay and Coding", "For Coding, match each Question Key across CodingSettings, CodingStarterCodes and CodingTestCases", "Add 2–20 Coding tests, including public and hidden cases", "Review validation issues before importing", "Imported questions are saved as Draft"].map((item) => <li key={item} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success-foreground" aria-hidden />{item}</li>)}</ul></CardContent></Card>
      </aside>
    </div>
  </div>;
}
