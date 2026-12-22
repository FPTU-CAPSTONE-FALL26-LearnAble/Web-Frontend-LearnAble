import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { ApiFailure } from "@/api/client";
import { getCodingSubmission, getCodingSubmissionHistory, type CodingQuestionReview } from "@/api/codingReview";
import { Button } from "@/shared/ui/primitives/button";
import { ReadOnlySubmission } from "@/features/shared/CodingGradingWorkspace";
import { codingLanguageLabel } from "@/features/shared/codingLanguageLabel";

const number = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });
export const reviewPoints = (value: number | null | undefined) => value == null ? "Pending" : number.format(value);
const gradingReasons: Record<string, string> = {
  CompilationError: "Compilation failed. The compiler could not build this program.",
  RuntimeError: "The program failed while running a test.",
  TimeLimitExceeded: "The program exceeded the test time limit.",
  WrongAnswer: "The program output did not match the expected answer.",
  MemoryLimitExceeded: "The program exceeded the memory limit.",
};
function GradingReason({ submission }: { submission: { status: string; score: number | null; errorCode: string | null } }) {
  const reason = gradingReasons[submission.errorCode ?? ""] ?? gradingReasons[submission.status];
  if (reason) return <p className="text-sm text-destructive">{reason}{submission.errorCode ? ` (${submission.errorCode})` : ""}</p>;
  if (submission.errorCode) return <p className="text-sm text-destructive">Grading error reported by the server: {submission.errorCode}</p>;
  if (submission.status === "Completed" && submission.score === 0) return <p className="text-sm text-muted-foreground">Automatic grading returned 0 points. The review API did not provide a failure reason or individual test results, so compilation errors, runtime errors and wrong answers cannot be distinguished here.</p>;
  return null;
}
const processingLabels: Record<string, string> = {
  Pending: "Waiting to be graded", Dispatching: "Preparing to grade", Running: "Grading in progress",
  Completed: "Grading complete", InfrastructureFailed: "Grading could not be completed",
};

function ReviewError({ failure, onRetry }: { failure: unknown; onRetry: () => void }) {
  const status = failure instanceof ApiFailure && failure.detail.kind === "server" ? failure.detail.status : null;
  const blocked = status === 403 || status === 409;
  return <div role="alert" className="space-y-2">
    <p>{status === 403 ? "You do not have permission to review this coding submission."
      : status === 409 ? "Code review is available after the student submits the attempt. Refresh the gradebook to check its current status."
        : "Coding review could not be loaded. Please try again."}</p>
    {!blocked ? <Button size="exam-compact" variant="outline" onClick={onRetry}>Retry coding review</Button> : null}
  </div>;
}

function SourceCode({ attemptId, questionId, submissionId }: { attemptId: string; questionId: string; submissionId: string }) {
  const code = useQuery({ queryKey: ["examiner", "coding-submission", attemptId, questionId, submissionId], queryFn: () => getCodingSubmission(attemptId, questionId, submissionId), retry: false, meta: { silent: true } });
  if (code.isPending) return <p role="status">Loading submitted code…</p>;
  if (code.isError) {
    const denied = code.error instanceof ApiFailure && code.error.detail.kind === "server" && code.error.detail.status === 403;
    return <div role="alert"><p>{denied ? "You do not have permission to view this submitted code." : "Submitted code could not be loaded."}</p>{!denied ? <Button variant="outline" size="exam-compact" onClick={() => void code.refetch()}>Retry source code</Button> : null}</div>;
  }
  return <div className="space-y-2">
    <p className="text-sm text-muted-foreground">Submission #{code.data.submission.sequence} · {codingLanguageLabel(code.data.submission.languageCode)} · {code.data.usedForGrading ? "Used for grading" : "Not used for grading"}</p>
    <ReadOnlySubmission code={code.data.sourceCode || ""} />
  </div>;
}

function SubmissionHistory({ attemptId, questionId, gradedSubmissionId }: { attemptId: string; questionId: string; gradedSubmissionId?: string }) {
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const history = useQuery({ queryKey: ["examiner", "coding-history", attemptId, questionId, page], queryFn: () => getCodingSubmissionHistory(attemptId, questionId, page), retry: false, meta: { silent: true } });
  if (history.isPending) return <p role="status">Loading submission history…</p>;
  if (history.isError) return <div role="alert"><p>Submission history could not be loaded.</p><Button variant="outline" size="exam-compact" onClick={() => void history.refetch()}>Retry history</Button></div>;
  return <div className="space-y-4">
    {history.data.items.length === 0 ? <p>No submissions recorded.</p> : <ul className="divide-y divide-border rounded-lg border border-border">
      {history.data.items.map((submission) => <li key={submission.submissionId} className="flex flex-wrap items-center justify-between gap-3 p-3">
        <div className="space-y-1"><p className="text-sm font-semibold">#{submission.sequence} · {submission.isRun ? "Test run · Not used for grading" : submission.submissionId === gradedSubmissionId ? "Submission · Used for grading" : "Earlier submission"} · {codingLanguageLabel(submission.languageCode)}</p><p className="text-sm text-muted-foreground">{processingLabels[submission.status] ?? submission.status} · {submission.isRun ? "Run score" : "Submission score"}: {reviewPoints(submission.score)} · {new Date(submission.createdAt).toLocaleString()}</p><GradingReason submission={submission} /></div>
        <Button size="exam-compact" variant="outline" onClick={() => setSelected(submission.submissionId)}>View code #{submission.sequence}</Button>
      </li>)}
    </ul>}
    <div className="flex flex-wrap items-center justify-between gap-2"><Button size="exam-compact" variant="outline" disabled={!history.data.hasPreviousPage} onClick={() => { setPage(page - 1); setSelected(null); }}>Previous</Button><span className="text-sm">Page {page} · {history.data.totalCount} submissions</span><Button size="exam-compact" variant="outline" disabled={!history.data.hasNextPage} onClick={() => { setPage(page + 1); setSelected(null); }}>Next</Button></div>
    {selected ? <SourceCode key={selected} attemptId={attemptId} questionId={questionId} submissionId={selected} /> : null}
  </div>;
}

export function CodingReviewResults({ attemptId, result, loading, error, failure, onRetry, viewerRole = "examiner" }: {
  attemptId: string; result: CodingQuestionReview | undefined; loading: boolean; error: boolean; failure?: unknown; onRetry: () => void; viewerRole?: "examiner" | "lecturer";
}) {
  const [showHistory, setShowHistory] = useState(false);
  const submission = result?.gradedSubmission;
  return <section aria-label="Grading results" className="space-y-3">
    <h4 className="font-semibold">Coding review</h4>
    {loading ? <p role="status">Loading coding review…</p> : error ? <ReviewError failure={failure} onRetry={onRetry} />
      : !result ? <p role="status" className="text-sm text-muted-foreground">Coding review is currently unavailable. The recorded question score is still shown above.</p> : <>
        {submission ? <div className="grid gap-3 rounded-lg border border-border bg-muted/30 p-4 sm:grid-cols-3">
          <div><p className="text-xs text-muted-foreground">Used for grading</p><p className="font-semibold">Submission #{submission.sequence} · {codingLanguageLabel(submission.languageCode)}</p></div>
          <div><p className="text-xs text-muted-foreground">Processing status</p><p role="status" className="font-semibold">{processingLabels[submission.status] ?? submission.status}</p><GradingReason submission={submission} />{viewerRole === "examiner" && submission.status === "InfrastructureFailed" ? <Button asChild size="exam-compact" variant="outline" className="mt-2"><Link to={`/examiner/coding-jobs?attemptId=${encodeURIComponent(attemptId)}`}>Review failed job</Link></Button> : null}</div>
          <div><p className="text-xs text-muted-foreground">Submission score</p><p className="font-semibold">{reviewPoints(submission.score)} / {reviewPoints(result.maxScore)}</p></div>
        </div> : <p>No code was submitted for grading.</p>}
        {submission?.score != null && submission.score !== result.recordedScore ? <p role="status" className="rounded-lg bg-muted/30 p-3 text-sm">The submission score differs from the recorded question grade. Run automatic grading and refresh the gradebook to update the recorded grade.</p> : null}
        <p className="text-sm text-muted-foreground">Only the overall coding score is available. Results and points for individual test cases are not available.</p>
        {submission ? <SourceCode attemptId={attemptId} questionId={result.questionId} submissionId={submission.submissionId} /> : null}
        <details onToggle={(event) => setShowHistory(event.currentTarget.open)} className="border-t border-border"><summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">Submission history</summary>{showHistory ? <SubmissionHistory attemptId={attemptId} questionId={result.questionId} gradedSubmissionId={submission?.submissionId} /> : null}</details>
      </>}
  </section>;
}
