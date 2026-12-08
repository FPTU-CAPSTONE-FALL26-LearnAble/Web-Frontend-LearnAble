import { questionCategoryLabel } from "@/features/examiner/workflow/questionCategory";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { describeError } from "@/app/providers";
import { getPracticeAttemptGrading, getPracticeGrading, gradePracticeAttemptQuestion, gradePracticeQuestion } from "@/api/practiceSessions";
import { CodingQuestionDetails } from "@/features/examiner/components/CodingQuestionDetails";
import { CodingGradingWorkspace, ReadOnlySubmission } from "@/features/shared/CodingGradingWorkspace";
import { Button } from "@/shared/ui/primitives/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/shared/ui/primitives/dialog";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
import { Textarea } from "@/shared/ui/primitives/textarea";
import { toast } from "@/shared/ui/primitives/toast";

/**
 * `sessionId` names a scheduled practice session. Leave it out for an attempt of
 * a self-paced practice activity, which the server grades by attempt id alone.
 */
type Props = { sessionId?: string; attemptId: string | null; studentName: string; onClose: () => void; onGraded?: () => void };

export function PracticeGradingDialog({ sessionId, attemptId, studentName, onClose, onGraded }: Props) {
  const client = useQueryClient();
  const [questionId, setQuestionId] = useState("");
  const [score, setScore] = useState("");
  const [feedback, setFeedback] = useState("");
  const key = ["lecturer", "practice-grading", sessionId ?? "self-paced", attemptId];
  const grading = useQuery({
    queryKey: key,
    queryFn: () => (sessionId ? getPracticeGrading(sessionId, attemptId!) : getPracticeAttemptGrading(attemptId!)),
    enabled: Boolean(attemptId),
    retry: false,
  });
  const manualQuestions = grading.data?.questions.filter((question) => question.questionType === "Essay" || question.questionType === "Coding") ?? [];
  const selected = manualQuestions.find((question) => question.attemptQuestionId === questionId) ?? manualQuestions[0];
  useEffect(() => {
    if (!selected) return;
    setQuestionId(selected.attemptQuestionId);
    setScore(selected.score == null ? "" : String(selected.score));
    setFeedback(selected.feedback ?? "");
  }, [selected]);
  const parsedScore = Number(score);
  const validScore = score.trim() !== "" && Number.isFinite(parsedScore) && parsedScore >= 0 && Boolean(selected) && parsedScore <= selected.maxScore;
  const save = useMutation({
    mutationFn: () => {
      const input = { expectedRevision: grading.data!.revision, score: parsedScore, feedback: feedback.trim() || null };
      return sessionId
        ? gradePracticeQuestion(sessionId, attemptId!, selected!.attemptQuestionId, input)
        : gradePracticeAttemptQuestion(attemptId!, selected!.attemptQuestionId, input);
    },
    onSuccess: async (updated) => {
      client.setQueryData(key, updated);
      if (sessionId) await client.invalidateQueries({ queryKey: ["lecturer", "practice-session", sessionId] });
      onGraded?.();
      toast({ title: "Grade saved", variant: "success" });
    },
    onError: (error) => toast({ title: "Grade could not be saved", description: describeError(error), variant: "error" }),
  });

  return (
    <Dialog open={Boolean(attemptId)} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Grade practice answers</DialogTitle>
          <DialogDescription>{studentName} · Review essay and coding answers, then save each score.</DialogDescription>
        </DialogHeader>
        {grading.isPending ? <p role="status">Loading answers…</p> : null}
        {grading.isError ? <p role="alert" className="text-destructive">Answers could not be loaded. Close this window and try again.</p> : null}
        {grading.isSuccess && !manualQuestions.length ? <p>No essay or coding answers need manual grading in this attempt.</p> : null}
        {selected ? (
          <div className="space-y-4">
            {grading.data?.scenario?.content?.trim() || grading.data?.scenario?.instructions?.trim() ? (
              <details className="rounded-lg border border-border bg-card px-4 py-2">
                <summary className="min-h-11 cursor-pointer py-2 text-sm font-bold text-primary">Shared scenario</summary>
                <div className="space-y-2 border-t border-border pt-3 pb-2 text-sm">
                  {grading.data.scenario.instructions?.trim() ? <p className="whitespace-pre-wrap rounded bg-muted/50 p-2.5"><strong>Instructions:</strong> {grading.data.scenario.instructions}</p> : null}
                  {grading.data.scenario.content?.trim() ? <p className="whitespace-pre-wrap leading-relaxed">{grading.data.scenario.content}</p> : null}
                </div>
              </details>
            ) : null}
            {manualQuestions.length > 1 ? (
              <div className="flex flex-wrap gap-2" aria-label="Questions to grade">
                {manualQuestions.map((question) => (
                  <Button key={question.attemptQuestionId} type="button" variant={question.attemptQuestionId === selected.attemptQuestionId ? "default" : "outline"} onClick={() => setQuestionId(question.attemptQuestionId)}>
                    Question {question.position}
                  </Button>
                ))}
              </div>
            ) : null}
            {selected.questionType === "Coding" ? <CodingGradingWorkspace
              problem={<div className="space-y-4"><h3 className="font-bold">Question {selected.position} · Coding</h3><CodingQuestionDetails content={selected.content} />{selected.referenceAnswer ? <p className="whitespace-pre-wrap text-sm"><strong>Reference answer:</strong> {selected.referenceAnswer}</p> : null}{selected.gradingCriteria ? <p className="whitespace-pre-wrap text-sm"><strong>Grading criteria:</strong> {selected.gradingCriteria}</p> : null}</div>}
              answer={<div className="space-y-4"><ReadOnlySubmission code={selected.answerText ?? ""} /><div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-[10rem_minmax(0,1fr)]"><div><Label htmlFor="practice-grade-score">Score (0–{selected.maxScore})</Label><Input id="practice-grade-score" className="mt-2" type="number" min={0} max={selected.maxScore} step="any" value={score} onChange={(event) => setScore(event.target.value)} aria-invalid={score.trim() !== "" && !validScore} /></div><div><Label htmlFor="practice-grade-feedback">Feedback (optional)</Label><Textarea id="practice-grade-feedback" className="mt-2" value={feedback} onChange={(event) => setFeedback(event.target.value)} /></div></div></div>}
            /> : <><div className="space-y-2 rounded-lg border border-border p-4">
              <h3 className="font-bold">Question {selected.position} · {questionCategoryLabel(selected)}</h3>
              <p className="whitespace-pre-wrap">{selected.content}</p>
              <p className="text-sm font-semibold">Student answer</p>
              <p className="whitespace-pre-wrap rounded-lg bg-muted p-3">{selected.answerText || "No answer submitted"}</p>
              {selected.referenceAnswer ? <p className="text-sm"><strong>Reference answer:</strong> {selected.referenceAnswer}</p> : null}
              {selected.gradingCriteria ? <p className="text-sm"><strong>Grading criteria:</strong> {selected.gradingCriteria}</p> : null}
            </div><div className="grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
              <div><Label htmlFor="practice-grade-score">Score (0–{selected.maxScore})</Label><Input id="practice-grade-score" className="mt-2" type="number" min={0} max={selected.maxScore} step="any" value={score} onChange={(event) => setScore(event.target.value)} aria-invalid={score.trim() !== "" && !validScore} /></div>
              <div><Label htmlFor="practice-grade-feedback">Feedback (optional)</Label><Textarea id="practice-grade-feedback" className="mt-2" value={feedback} onChange={(event) => setFeedback(event.target.value)} /></div>
            </div></>}
          </div>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Close</Button>
          {selected ? <Button type="button" disabled={!validScore || save.isPending} onClick={() => save.mutate()}>{save.isPending ? "Saving…" : "Save grade"}</Button> : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
