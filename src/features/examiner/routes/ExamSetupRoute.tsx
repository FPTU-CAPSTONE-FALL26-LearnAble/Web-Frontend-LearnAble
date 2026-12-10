/* eslint-disable jsx-a11y/label-has-associated-control -- Radix checkbox labels provide the accessible control name. */
import { ChoiceSelect, RequiredMark } from "@/components/workbench/Fields";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowRight, BookOpenCheck, FileText, Shuffle } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { getQuestions, getSemesters, getSubjects } from "@/api/catalog";
import { createExamPaper, createExamSubject, getExamSubject, getExamPaper, getExamTypes, updateExamPaper, updateExamSubject, type CreateExamSubjectInput } from "@/api/exams";
import { useExpiredSession } from "@/features/auth/hooks/useExpiredSession";
import { activeExamTypes, buildExamTypeOptions, formatExamTypeCode, formatExamTypeName } from "@/lib/examTypeLabel";
import { PREPARATION_STEPS, practicePreparationSteps, usePreparationPaths } from "@/features/examiner/workflow/preparationPaths";
import { emptyExamPreparation, useExamPreparationDraft, type ExamPreparationDraft } from "@/features/examiner/workflow/examPreparation";
import { summarisePlan } from "@/features/examiner/workflow/examPlan";
import { operation } from "@/features/examiner/workflow/operationProgress";
import { ApiNotice, Field, PreparationHeader, PreparationSteps } from "@/features/examiner/workflow/PreparationShell";
import { Button } from "@/shared/ui/primitives/button";
import { Checkbox } from "@/shared/ui/primitives/checkbox";
import { Input } from "@/shared/ui/primitives/input";
import { Textarea } from "@/shared/ui/primitives/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/primitives/select";
import { SubjectSearchSelect } from "@/features/examiner/components/SubjectSearchSelect";
import { fetchAllPages } from "@/api/pagination";
import { toast } from "@/shared/ui/primitives/toast";
import { ApiFailure } from "@/api/client";
import { subjectSnapshot, paperSnapshot, safeDraftETag } from "@/features/examiner/workflow/draftConcurrency";


function creationErrorMessage(error: unknown, practice = false) {
  if (error instanceof ApiFailure && error.detail.kind === "server" && error.detail.status === 412) return "This draft changed on the server. Your edits are kept. Load the latest saved data, review it, then save again.";
  if (!(error instanceof ApiFailure)) return practice ? "The practice paper could not be created. Please try again." : "The exam could not be created. Please try again.";
  if (error.detail.kind === "network") return "The server could not be reached. Check your connection and try again.";
  if (error.detail.kind === "unauthorized") return "Your session has expired. Sign in again before creating the paper.";
  if (error.detail.kind === "not_found") return "Backend returned 404: one of the selected academic records no longer exists.";
  if (error.detail.kind === "parse") return "The Backend response could not be read. Please report this response-format issue.";
  const details = [error.detail.message, ...(error.detail.errors ?? [])].filter(Boolean).join(" ");
  return `Backend returned ${error.detail.status}${details ? `: ${details}` : "."}`;
}

const blankIfZero = (value: number) => (value > 0 ? String(value) : "");

/** A numeric field that drops leading zeros once the person leaves it, so "090" reads as 90. */
function numberText(value: number) {
  return Number.isFinite(value) ? String(value) : "";
}

function examSubjectInput(draft: ExamPreparationDraft): CreateExamSubjectInput {
  return {
    subjectId: draft.subjectId, semesterId: draft.semesterId, examTypeId: draft.examTypeId,
    purpose: draft.purpose, name: draft.name.trim(), instructions: draft.instructions.trim(),
    durationMinutes: draft.durationMinutes, passScore: draft.passScore,
    shuffleQuestions: draft.shuffleQuestions, shuffleOptions: draft.shuffleOptions,
    scoringPolicy: draft.scoringPolicy,
    cameraRequired: draft.purpose === "Practice" ? false : draft.cameraRequired,
    cameraUnavailablePolicy: draft.cameraUnavailablePolicy,
  };
}

function SectionTitle({ step, title, hint }: { step: number; title: string; hint?: string }) {
  return (
    <div className="flex items-start gap-3">
      <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{step}</span>
      <div>
        <h3 className="text-base font-semibold">{title}</h3>
        {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
      </div>
    </div>
  );
}

/** A switch laid out as a card, so the whole card is the click target and the effect is spelled out. */
function PolicyToggle({ icon, title, description, checked, onChange }: {
  icon: ReactNode;
  title: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${checked ? "border-primary bg-primary/5" : "border-border bg-background hover:bg-muted/50"}`}>
      <Checkbox className="mt-0.5" checked={checked} onCheckedChange={(value) => onChange(value === true)} />
      <span className="min-w-0">
        <span className="flex items-center gap-2 font-semibold">{icon}{title}</span>
        <span className="mt-1 block text-sm font-normal text-muted-foreground">{description}</span>
      </span>
    </label>
  );
}

export function ExamSetupRoute() {
  const navigate = useNavigate();
  const [conflict, setConflict] = useState(false);
  const paths = usePreparationPaths();
  const { draft, setDraft, reset } = useExamPreparationDraft();
  const [params, setParams] = useSearchParams();
  const subjects = useQuery({ queryKey: ["catalog", "subjects"], queryFn: () => fetchAllPages((PageNumber, PageSize) => getSubjects({ PageNumber, PageSize })) });
  const semesters = useQuery({ queryKey: ["catalog", "semesters"], queryFn: () => getSemesters() });
  const examTypes = useQuery({ queryKey: ["exam-types"], queryFn: getExamTypes });
  const practice = draft.purpose === "Practice";
  const practiceQuestions = useQuery({ queryKey: ["practice-question-sources", draft.subjectId], queryFn: () => fetchAllPages((PageNumber, PageSize) => getQuestions({ Purpose: "Practice", SubjectId: draft.subjectId, PageNumber, PageSize })), enabled: practice && Boolean(draft.subjectId) });
  const selectedSubject = subjects.data?.items.find((item) => item.subjectId === draft.subjectId);
  const selectedSemester = semesters.data?.items.find((item) => item.semesterId === draft.semesterId);
  const selectedExamType = examTypes.data?.find((item) => item.examTypeId === draft.examTypeId);
  // ?edit=1 opens an existing paper; ?new=1 starts a fresh workflow.
  // Returning between steps without either flag preserves the current draft.
  const wantsEdit = params.get("edit") === "1";
  const editing = draft.editingPaper && wantsEdit;
  const startingNew = params.get("new") === "1" && !wantsEdit;
  useEffect(() => {
    if (!startingNew) return;
    const practice = params.get("purpose") === "practice";
    setDraft({ ...emptyExamPreparation, purpose: practice ? "Practice" : "Official", cameraRequired: !practice });
    const next = new URLSearchParams(params);
    next.delete("new");
    setParams(next, { replace: true });
  }, [startingNew, params, setParams, setDraft]);
  const requestedPurposeApplied = useRef(false);
  useEffect(() => {
    if (startingNew || requestedPurposeApplied.current || wantsEdit || params.get("purpose") !== "practice") return;
    requestedPurposeApplied.current = true;
    if (draft.purpose !== "Practice") setDraft({ ...emptyExamPreparation, purpose: "Practice", cameraRequired: false });
  }, [draft.purpose, params, setDraft, wantsEdit, startingNew]);
  const activeTypes = activeExamTypes(examTypes.data ?? []);
  const sourceIds = new Set(practiceQuestions.data?.items.map(question => question.examTypeId));
  const purposeExamTypes = practice && !editing && practiceQuestions.isSuccess && sourceIds.size ? activeTypes.filter(type => sourceIds.has(type.examTypeId)) : activeTypes;
  const sourceCodes = purposeExamTypes.map(type => formatExamTypeCode(type));
  const sourceOptions = buildExamTypeOptions(purposeExamTypes).map((option, index) => practice ? {
    ...option, label: `${sourceCodes[index]} question bank${sourceCodes.filter(code => code === sourceCodes[index]).length > 1 ? ` (${option.label})` : ""}`,
  } : option);
  useEffect(() => {
    if (!practice || editing || startingNew || !draft.subjectId || !practiceQuestions.isSuccess || purposeExamTypes.length !== 1 || draft.examTypeId) return;
    setDraft(current => ({ ...current, examTypeId: purposeExamTypes[0].examTypeId }));
  }, [practice, editing, startingNew, draft.subjectId, draft.examTypeId, practiceQuestions.isSuccess, purposeExamTypes, setDraft]);
  const steps = draft.purpose === "Practice" ? practicePreparationSteps : PREPARATION_STEPS;
  useEffect(() => {
    if (draft.editingPaper && !wantsEdit && !startingNew) reset();
  }, [draft.editingPaper, wantsEdit, startingNew, reset]);
  useEffect(() => {
    // An existing paper keeps its own code and name; only a new paper gets suggestions.
    if (startingNew || editing || !selectedSubject || (!practice && (!selectedSemester || !selectedExamType))) return;
    // The Backend marks non-production records, such as "Final (development)" with code DEV_FINAL.
    // A paper code and name are read by people, so they use the cleaned-up wording.
    const code = practice ? `${selectedSubject.subjectCode}-PRAC-01`.toUpperCase() : `${selectedSubject.subjectCode}-${formatExamTypeCode(selectedExamType!)}-${selectedSemester!.semesterCode}-01`.toUpperCase();
    const name = practice ? `${selectedSubject.subjectCode} Practice 1` : `${selectedSubject.subjectCode} ${formatExamTypeName(selectedExamType!)} ${selectedSemester!.semesterCode} Paper 1`;
    // Drafts saved by earlier versions hold the raw wording; replace those too, but never a value the person typed.
    const oldCode = `${selectedSubject.subjectCode}-${selectedExamType?.code ?? "EXAM"}-${selectedSemester?.semesterCode}-01`.toUpperCase();
    const oldName = `${selectedSubject.subjectCode} ${selectedExamType?.name ?? "Exam"} ${selectedSemester?.semesterCode} Paper 1`;
    setDraft((current) => {
      const previousPaper = current.automaticPaper ?? { code: "", name: "", title: "" };
      const previousTitle = previousPaper.title;
      const codeIsAutomatic = !current.paperCode.trim() || current.paperCode === previousPaper.code || current.paperCode === oldCode;
      const nameIsAutomatic = !current.paperName.trim() || current.paperName === previousPaper.name || current.paperName === oldName;
      const nextCode = codeIsAutomatic ? code : current.paperCode;
      const titleIsAutomatic = !current.name.trim() || current.name === previousTitle;
      const nextName = nameIsAutomatic ? practice && !titleIsAutomatic ? current.name : name : current.paperName;
      const replacingAutomaticTitle = Boolean(previousTitle) && current.name === previousTitle;
      const nextTitle = practice && titleIsAutomatic ? name : !practice && replacingAutomaticTitle ? `${selectedSubject.subjectCode} ${formatExamTypeName(selectedExamType!)}` : current.name;
      const automaticPaper = { code, name, title: practice ? name : `${selectedSubject.subjectCode} ${formatExamTypeName(selectedExamType!)}` };
      const sameSuggestion = previousPaper.code === code && previousPaper.name === name && previousTitle === automaticPaper.title;
      return nextCode === current.paperCode && nextName === current.paperName && nextTitle === current.name && sameSuggestion
        ? current
        : { ...current, name: nextTitle, paperCode: nextCode, paperName: nextName, automaticPaper };
    });
  }, [startingNew, editing, practice, selectedSubject, selectedSemester, selectedExamType, setDraft]);
  useExpiredSession(subjects.error || semesters.error || examTypes.error);
  const create = useMutation({
    mutationFn: async () => {
      if (editing) {
        operation.start(practice ? "Saving the practice draft" : "Saving the draft exam", ["Updating the exam configuration", "Updating the paper details"]);
        // Validate both resources before writing either. A revision-only change is safe
        // only when the saved content is unchanged; never overwrite another editor.
        const [latestSubject, latestPaper] = await Promise.all([getExamSubject(draft.examSubjectId), getExamPaper(draft.examPaperId)]);
        const subjectETag = safeDraftETag(draft.examSubjectETag, latestSubject.eTag, draft.savedSubject, subjectSnapshot(latestSubject));
        const paperETag = safeDraftETag(draft.paperETag, latestPaper.eTag, draft.savedPaper, paperSnapshot(latestPaper));
        const subject = await updateExamSubject(draft.examSubjectId, examSubjectInput(draft), subjectETag);
        setDraft((current) => ({ ...current, examSubjectETag: subject.eTag ?? "", savedSubject: subjectSnapshot(subject) }));
        operation.step(1);
        const paper = await updateExamPaper(draft.examPaperId, { paperCode: draft.paperCode.trim(), name: draft.paperName.trim(), scenario: draft.paperScenario.trim(), instructions: draft.paperInstructions.trim(), preserveQuestionOrder: draft.preserveQuestionOrder }, paperETag);
        return { examSubjectId: draft.examSubjectId, paper };
      }
      let examSubjectId = draft.examSubjectId;
      operation.start(practice ? "Creating the practice draft" : "Creating the draft exam", examSubjectId ? ["Creating the draft paper"] : ["Saving the exam configuration", "Creating the draft paper"]);
      if (!examSubjectId) {
        const examSubject = await createExamSubject(examSubjectInput(draft));
        examSubjectId = examSubject.examSubjectId;
        setDraft((current) => ({ ...current, examSubjectId, examSubjectETag: examSubject.eTag ?? "", savedSubject: subjectSnapshot(examSubject) }));
      }
      if (!draft.examSubjectId) operation.step(1);
      const paper = await createExamPaper(examSubjectId, { paperCode: draft.paperCode.trim(), name: draft.paperName.trim(), scenario: draft.paperScenario.trim(), instructions: draft.paperInstructions.trim(), preserveQuestionOrder: draft.preserveQuestionOrder });
      return { examSubjectId, paper };
    },
    onError: (error) => { setConflict(error instanceof ApiFailure && error.detail.kind === "server" && error.detail.status === 412); operation.fail(creationErrorMessage(error, practice)); },
    onSuccess: async ({ examSubjectId, paper }) => {
      operation.finish(practice ? editing ? "The practice draft was updated." : "The practice draft was created." : editing ? "The draft exam was updated." : "The draft exam and its paper were created.");
      setConflict(false);
      setDraft((current) => ({ ...current, examSubjectId, examPaperId: paper.examPaperId, paperETag: paper.eTag ?? "", savedPaper: paperSnapshot(paper) }));
      // Creating/updating a paper can bump its parent subject revision. Only refresh
      // the token when its saved content still matches our baseline.
      const refreshedSubject = await getExamSubject(examSubjectId).catch(() => null);
      if (refreshedSubject) setDraft((current) => current.examSubjectId === examSubjectId && current.savedSubject && JSON.stringify(current.savedSubject) === JSON.stringify(subjectSnapshot(refreshedSubject)) ? { ...current, examSubjectETag: refreshedSubject.eTag ?? "" } : current);
      toast(editing
        ? { title: practice ? "Practice draft updated" : "Draft exam updated", description: "Continue to review or change the questions of this paper." }
        : { title: practice ? "Practice draft created" : "Draft exam created", description: "Continue by selecting questions for the new paper." });
      navigate(paths.questions);
    },
  });
  const reloadLatest = useMutation({
    mutationFn: () => Promise.all([getExamSubject(draft.examSubjectId), getExamPaper(draft.examPaperId)]),
    onSuccess: ([subject, paper]) => {
      setDraft((current) => ({ ...current,
        subjectId: subject.subjectId, semesterId: subject.semesterId, examTypeId: subject.examTypeId,
        purpose: subject.purpose === "Practice" ? "Practice" : "Official", name: subject.name ?? "", instructions: subject.instructions ?? "",
        durationMinutes: subject.durationMinutes, passScore: subject.passScore, shuffleQuestions: subject.shuffleQuestions, shuffleOptions: subject.shuffleOptions,
        scoringPolicy: subject.scoringPolicy as ExamPreparationDraft["scoringPolicy"], cameraRequired: subject.cameraRequired,
        cameraUnavailablePolicy: subject.cameraUnavailablePolicy as ExamPreparationDraft["cameraUnavailablePolicy"],
        paperCode: paper.paperCode ?? "", paperName: paper.name ?? "", paperScenario: paper.scenario ?? "", paperInstructions: paper.instructions ?? "", preserveQuestionOrder: paper.preserveQuestionOrder ?? false,
        examSubjectETag: subject.eTag ?? "", paperETag: paper.eTag ?? "", savedSubject: subjectSnapshot(subject), savedPaper: paperSnapshot(paper),
        selectedQuestions: paper.questions.map((question) => ({ questionId: question.questionId, maxScore: question.maxScore ?? 0 })),
      }));
      setConflict(false); create.reset();
    },
  });
  const missingFields = [...new Set([
    !draft.subjectId && "Subject",
    !draft.semesterId && "Semester",
    (!draft.examTypeId || !purposeExamTypes.some((item) => item.examTypeId === draft.examTypeId)) && (practice ? "Question source" : "Active exam type"),
    !draft.name.trim() && (practice ? "Practice title" : "Exam name"),
    !draft.paperCode.trim() && (practice ? "Practice code" : "Paper code"),
    !draft.paperName.trim() && (practice ? "Practice title" : "Paper name"),
    (!Number.isFinite(draft.durationMinutes) || draft.durationMinutes <= 0) && "Valid duration",
    (!Number.isFinite(draft.passScore) || draft.passScore < 0) && "Valid pass score",
  ].filter((item): item is string => Boolean(item)))];
  const ready = missingFields.length === 0 && (!practice || editing || !practiceQuestions.isError);
  const pending = subjects.isPending || semesters.isPending || examTypes.isPending || (practice && Boolean(draft.subjectId) && practiceQuestions.isPending);
  const error = subjects.error || semesters.error || examTypes.error;
  // Changing a new exam starts the draft over; an existing Draft keeps its records and its questions.
  const updateConfiguration = (patch: Partial<typeof draft>) => setDraft((current) => editing
    ? { ...current, ...patch }
    : { ...current, ...patch, examSubjectId: "", examPaperId: "", paperETag: "", selectedQuestions: [] });
  const plan = summarisePlan(draft);
  const summary: Array<[string, string]> = [
    ["Purpose", draft.purpose === "Practice" ? "Practice" : "Official exam"],
    ["Subject", selectedSubject ? `${selectedSubject.subjectCode} · ${selectedSubject.subjectNameEn ?? "Unnamed subject"}` : "Not chosen"],
    ["Semester", selectedSemester ? `${selectedSemester.semesterName} · ${selectedSemester.academicYear}` : "Not chosen"],
    [practice ? "Question source" : "Exam type", selectedExamType ? practice ? `${formatExamTypeCode(selectedExamType)} question bank` : formatExamTypeName(selectedExamType) : "Not chosen"],
    ["Duration", Number.isFinite(draft.durationMinutes) && draft.durationMinutes > 0 ? `${draft.durationMinutes} minutes` : "Not set"],
    ["Pass score", Number.isFinite(draft.passScore) ? String(draft.passScore) : "Not set"],
    ["Questions", draft.plannedQuestionCount > 0 ? `${draft.plannedQuestionCount}${draft.pointsPerQuestion > 0 ? ` × ${draft.pointsPerQuestion} points` : ""}` : "Not planned"],
    ["Total score", plan.complete ? `${plan.totalScore} points` : "Not planned"],
  ];
  return <main className="space-y-6">
    <PreparationHeader title={editing ? practice ? "Edit practice paper" : "Edit draft exam and paper" : draft.purpose === "Practice" ? "Create practice paper" : "Create exam and paper"} />
    <PreparationSteps steps={steps} current={0} />
    {error ? <ApiNotice tone="error">{practice ? "Practice configuration could not be loaded. Check the academic catalogs and try again." : "We couldn’t create this exam. Check the required subject, semester, and exam type, then try again."}</ApiNotice> : null}
    {conflict ? <ApiNotice tone="error"><p>Your edits have not been discarded. Loading the latest saved data replaces the form below.</p><Button type="button" variant="outline" disabled={reloadLatest.isPending} onClick={() => reloadLatest.mutate()}>{reloadLatest.isPending ? "Loading…" : "Load latest saved data"}</Button>{reloadLatest.isError ? <p>Could not load the latest draft. Your edits are still kept.</p> : null}</ApiNotice> : null}
    <form className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,.8fr)]" onSubmit={(event) => { event.preventDefault(); if (ready) create.mutate(); }}>
      <section className="space-y-6 rounded-2xl border border-border bg-card p-6">
        <div className="flex items-center gap-3 border-b border-border pb-5"><BookOpenCheck className="size-5 text-primary" aria-hidden /><div><h2 className="text-xl font-semibold">{practice ? "Practice configuration" : "Exam configuration"}</h2><p className="text-sm text-muted-foreground">{practice ? "Subject, question source and practice settings." : "Subject, semester, type and assessment policy."}</p></div></div>
        {pending ? <div role="status" aria-label="Loading academic catalogs" className="animate-pulse space-y-4"><div className="h-12 rounded-lg bg-muted" /><div className="h-12 rounded-lg bg-muted" /><div className="h-32 rounded-lg bg-muted" /></div> : <>
          <div className="space-y-4 rounded-xl border border-border bg-background p-5">
            <SectionTitle step={1} title={practice ? "Practice settings" : "What is being examined"} />
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2"><Field label="Paper purpose"><Select disabled={editing} value={draft.purpose} onValueChange={(value: "Official" | "Practice") => updateConfiguration({ purpose: value, examTypeId: "", cameraRequired: value !== "Practice" })}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Official">Official exam</SelectItem><SelectItem value="Practice">Practice</SelectItem></SelectContent></Select></Field></div>
              <div className="sm:col-span-2"><div className="grid min-w-0 gap-2 text-sm font-semibold"><span className="flex items-center gap-2">Subject<RequiredMark /></span><SubjectSearchSelect disabled={editing} value={draft.subjectId} subjects={subjects.data?.items ?? []} onChange={(subjectId) => updateConfiguration({ subjectId, ...(practice ? { examTypeId: "" } : {}) })} /></div></div>
              <Field required label="Semester"><ChoiceSelect label="Semester" disabled={editing} value={draft.semesterId} onChange={(semesterId) => updateConfiguration({ semesterId })} placeholder="Select semester" options={(semesters.data?.items ?? []).map((item) => ({ value: item.semesterId, label: `${item.semesterName} · ${item.academicYear}` }))} /></Field>
              <Field required label={practice ? "Question source" : "Exam type"}><ChoiceSelect label={practice ? "Question source" : "Exam type"} disabled={editing || (practice && practiceQuestions.isPending)} value={draft.examTypeId} onChange={(examTypeId) => updateConfiguration({ examTypeId })} placeholder={practice ? "Select question source" : "Select exam type"} options={sourceOptions} /></Field>
              {examTypes.isSuccess && purposeExamTypes.length === 0 ? <p role="alert" className="sm:col-span-2 text-sm text-destructive">{practice ? "No active question source is available. Ask an administrator to review the exam types." : "No active exam type is available. Ask an administrator to enable one."}</p> : null}
              {practice && !editing && practiceQuestions.isError ? <p role="alert" className="text-sm text-destructive sm:col-span-2">Question sources could not be checked. <Button type="button" variant="outline" size="exam-compact" onClick={() => void practiceQuestions.refetch()}>Retry sources</Button></p> : null}
            </div>
          </div>
          <div className="space-y-4 rounded-xl border border-border bg-background p-5">
            <SectionTitle step={2} title={practice ? "Practice details" : "Exam details"} />
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2"><Field required label={practice ? "Practice title" : "Exam name"}><Input value={draft.name} onChange={(event) => updateConfiguration({ name: event.target.value, ...(practice ? { paperName: event.target.value } : {}) })} placeholder={practice ? "For example PRF192 — Loops and Arrays Practice" : "SWE201 Final Examination"} /></Field></div>
              <Field required label="Duration (minutes)"><Input type="number" inputMode="numeric" min={1} value={numberText(draft.durationMinutes)} onChange={(event) => updateConfiguration({ durationMinutes: Number(event.target.value) })} onBlur={(event) => { event.target.value = numberText(draft.durationMinutes); }} /></Field>
              <Field required label="Pass score"><Input type="number" inputMode="decimal" min={0} step="any" value={numberText(draft.passScore)} onChange={(event) => updateConfiguration({ passScore: Number(event.target.value) })} onBlur={(event) => { event.target.value = numberText(draft.passScore); }} /></Field>
              <Field label="Number of questions"><Input type="number" inputMode="numeric" min={1} step={1} value={blankIfZero(draft.plannedQuestionCount)} placeholder="For example 40" onChange={(event) => setDraft((current) => ({ ...current, plannedQuestionCount: Math.max(0, Math.floor(Number(event.target.value) || 0)) }))} /></Field>
              <Field label="Points per question"><Input type="number" inputMode="decimal" min={0} step="any" value={blankIfZero(draft.pointsPerQuestion)} placeholder="For example 0.25" onChange={(event) => setDraft((current) => ({ ...current, pointsPerQuestion: Math.max(0, Number(event.target.value) || 0) }))} /></Field>
              <div className="sm:col-span-2" role="status" aria-live="polite">
                {plan.complete ? <p className="rounded-xl border border-border bg-muted/40 p-3 text-sm">{draft.plannedQuestionCount} questions × {draft.pointsPerQuestion} points = <strong>{plan.totalScore} points in total</strong>{plan.passPercent !== null ? `. A pass score of ${draft.passScore} is ${plan.passPercent}% of the total.` : "."}</p> : null}
                {plan.warnings.map((warning) => <p key={warning} className="mt-2 rounded-xl border border-warning bg-warning p-3 text-sm text-warning-foreground">{warning}</p>)}
              </div>
            </div>
          </div>
          <fieldset className="space-y-4 rounded-xl border border-border bg-background p-5">
            <legend className="sr-only">Assessment policy</legend>
            <SectionTitle step={3} title="Assessment policy" hint="How questions appear and how they are scored." />
            <div className="grid gap-3 sm:grid-cols-2">
              <PolicyToggle icon={<Shuffle className="size-4 text-primary" aria-hidden />} title="Shuffle questions" description="Each student sees the questions in a different order." checked={draft.shuffleQuestions} onChange={(shuffleQuestions) => updateConfiguration({ shuffleQuestions })} />
              <PolicyToggle icon={<Shuffle className="size-4 text-primary" aria-hidden />} title="Shuffle answer options" description="The answer choices are mixed for every student." checked={draft.shuffleOptions} onChange={(shuffleOptions) => updateConfiguration({ shuffleOptions })} />
            </div>
            <p className="rounded-xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
              {draft.purpose === "Practice" ? "Practice papers do not use camera invigilation or a sealed exam package." : "Camera and proctoring rules are configured by the Examiner after the paper is handed over."}
            </p>
          </fieldset>
        </>}
      </section>
      <aside className="examiner-panel space-y-6 p-6 xl:sticky xl:top-6">
        <div className="flex items-center gap-3"><FileText className="size-5 text-primary" aria-hidden /><div><h2 className="text-xl font-semibold">{practice ? "Practice summary" : "Draft paper"}</h2>{!practice ? <p className="text-sm text-muted-foreground">The container for selected questions.</p> : null}</div></div>
        <dl className="divide-y divide-border rounded-xl border border-border text-sm">
          {summary.map(([label, value]) => <div key={label} className="flex items-baseline justify-between gap-4 px-4 py-2.5"><dt className="text-muted-foreground">{label}</dt><dd className="min-w-0 text-right font-medium wrap-anywhere">{value}</dd></div>)}
        </dl>
        <div className="space-y-5">{practice ? <details><summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-primary focus-visible:outline-2 focus-visible:outline-ring">Advanced settings</summary><div className="space-y-4 pt-3"><Field required label="Practice code"><Input value={draft.paperCode} onChange={event => setDraft(current => ({ ...current, paperCode: event.target.value }))} placeholder="PRF192-PRAC-01" /></Field>{draft.paperName !== draft.name ? <Field label="Saved paper name"><Input value={draft.paperName} onChange={event => setDraft(current => ({ ...current, paperName: event.target.value }))} /></Field> : null}</div></details> : <>
<Field required label="Paper code"><Input value={draft.paperCode} onChange={(event) => setDraft((value) => ({ ...value, paperCode: event.target.value }))} placeholder="SWE201-FE-FA26-01" /></Field><Field label="Paper name"><Input value={draft.paperName} onChange={(event) => setDraft((value) => ({ ...value, paperName: event.target.value }))} placeholder="SWE201 final paper A" /></Field></>}<Field label="Shared scenario" hint="Shown before the questions. For SWR, describe the common system or case here."><Textarea value={draft.paperScenario} maxLength={50000} onChange={(event) => setDraft((value) => ({ ...value, paperScenario: event.target.value }))} /></Field><Field label={practice ? "Practice instructions" : "Paper instructions"} hint="Shown with the shared scenario. Keep question-specific requirements in each question."><Textarea value={draft.paperInstructions} maxLength={10000} onChange={(event) => setDraft((value) => ({ ...value, paperInstructions: event.target.value }))} /></Field><label className="flex items-center gap-3 text-sm font-medium"><Checkbox checked={draft.preserveQuestionOrder} onCheckedChange={(checked) => setDraft((value) => ({ ...value, preserveQuestionOrder: checked === true }))} />Keep questions in the selected order</label></div>
        <div className="border-t border-border pt-5">
          {!practice ? <p className="text-sm text-muted-foreground">The paper code and name are suggested from the configuration. You can edit either before creating the draft.</p> : null}
          {draft.examSubjectId && !draft.examPaperId && !editing ? <ApiNotice><strong>Exam configuration saved.</strong> The next attempt will create only the Draft Paper.</ApiNotice> : null}
          <Button className="mt-4 w-full" type="submit" disabled={!ready || pending || create.isPending || conflict}>{create.isPending ? (editing ? "Saving changes…" : draft.examSubjectId ? "Creating paper…" : practice ? "Creating practice…" : "Creating exam…") : editing ? "Save changes and review questions" : draft.examSubjectId ? "Retry draft paper" : practice ? "Create practice and select questions" : "Create draft and select questions"}<ArrowRight /></Button>
          {editing ? <Button className="mt-2 w-full" variant="outline" asChild><Link to={practice ? "/lecturer/practice-papers" : paths.bank}>Cancel and go back to the paper bank</Link></Button> : null}
          {!ready ? <div role="status" className="mt-3 rounded-xl border border-warning bg-warning p-3 text-sm text-warning-foreground"><p className="font-semibold">Complete these fields to continue:</p><ul className="mt-1 list-disc pl-5">{missingFields.map((field) => <li key={field}>{field}</li>)}</ul></div> : null}
          {create.error ? <div role="alert" className="mt-3 rounded-xl border border-destructive p-3 text-sm text-destructive"><p className="font-semibold">{editing ? "Draft update failed" : "Draft creation failed"}</p><p className="mt-1">{creationErrorMessage(create.error, practice)}</p></div> : null}
        </div>
      </aside>
    </form>
  </main>;
}
