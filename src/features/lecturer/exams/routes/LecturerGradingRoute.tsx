import { SwrGradingWorkspace, isDiagramQuestion, MarkingGuidance } from "@/features/shared/SwrGradingWorkspace";
import { PlantUmlAnswer } from "@/features/lecturer/exams/components/PlantUmlAnswer";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronLeft, ChevronRight, ClipboardCheck, Save } from "lucide-react";
import { ApiFailure } from "@/api/client";
import { getAttemptCodingReview, isCodingReviewPending } from "@/api/codingReview";
import { getLecturerAttemptGrading, getLecturerGradingAssignments, gradeEssayQuestion, updateMarkingCompletion, type ExamGradingDetail } from "@/api/grading";
import { CodingQuestionDetails } from "@/features/examiner/components/CodingQuestionDetails";
import { CodingReviewResults } from "@/features/examiner/components/CodingReviewResults";
import { CodingGradingWorkspace } from "@/features/shared/CodingGradingWorkspace";
import { Badge } from "@/shared/ui/primitives/badge";
import { Button } from "@/shared/ui/primitives/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/primitives/card";
import { Input } from "@/shared/ui/primitives/input";
import { Textarea } from "@/shared/ui/primitives/textarea";
import { toast } from "@/shared/ui/primitives/toast";

function message(error: unknown, fallback: string) {
  if (error instanceof ApiFailure && error.detail.kind === "server") return [error.detail.message, ...(error.detail.errors ?? [])].filter(Boolean).join(" ") || fallback;
  return fallback;
}
type Question = ExamGradingDetail["questions"][number];
type ScoreDraft = { score: string; feedback: string };
const savedDraft = (question: Question): ScoreDraft => ({ score: question.score == null ? "" : String(question.score), feedback: question.feedback ?? "" });
const validScore = (draft: ScoreDraft, question: Question) => draft.score.trim() !== "" && Number.isFinite(Number(draft.score)) && Number(draft.score) >= 0 && Number(draft.score) <= question.maxScore;

function EssayEditor({ question, draft, onChange, busy, workspace = false }: { question: Question; draft: ScoreDraft; onChange: (draft: ScoreDraft) => void; busy: boolean; workspace?: boolean }) {
  const { score, feedback } = draft;
  const setScore = (value: string) => onChange({ ...draft, score: value });
  const setFeedback = (value: string) => onChange({ ...draft, feedback: value });
  const valid = validScore(draft, question);
  const content = <><CardHeader><div className="flex flex-wrap items-center justify-between gap-3"><CardTitle className="text-primary">Question {question.position}</CardTitle><Badge variant="outline">Max {question.maxScore} points</Badge></div></CardHeader><CardContent className="space-y-5"><div>{!workspace ? <p className="whitespace-pre-wrap font-semibold">{question.content}</p> : <h3 className="mb-3 text-sm font-semibold">Student answer</h3>}{isDiagramQuestion(question) ? <PlantUmlAnswer source={question.answerText ?? ""} label={`Question ${question.position}: submitted diagram`} /> : <p className="mt-2 whitespace-pre-wrap rounded-lg bg-muted p-4 text-sm">{question.answerText || "No written answer was submitted."}</p>}</div><MarkingGuidance referenceAnswer={question.referenceAnswer} gradingCriteria={question.gradingCriteria} /><div className="grid items-start gap-4 border-t border-border pt-4 sm:grid-cols-[9rem_minmax(0,1fr)]">
    <div className="space-y-2">
      <label htmlFor={`score-${question.attemptQuestionId}`} className="block text-sm font-semibold">Score</label>
      <Input size="exam" id={`score-${question.attemptQuestionId}`} type="number" min={0} max={question.maxScore} step="0.25" disabled={busy} value={score} aria-invalid={score.trim() !== "" && !valid} aria-describedby={`score-range-${question.attemptQuestionId}`} placeholder="0" onChange={(event) => setScore(event.target.value)} />
      <p id={`score-range-${question.attemptQuestionId}`} className={`text-xs ${score.trim() !== "" && !valid ? "text-destructive" : "text-muted-foreground"}`}>0–{question.maxScore} points</p>
    </div>
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2"><label htmlFor={`feedback-${question.attemptQuestionId}`} className="text-sm font-semibold">Feedback</label><span className="text-xs text-muted-foreground">Optional</span></div>
      <Textarea size="exam" rows={2} id={`feedback-${question.attemptQuestionId}`} disabled={busy} value={feedback} onChange={(event) => setFeedback(event.target.value)} placeholder="Add a short comment…" />
    </div>
  </div></CardContent></>;
  return workspace ? <section aria-label={`Question ${question.position} marking`} className="space-y-4 p-5">{content}</section> : <Card className="shadow-none">{content}</Card>;
}

export function LecturerGradingRoute() {
  const [selectedAttemptId, setAttemptId] = useState("");
  const [filter, setFilter] = useState("pending");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [drafts, setDrafts] = useState<Record<string, ScoreDraft>>({});
  const [savedCount, setSavedCount] = useState(0);
  const [paperPickerOpen, setPaperPickerOpen] = useState(false);
  const paperPicker = useRef<HTMLDivElement>(null);
  const paperPickerTrigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!paperPickerOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!paperPicker.current?.contains(event.target as Node)) setPaperPickerOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPaperPickerOpen(false);
        paperPickerTrigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [paperPickerOpen]);
  const assignments = useQuery({ queryKey: ["lecturer", "grading-assignments"], queryFn: getLecturerGradingAssignments });
  const items = assignments.data?.items ?? [];
  const pendingCount = items.filter((item) => !item.markingCompletedAt).length;
  const visible = items.filter((item) => (filter === "all" || (filter === "completed" ? Boolean(item.markingCompletedAt) : !item.markingCompletedAt)) && item.attemptId.toLowerCase().includes(search.trim().toLowerCase()));
  const totalPages = Math.max(1, Math.ceil(visible.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageItems = visible.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const attemptId = items.some((item) => item.attemptId === selectedAttemptId) ? selectedAttemptId : (items.find((item) => !item.markingCompletedAt) ?? items[0])?.attemptId ?? "";
  const detail = useQuery({ queryKey: ["lecturer", "grading", attemptId], queryFn: () => getLecturerAttemptGrading(attemptId), enabled: Boolean(attemptId), staleTime: 60_000 });
  const coding = useQuery({ queryKey: ["lecturer", "coding-review", attemptId], queryFn: () => getAttemptCodingReview(attemptId), enabled: Boolean(attemptId) && detail.data?.attemptStatus === "Submitted" && detail.data.questions.some((question) => question.questionType === "Coding"), retry: false, refetchInterval: (query) => isCodingReviewPending(query.state.data) ? 10_000 : false, meta: { silent: true } });
  const client = useQueryClient();
  const completion = useMutation({
    mutationFn: (completed: boolean) => updateMarkingCompletion(attemptId, detail.data!.revision, completed, completed ? "All assigned Essay answers have been reviewed." : "Marking reopened for correction."),
    onSuccess: async (_, completed) => { toast({ title: completed ? "Marking confirmed" : "Marking reopened", description: completed ? "The Examiner can now continue the result-release checks." : "Update the affected scores, then confirm marking again." }); await Promise.all([client.invalidateQueries({ queryKey: ["lecturer", "grading", attemptId] }), client.invalidateQueries({ queryKey: ["lecturer", "grading-assignments"] })]); },
    onError: (error) => toast({ title: "Marking status could not be updated", description: message(error, "Check that every Essay score is valid, then try again.") }),
  });
  const essays = detail.data?.questions.filter((question) => question.questionType === "Essay").sort((a, b) => a.position - b.position) ?? [];
  const swr = essays.some(isDiagramQuestion);
  const codingQuestions = detail.data?.questions.filter((question) => question.questionType === "Coding") ?? [];
  const unscored = essays.filter((question) => question.score == null).length;
  const changed = essays.filter((question) => {
    const draft = drafts[`${attemptId}:${question.attemptQuestionId}`];
    const original = savedDraft(question);
    return draft && (draft.score !== original.score || draft.feedback !== original.feedback);
  });
  const invalid = changed.filter((question) => !validScore(drafts[`${attemptId}:${question.attemptQuestionId}`], question));
  const saveScores = useMutation({
    mutationFn: async (questions: Question[]) => {
      setSavedCount(0);
      for (const question of questions) {
        const key = `${attemptId}:${question.attemptQuestionId}`;
        const draft = drafts[key] ?? savedDraft(question);
        if (!validScore(draft, question)) throw new Error(`Question ${question.position}: enter a score from 0 to ${question.maxScore}.`);
        // Every write changes the attempt revision. Read it again before the next score.
        const latest = await getLecturerAttemptGrading(attemptId);
        await gradeEssayQuestion(attemptId, question.attemptQuestionId, latest.revision, { score: Number(draft.score), feedback: draft.feedback.trim() || null });
        setSavedCount((count) => count + 1);
        setDrafts((current) => { const next = { ...current }; delete next[key]; return next; });
      }
    },
    onSuccess: () => toast({ title: "Scores saved", description: "Your changes are saved. Confirm marking complete when you are ready." }),
    onError: (error) => toast({ title: "Saving stopped", description: message(error, "Some scores could not be saved. Your remaining edits are kept; try again."), variant: "error" }),
    onSettled: async () => { await client.invalidateQueries({ queryKey: ["lecturer", "grading", attemptId] }); },
  });
  const busy = saveScores.isPending || completion.isPending;
  const selectedIndex = visible.findIndex((item) => item.attemptId === attemptId);
  const openAttempt = (id: string) => {
    if (busy) return;
    setAttemptId(id);
    setPaperPickerOpen(false);
    paperPickerTrigger.current?.focus();
    const index = visible.findIndex((item) => item.attemptId === id);
    if (index >= 0) setPage(Math.floor(index / pageSize) + 1);
  };
  const pendingDrafts = new Set(Object.keys(drafts).map((key) => key.split(":")[0]));
  return <main className="space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-4 pb-1">
      <div><h1 className="text-3xl font-extrabold tracking-tight text-primary">Exam grading</h1></div>
      <Button size="exam-compact" variant="outline" disabled={busy} onClick={() => void assignments.refetch()}>Refresh</Button>
    </header>
    <div className="min-w-0 space-y-5">
      <section aria-label="Grading assignments" className="min-w-0 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1"><h2 className="font-bold text-primary">Papers</h2><p className="text-xs text-muted-foreground"><strong className="font-semibold text-foreground">{pendingCount}</strong> pending · <strong className="font-semibold text-foreground">{items.length - pendingCount}</strong> completed</p><span className="text-xs tabular-nums text-muted-foreground">{items.length} total</span></div>
          <div className="flex w-full min-w-0 flex-wrap items-center gap-2 lg:w-auto">
            <label className="grid gap-2 text-sm font-semibold" htmlFor="grading-status-filter">Filter assignments
            <select id="grading-status-filter" aria-label="Filter assignments" value={filter} disabled={busy} onChange={(event) => { setFilter(event.target.value); setPage(1); }} className="min-h-11 w-32 shrink-0 rounded-md border border-input bg-card px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring"><option value="pending">Pending</option><option value="completed">Completed</option><option value="all">All</option></select></label>
            <label htmlFor="grading-attempt-search" className="grid min-w-0 flex-1 gap-2 text-sm font-semibold lg:flex-none">Search attempt ID<Input id="grading-attempt-search" type="search" size="exam" aria-label="Search attempt ID" placeholder="Search attempt ID" value={search} disabled={busy} onChange={(event) => { setSearch(event.target.value); setPage(1); }} className="min-w-0 flex-1 lg:w-64 lg:flex-none" /></label>
            <div ref={paperPicker} className="relative w-full sm:w-auto">
              <Button ref={paperPickerTrigger} type="button" size="exam" variant="outline" className="w-full justify-between sm:w-52" disabled={busy || assignments.isPending || Boolean(assignments.error) || !items.length} aria-label="Choose paper" aria-expanded={paperPickerOpen} aria-controls="grading-paper-picker" onClick={() => setPaperPickerOpen(open => !open)}><span>{attemptId ? `Paper ${items.findIndex(item => item.attemptId === attemptId) + 1}` : "Choose paper"}</span><ChevronDown aria-hidden /></Button>
              {paperPickerOpen ? <div id="grading-paper-picker" role="region" aria-label="Paper selection" className="absolute right-0 z-30 mt-2 w-full overflow-hidden rounded-xl border border-border bg-card shadow-lg sm:w-80">
        {assignments.isPending ? <p role="status" className="p-4 text-sm text-muted-foreground">Loading assignments…</p> : assignments.error ? <p role="alert" className="p-4 text-sm text-destructive">Assignments unavailable. Refresh to try again.</p> : <>
          <ul className="max-h-64 divide-y divide-border overflow-y-auto">{pageItems.map((assignment) => {
            return <li key={assignment.attemptId}><button type="button" disabled={busy} aria-pressed={attemptId === assignment.attemptId} aria-label={`Paper ${items.indexOf(assignment) + 1} · ${assignment.attemptId.slice(0, 8).toUpperCase()}`} onClick={() => openAttempt(assignment.attemptId)} className={`w-full space-y-1.5 px-4 py-3 text-left transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring ${attemptId === assignment.attemptId ? "bg-accent" : ""}`}>
              <span className="flex items-start justify-between gap-2"><strong className="min-w-0 break-words text-sm">Paper {items.indexOf(assignment) + 1}</strong><span className="shrink-0 text-xs text-muted-foreground">{assignment.markingCompletedAt ? "Completed" : "Pending"}</span></span>
              <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground"><span>Attempt {assignment.attemptId.slice(0, 8).toUpperCase()}</span>{pendingDrafts.has(assignment.attemptId) ? <span className="font-semibold text-primary">Unsaved</span> : null}</span>
            </button></li>;
          })}</ul>
          {!visible.length ? <p className="p-5 text-sm text-muted-foreground">{items.length ? "No matching papers." : "No papers assigned yet."}</p> : null}
          {items.length > 5 ? <footer className="space-y-3 border-t border-border p-3">
            <div className="flex items-center justify-between gap-2"><label className="flex items-center gap-2 text-xs text-muted-foreground">Per page<select aria-label="Assignments per page" value={pageSize} disabled={busy} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }} className="min-h-11 rounded-md border border-input bg-card px-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring">{[5, 10].map((size) => <option key={size} value={size}>{size}</option>)}</select></label><span className="text-xs tabular-nums text-muted-foreground">{visible.length ? (currentPage - 1) * pageSize + 1 : 0}–{Math.min(currentPage * pageSize, visible.length)} of {visible.length}</span></div>
            {totalPages > 1 ? <div className="flex items-center justify-between gap-2"><Button size="icon-exam" variant="outline" aria-label="Previous assignment page" disabled={busy || currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft aria-hidden /></Button><span className="text-xs text-muted-foreground">Page {currentPage} / {totalPages}</span><Button size="icon-exam" variant="outline" aria-label="Next assignment page" disabled={busy || currentPage === totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight aria-hidden /></Button></div> : null}
          </footer> : null}
        </>}
              </div> : null}
            </div>
          </div>
        </div>
        {assignments.isPending ? <p role="status" className="pt-3 text-sm text-muted-foreground">Loading assignments…</p> : assignments.error ? <p role="alert" className="pt-3 text-sm text-destructive">Assignments unavailable. Refresh to try again.</p> : !visible.length ? <p className="pt-3 text-sm text-muted-foreground">{items.length ? "No matching papers." : "No papers assigned yet."}</p> : null}
      </section>
      <div className="min-w-0 space-y-4">
        {!attemptId ? <section className="rounded-xl border border-border p-8 sm:p-12"><ClipboardCheck className="size-9 text-primary" aria-hidden /><h2 className="mt-5 text-xl font-semibold">{assignments.isPending ? "Preparing your grading workspace" : "Your grading workspace"}</h2><p className="mt-2 max-w-prose text-sm leading-relaxed text-muted-foreground">Use the filters above to choose a paper. The first pending attempt opens automatically.</p></section>
          : detail.isPending ? <div role="status" className="space-y-4 rounded-xl border border-border p-6"><p>Loading assigned answers…</p><div className="h-28 animate-pulse rounded-lg bg-muted" /></div>
          : detail.error || !detail.data ? <div role="alert" className="space-y-4 rounded-xl border-2 border-destructive p-5"><p className="text-sm text-destructive">{message(detail.error, "The assigned attempt could not be loaded.")}</p><Button variant="outline" onClick={() => void detail.refetch()}>Retry loading answers</Button></div>
          : <><section aria-label="Paper overview" className="sticky top-0 z-10 overflow-hidden rounded-xl border border-border bg-card">
            <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div className="min-w-0"><div className="flex flex-wrap items-center gap-3"><h2 className="text-2xl font-extrabold text-foreground">Paper {items.findIndex((item) => item.attemptId === attemptId) + 1}</h2><span className={`inline-flex min-h-6 items-center rounded-full border px-2.5 text-xs font-semibold ${detail.data.markingCompletedAt ? "border-success-border bg-success text-success-foreground" : "border-warning bg-warning text-warning-foreground"}`}>{detail.data.markingCompletedAt ? "Completed" : "In progress"}</span></div><div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1"><span className="rounded-md bg-muted px-2 py-1 font-mono text-xs font-semibold text-foreground">Attempt {attemptId.slice(0, 8).toUpperCase()}</span><span className="text-sm font-semibold text-primary">{essays.length ? `${essays.length - unscored}/${essays.length} Essay questions scored` : "No Essay questions require manual marking"}</span></div></div>
              {visible.length > 1 ? <nav aria-label="Browse assigned papers" className="flex items-center gap-2"><span className="mr-1 text-xs tabular-nums text-muted-foreground">{selectedIndex >= 0 ? `${selectedIndex + 1} / ${visible.length}` : "Outside filter"}</span><Button size="icon-exam" aria-label="Previous paper" variant="outline" disabled={busy || selectedIndex <= 0} onClick={() => openAttempt(visible[selectedIndex - 1].attemptId)}><ChevronLeft aria-hidden /></Button><Button size="icon-exam" aria-label="Next paper" variant="outline" disabled={busy || selectedIndex < 0 || selectedIndex >= visible.length - 1} onClick={() => openAttempt(visible[selectedIndex + 1].attemptId)}><ChevronRight aria-hidden /></Button></nav> : null}
            </header>
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-border px-5 py-4">
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2"><p className="text-sm text-muted-foreground">Total <strong className="ml-2 text-xl text-foreground">{detail.data.totalScore ?? "—"}<span className="ml-1 text-sm font-normal text-muted-foreground">/ {detail.data.maxScore}</span></strong></p><span className="text-xs text-muted-foreground">Auto {detail.data.autoScore ?? "—"} · Manual {detail.data.manualScore ?? "—"}</span></div>
              <div className="flex flex-wrap items-center gap-2">
                {!detail.data.markingCompletedAt ? <Button size="exam-compact" variant="outline" disabled={!changed.length || invalid.length > 0 || busy || detail.isFetching} onClick={() => saveScores.mutate(changed)}><Save aria-hidden />{saveScores.isPending ? "Saving…" : "Save all scores"}</Button> : null}
                <Button size="exam-compact" variant={detail.data.markingCompletedAt ? "outline" : "default"} disabled={busy || changed.length > 0 || detail.isFetching || (!detail.data.markingCompletedAt && unscored > 0)} onClick={() => completion.mutate(!detail.data!.markingCompletedAt)}>{completion.isPending ? "Saving…" : detail.data.markingCompletedAt ? "Reopen marking" : "Confirm marking complete"}</Button>
              </div>
            </div>
            {!detail.data.markingCompletedAt && (saveScores.isPending || changed.length > 0 || !unscored || saveScores.isError) ? <div aria-label="Save all grading changes" className="border-t border-border px-5 py-2 text-xs text-muted-foreground">{saveScores.isPending || changed.length || !unscored ? <p role="status">{saveScores.isPending ? `Saving… ${savedCount} saved` : changed.length ? `${changed.length} unsaved changes` : "All changes saved"}</p> : null}{invalid.length ? <p role="alert" className="py-1 text-destructive">Check scores for question(s) {invalid.map((question) => question.position).join(", ")}.</p> : null}{saveScores.isError ? <p role="alert" className="py-1 text-destructive">{savedCount} saved. Remaining edits are kept. {message(saveScores.error, "Try saving again.")}</p> : null}</div> : null}
          </section>
            {!swr && (detail.data.scenario?.content?.trim() || detail.data.scenario?.instructions?.trim()) ? (
              <details open className="rounded-xl border border-border bg-card px-5 py-4">
                <summary className="min-h-11 cursor-pointer py-2 text-base font-bold text-primary">Shared scenario</summary>
                <div className="mt-2 space-y-3 border-t border-border pt-3 text-sm">
                  {detail.data.scenario.instructions?.trim() ? <p className="whitespace-pre-wrap rounded-lg bg-muted/50 p-3"><strong>Instructions:</strong> {detail.data.scenario.instructions}</p> : null}
                  {detail.data.scenario.content?.trim() ? <p className="whitespace-pre-wrap leading-relaxed">{detail.data.scenario.content}</p> : null}
                </div>
              </details>
            ) : null}
            {swr ? <SwrGradingWorkspace key={attemptId} questions={essays} scenario={detail.data.scenario} disabled={busy} renderQuestion={question => <EssayEditor workspace key={attemptId + question.attemptQuestionId} question={question} draft={drafts[`${attemptId}:${question.attemptQuestionId}`] ?? savedDraft(question)} onChange={draft => setDrafts(current => ({ ...current, [`${attemptId}:${question.attemptQuestionId}`]: draft }))} busy={busy || Boolean(detail.data?.markingCompletedAt)} />} /> : !detail.data.markingCompletedAt ? essays.map((question) => <EssayEditor key={attemptId + question.attemptQuestionId} question={question} draft={drafts[`${attemptId}:${question.attemptQuestionId}`] ?? savedDraft(question)} onChange={(draft) => setDrafts((current) => ({ ...current, [`${attemptId}:${question.attemptQuestionId}`]: draft }))} busy={busy} />) : null}
            {codingQuestions.map((question) => <section key={question.attemptQuestionId} aria-label={`Question ${question.position} coding review`} className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-6">
              <header className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-lg font-bold">Question {question.position} · Coding</h3><Badge variant="outline">{question.score == null ? "Score pending" : `${question.score} / ${question.maxScore} points`}</Badge></header>
              <CodingGradingWorkspace problem={<CodingQuestionDetails content={question.content} />} answer={
                detail.data.attemptStatus === "Submitted" ? <CodingReviewResults viewerRole="lecturer" attemptId={attemptId} result={coding.data?.questions.find((item) => item.questionId === question.attemptQuestionId)} loading={coding.isPending} error={coding.isError} failure={coding.error} onRetry={() => void coding.refetch()} />
                  : <p role="status" className="text-sm text-muted-foreground">Code is available after the student submits this attempt.</p>
              } />
            </section>)}
            {!essays.length && !codingQuestions.length ? <p className="rounded-xl border border-border p-6 text-sm text-muted-foreground">There are no Essay or Coding questions in this attempt.</p> : null}
          </>}
      </div>
    </div>
  </main>;
}
