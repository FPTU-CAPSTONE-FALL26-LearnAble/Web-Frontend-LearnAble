import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, FileSpreadsheet, Upload } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { ApiFailure } from "@/api/client";
import { importQuestions, queueMissingSubjectAudioGeneration, validateQuestionImport, type QuestionImportValidation } from "@/api/lecturer";
import { QuestionTemplateButton } from "../components/QuestionTemplateButton";
import { AudioGenerationPanel, audioGenerationKey } from "@/features/lecturer/questions/components/AudioGenerationStatus";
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

export function ImportQuestionsRoute() {
  const [params] = useSearchParams();
  const [subjectId, setSubjectId] = useState(params.get("subjectId") ?? "");
  const [importedSubjectId, setImportedSubjectId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [validation, setValidation] = useState<QuestionImportValidation | null>(null);
  const [acknowledgeWarnings, setAcknowledgeWarnings] = useState(false);
  const [error, setError] = useState("");
  const academic = useAcademicOptions();
  const subjects = academic.subjects.data?.items ?? [];
  const hasSubject = subjects.some((subject) => subject.subjectId === subjectId);
  const queryClient = useQueryClient();
  const validFile = useMemo(() => Boolean(file && /\.xlsx$/i.test(file.name)), [file]);
  const review = useMutation({ mutationFn: () => {
    if (!hasSubject || !file) throw new Error("Choose a subject and an XLSX file before validating.");
    assertExcelImportFile(file);
    return validateQuestionImport(subjectId, file);
  }, onSuccess: (result) => { setValidation(result); setAcknowledgeWarnings(false); setError(""); }, onError: (reason) => setError(failureMessage(reason, "The workbook could not be validated. Check its format and try again.")) });
  const submit = useMutation({
    mutationFn: () => importQuestions(subjectId, file!, validation!, acknowledgeWarnings),
    onSuccess: async (result) => {
      toast({ title: "Questions imported", description: `${result.importedQuestions} draft questions and ${result.importedOptions} answer options were added.` });
      setImportedSubjectId(subjectId);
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
      setFile(null); setValidation(null); setAcknowledgeWarnings(false); setError("");
    },
    onError: (reason) => setError(failureMessage(reason, "The questions could not be imported. Review the validation result and try again.")),
  });
  const chooseFile = (next: File | null) => { setFile(next); setValidation(null); setAcknowledgeWarnings(false); setError(next && !/\.xlsx$/i.test(next.name) ? "Choose an .xlsx workbook generated from the LearnAble template." : ""); };
  const changeSubject = (value: string) => { setSubjectId(value); setValidation(null); setAcknowledgeWarnings(false); setError(""); };
  const busy = review.isPending || submit.isPending;
  const issues = validation ? [...validation.errors, ...validation.warnings] : [];
  return <div className="space-y-6">
    <Breadcrumb parent="Question Bank" path="/lecturer/questions" current="Import questions" currentClassName="text-primary" />
    <PageHeading title="Import questions"><Button size="xl" variant="outline" asChild><Link to="/lecturer/questions">Back to question bank</Link></Button><QuestionTemplateButton subjects={subjects} subjectId={subjectId} onSubjectChange={changeSubject} disabled={busy} /></PageHeading>
    {error ? <div role="alert" className="flex gap-3 rounded-xl border border-destructive p-4 text-destructive"><AlertCircle className="size-5 shrink-0" aria-hidden /><p className="font-semibold">{error}</p></div> : null}
    {importedSubjectId ? <AudioGenerationPanel compact filters={{ subjectId: importedSubjectId }} /> : null}
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <Card className="shadow-none"><CardHeader><CardTitle className="flex items-center gap-2 text-primary"><Upload className="size-5" aria-hidden />Select an import file</CardTitle></CardHeader><CardContent className="space-y-5">
        <label htmlFor="question-import-subject" className="block space-y-2 text-sm font-semibold">Subject (required)<Select value={subjectId} onValueChange={changeSubject} disabled={busy || academic.subjects.isPending}><SelectTrigger id="question-import-subject" aria-required="true" aria-describedby={file && !hasSubject ? "question-import-next-step" : undefined}><SelectValue placeholder={academic.subjects.isPending ? "Loading subjects…" : "Select the subject for these questions"} /></SelectTrigger><SelectContent>{subjects.map((subject) => <SelectItem key={subject.subjectId} value={subject.subjectId}>{subject.subjectCode} · {subject.subjectNameEn ?? "Unnamed subject"}</SelectItem>)}</SelectContent></Select></label>
        {academic.subjects.isError ? <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive"><span>Subjects could not be loaded.</span><Button type="button" variant="outline" onClick={() => void academic.subjects.refetch()}>Retry subjects</Button></div> : !academic.subjects.isPending && !subjects.length ? <p role="alert" className="text-sm text-destructive">No subjects are available for import.</p> : null}
        <label htmlFor="question-import-file" className="flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-border px-6 text-center transition-colors hover:bg-accent focus-within:ring-2 focus-within:ring-ring"><FileSpreadsheet className="size-9 text-primary" aria-hidden /><span className="mt-3 font-bold">Choose a LearnAble Excel workbook</span><span className="mt-1 text-sm text-muted-foreground">Accepted format: XLSX</span><Input id="question-import-file" className="sr-only" type="file" disabled={busy} accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => chooseFile(event.target.files?.[0] ?? null)} /></label>
        {file ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4"><div className="min-w-0"><p className="truncate font-bold">{file.name}</p><p className="mt-1 text-sm text-muted-foreground">{Math.max(1, Math.round(file.size / 1024))} KB</p></div><Badge variant={validFile ? "outline" : "destructive"}>{!validFile ? "Unsupported file" : !hasSubject ? "Select a subject" : "Ready to validate"}</Badge></div> : null}
        {file && validFile && !hasSubject ? <p id="question-import-next-step" role="status" className="text-sm font-semibold text-warning-foreground">File selected. Choose its subject above to enable validation.</p> : null}
        <Button size="xl" disabled={!hasSubject || !validFile || busy} aria-describedby={file && !hasSubject ? "question-import-next-step" : undefined} onClick={() => review.mutate()}>{review.isPending ? "Validating…" : "Validate workbook"}</Button>

      </CardContent></Card>
      <aside className="space-y-5" aria-label="Import validation and help">        {validation ? <section className="space-y-4 rounded-xl border border-border bg-card p-5" aria-labelledby="validation-heading"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 id="validation-heading" className="text-lg font-bold text-primary">Validation result</h2><p className="text-sm text-muted-foreground">{validation.validRows} of {validation.totalRows} rows are valid.</p></div><Badge variant={validation.canImport ? "default" : "destructive"}>{validation.canImport ? "Ready to import" : "Needs changes"}</Badge></div>
          {validation.rows.some((row) => row.questionType === "Coding") ? <div className="space-y-2 rounded-lg border border-border p-3 text-sm"><h3 className="font-semibold">Coding questions</h3><ul className="space-y-2">{validation.rows.filter((row) => row.questionType === "Coding").map((row) => <li key={row.rowNumber} className="flex flex-wrap justify-between gap-x-3 border-t border-border pt-2"><span>Row {row.rowNumber}</span><span className="text-muted-foreground">{row.coding ? `${row.coding.languages.join(", ")} · ${row.coding.publicTestCount} public · ${row.coding.hiddenTestCount} hidden tests` : "Check Coding sheets for missing settings or tests"}</span></li>)}</ul></div> : null}
          {issues.length ? <div className="max-h-64 overflow-auto rounded-lg border border-border"><ul className="divide-y divide-border">{issues.map((issue, index) => <li key={`${issue.code}-${issue.sheet ?? "Questions"}-${issue.rowNumber}-${index}`} className="p-3 text-sm"><span className="font-bold">{issue.sheet ?? "Questions"}{issue.rowNumber ? ` · row ${issue.rowNumber}` : ""}{issue.column ? ` · ${issue.column}` : ""}</span><span className="ml-2 text-muted-foreground">{issue.message}</span></li>)}</ul></div> : <p className="flex items-center gap-2 text-sm font-semibold"><CheckCircle2 className="size-5 text-success-foreground" aria-hidden />No validation issues found.</p>}
          {validation.requiresWarningAcknowledgement ? <label htmlFor="question-import-warning" className="flex items-start gap-3 rounded-lg border border-warning-border p-4 text-sm"><Checkbox id="question-import-warning" checked={acknowledgeWarnings} onCheckedChange={(value) => setAcknowledgeWarnings(value === true)} /><span><strong>I reviewed the warnings.</strong><br /><span className="text-muted-foreground">Import the valid rows with the server validation fingerprint.</span></span></label> : null}
          <Button className="w-full" disabled={!validation.canImport || submit.isPending || (validation.requiresWarningAcknowledgement && !acknowledgeWarnings)} onClick={() => submit.mutate()}>{submit.isPending ? "Importing…" : "Import draft questions"}</Button></section> : null}<Card className="shadow-none"><CardHeader><CardTitle className="text-primary">Official template</CardTitle></CardHeader><CardContent><p className="text-sm leading-6 text-muted-foreground">Download the latest template for your subject. Keep its column names and sheets unchanged.</p></CardContent></Card>
        <Card className="shadow-none"><CardHeader><CardTitle className="text-primary">Import rules</CardTitle></CardHeader><CardContent><ul className="space-y-3 text-sm">{["Use the latest XLSX template for the selected subject", "Keep one question per row in Questions", "Supported types: Single, Multiple, Essay and Coding", "For Coding, match each Question Key across CodingSettings, CodingStarterCodes and CodingTestCases", "Add 2–20 Coding tests, including public and hidden cases", "Review validation issues before importing", "Imported questions are saved as Draft"].map((item) => <li key={item} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success-foreground" aria-hidden />{item}</li>)}</ul></CardContent></Card>
      </aside>
    </div>
  </div>;
}
