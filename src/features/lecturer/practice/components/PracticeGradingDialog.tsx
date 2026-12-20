import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { describeError } from "@/app/providers";
import { getPracticeAttemptGrading, getPracticeGrading, gradePracticeAttemptQuestion, gradePracticeQuestion, type PracticeGrading } from "@/api/practiceSessions";
import { CodingQuestionDetails } from "@/features/examiner/components/CodingQuestionDetails";
import { CodingGradingWorkspace, ReadOnlySubmission } from "@/features/shared/CodingGradingWorkspace";
import { SwrGradingWorkspace, isDiagramQuestion, MarkingGuidance } from "@/features/shared/SwrGradingWorkspace";
import { PlantUmlAnswer } from "@/features/lecturer/exams/components/PlantUmlAnswer";
import { Button } from "@/shared/ui/primitives/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/features/shared/AcademicDialog";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
import { Textarea } from "@/shared/ui/primitives/textarea";
import { toast } from "@/shared/ui/primitives/toast";

type Props = { sessionId?: string; attemptId: string | null; studentName: string; onClose: () => void; onGraded?: () => void };
type Question = PracticeGrading["questions"][number];
type Draft = { score: string; feedback: string };
const savedDraft = (q: Question): Draft => ({ score: q.score == null ? "" : String(q.score), feedback: q.feedback ?? "" });
function valid(q: Question, draft: Draft) {
  const score = Number(draft.score);
  return draft.score.trim() !== "" && Number.isFinite(score) && score >= 0 && score <= q.maxScore && Math.abs(score * 100 - Math.round(score * 100)) < 0.000001 && draft.feedback.length <= 2000;
}

export function PracticeGradingDialog(props: Props) {
  return <PracticeGradingForm key={`${props.sessionId ?? "self-paced"}:${props.attemptId ?? "closed"}`} {...props} />;
}
function PracticeGradingForm({ sessionId, attemptId, studentName, onClose, onGraded }: Props) {
  const client = useQueryClient();
  const [questionId, setQuestionId] = useState("");
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [confirmClose, setConfirmClose] = useState(false);
  const key = ["lecturer", "practice-grading", sessionId ?? "self-paced", attemptId];
  const grading = useQuery({ queryKey: key, queryFn: () => sessionId ? getPracticeGrading(sessionId, attemptId!) : getPracticeAttemptGrading(attemptId!), enabled: Boolean(attemptId), retry: false, refetchOnWindowFocus: false });
  const questions = grading.data?.questions ?? [];
  // Practice grading endpoints accept Essay only. Coding scores come from the judge.
  const essays = questions.filter(q => q.questionType === "Essay");
  const dirty = essays.filter(q => { const draft = drafts[q.attemptQuestionId]; return draft && (draft.score !== savedDraft(q).score || draft.feedback !== savedDraft(q).feedback); });
  const selected = questions.find(q => q.attemptQuestionId === questionId) ?? questions[0];
  const workspace = Boolean(grading.data?.scenario?.content?.trim() || grading.data?.scenario?.instructions?.trim() || questions.some(isDiagramQuestion));
  const refreshResults = async () => {
    if (sessionId) await client.invalidateQueries({ queryKey: ["lecturer", "practice-session", sessionId] });
    onGraded?.();
  };
  const save = useMutation({
    mutationFn: async () => {
      let latest = grading.data!;
      for (const question of dirty) {
        const draft = drafts[question.attemptQuestionId];
        const input = { expectedRevision: latest.revision, score: Number(draft.score), feedback: draft.feedback.trim() || null };
        latest = sessionId ? await gradePracticeQuestion(sessionId, attemptId!, question.attemptQuestionId, input) : await gradePracticeAttemptQuestion(attemptId!, question.attemptQuestionId, input);
        client.setQueryData(key, latest);
        // Remove only successful writes; a failed later question keeps its draft.
        setDrafts(current => { const next = { ...current }; delete next[question.attemptQuestionId]; return next; });
      }
    },
    onSuccess: () => toast({ title: "Scores saved", variant: "success" }),
    onError: error => toast({ title: "Some scores were not saved", description: describeError(error), variant: "error" }),
    onSettled: refreshResults,
  });
  const close = () => { if (save.isPending) return; if (dirty.length) setConfirmClose(true); else onClose(); };
  const editor = (question: Question) => {
    const draft = drafts[question.attemptQuestionId] ?? savedDraft(question);
    const change = (patch: Partial<Draft>) => setDrafts(current => ({ ...current, [question.attemptQuestionId]: { ...draft, ...patch } }));
    const answer = <div className="space-y-4">
      <h3 className="text-sm font-semibold">Student answer</h3>
      {["Single", "Multiple"].includes(question.questionType) ? <div className="space-y-3"><p className="text-sm font-semibold">Automatically graded · {question.score == null ? "Score pending" : `${question.score} / ${question.maxScore}`}</p><ul className="space-y-2">{question.options.map(option => <li key={option.optionId} className="rounded-lg border border-border p-3 text-sm"><p>{option.content}</p><p className="mt-1 text-xs text-muted-foreground">{question.selectedOptionIds.includes(option.optionId) ? "Selected" : "Not selected"} · {option.isCorrect ? "Correct answer" : "Incorrect answer"}</p></li>)}</ul></div> : question.questionType === "Coding" ? <>
        {question.answerText ? <ReadOnlySubmission code={question.answerText} /> : <p className="text-sm text-muted-foreground">Source code is not included in this grading response.</p>}
        <p className="rounded-lg border border-border bg-muted/40 p-3 text-sm font-semibold">Automatically graded · {question.score == null ? "Awaiting judge result" : `${question.score} / ${question.maxScore}`}</p>
      </> : isDiagramQuestion(question) ? <PlantUmlAnswer source={question.answerText ?? ""} label={`Question ${question.position}: submitted diagram`} /> : <p className="whitespace-pre-wrap break-words rounded-lg bg-muted/40 p-4 text-sm">{question.answerText || "No answer submitted"}</p>}
      <MarkingGuidance referenceAnswer={question.referenceAnswer} gradingCriteria={question.gradingCriteria} />
      {question.questionType === "Essay" ? <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-[9rem_minmax(0,1fr)]">
        <div className="space-y-2"><Label htmlFor={`practice-score-${question.attemptQuestionId}`}>Score (0–{question.maxScore})</Label><Input id={`practice-score-${question.attemptQuestionId}`} type="number" min={0} max={question.maxScore} step="0.01" disabled={save.isPending} value={draft.score} onChange={event => change({ score: event.target.value })} aria-invalid={draft.score.trim() !== "" && !valid(question, draft)} />{draft.score.trim() && !valid(question, draft) ? <p className="text-xs text-destructive">Enter a score from 0 to {question.maxScore}, with up to 2 decimal places.</p> : null}</div>
        <div className="space-y-2"><Label htmlFor={`practice-feedback-${question.attemptQuestionId}`}>Feedback (optional)</Label><Textarea id={`practice-feedback-${question.attemptQuestionId}`} rows={3} maxLength={2000} disabled={save.isPending} value={draft.feedback} onChange={event => change({ feedback: event.target.value })} /></div>
      </div> : null}
    </div>;
    if (question.questionType === "Coding" && !workspace) return <CodingGradingWorkspace problem={<CodingQuestionDetails content={question.content} />} answer={answer} />;
    return <div className="space-y-4 p-4 sm:p-5">{question.questionType === "Coding" ? <details><summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-primary">Coding problem details</summary><CodingQuestionDetails content={question.content} /></details> : null}{!workspace ? <div className="space-y-3"><h3 className="font-semibold text-primary">Question {question.position}</h3><p className="whitespace-pre-wrap break-words text-sm">{question.content}</p></div> : null}{answer}</div>;
  };
  return <Dialog open={Boolean(attemptId)} onOpenChange={open => { if (!open) close(); }}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-6xl">
      <DialogHeader><DialogTitle variant="accent">Practice grading</DialogTitle><DialogDescription>{studentName} · {questions.length} questions</DialogDescription></DialogHeader>
      {grading.isPending ? <p role="status">Loading answers…</p> : null}
      {grading.isError ? <div role="alert" className="space-y-2 text-sm text-destructive"><p>Answers could not be loaded. {describeError(grading.error)}</p><Button variant="outline" onClick={() => void grading.refetch()}>Retry answers</Button></div> : null}
      {grading.isSuccess && !questions.length ? <p>No answers in this attempt.</p> : null}
      {workspace ? <SwrGradingWorkspace questions={questions} scenario={grading.data?.scenario} disabled={save.isPending} renderQuestion={editor} /> : selected ? <div className="space-y-3">
        {questions.length > 1 ? <nav aria-label="Questions to review" className="flex flex-wrap gap-2">{questions.map(q => <Button key={q.attemptQuestionId} size="exam-compact" variant={q === selected ? "default" : "outline"} disabled={save.isPending} onClick={() => setQuestionId(q.attemptQuestionId)} aria-current={q === selected ? "step" : undefined}>Question {q.position}</Button>)}</nav> : null}
        {editor(selected)}
      </div> : null}
      {save.isError ? <div role="alert" className="space-y-2 rounded-lg border border-destructive/30 p-3 text-sm"><p>{describeError(save.error)} Unsaved scores are kept.</p><Button size="exam-compact" variant="outline" disabled={grading.isFetching} onClick={() => void grading.refetch()}>Refresh answers</Button></div> : null}
      {confirmClose ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning-foreground/30 bg-warning/40 p-3 text-sm"><p>You have unsaved scores.</p><div className="flex gap-2"><Button size="exam-compact" variant="outline" onClick={() => setConfirmClose(false)}>Keep editing</Button><Button size="exam-compact" variant="outline" onClick={onClose}>Discard and close</Button></div></div> : null}
      <DialogFooter><Button size="exam-compact" variant="outline" disabled={save.isPending} onClick={close}>Close</Button>{essays.length ? <Button size="exam-compact" disabled={!dirty.length || dirty.some(q => !valid(q, drafts[q.attemptQuestionId])) || save.isPending || grading.isFetching} onClick={() => save.mutate()}><Save className="size-4" aria-hidden />{save.isPending ? "Saving…" : "Save all scores"}</Button> : null}</DialogFooter>
    </DialogContent>
  </Dialog>;
}
