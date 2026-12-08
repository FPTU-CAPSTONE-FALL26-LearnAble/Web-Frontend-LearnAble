import { getExamGradebook, getAttemptGrading, reviewAttemptResult, releaseExamResults, type ExamGradebook } from "@/api/grading";

export const approvalBlockers = (book: ExamGradebook) => (book.approveAndReleaseBlockingReasons ?? book.blockingReasons).filter((reason) => reason !== "REVIEW_INCOMPLETE");
export const canApproveResults = (book: ExamGradebook) => approvalBlockers(book).length === 0 &&
  (book.canApproveAndRelease ?? (book.canRelease || book.blockingReasons.includes("REVIEW_INCOMPLETE")));

export function approvalBlockerMessages(book: ExamGradebook): string[] {
  if (book.releasedAt) return [];
  const messages: Record<string, string> = {
    SHIFT_NOT_ENDED: "The exam shift has not ended. Results can be released after the shift ends.",
    UNGRADED_ATTEMPTS: "Some submitted papers still need grading. Run automatic grading and complete any remaining marks.",
    MANUAL_GRADING_INCOMPLETE: "Some answers still need manual marks from the assigned lecturer.",
    MARKING_CONFIRMATION_INCOMPLETE: "The assigned lecturer must confirm that marking is complete.",
    INTEGRITY_REVIEW_PENDING: "Resolve the outstanding incident reviews before releasing results.",
  };
  const blockers = approvalBlockers(book);
  if (blockers.length) return [...new Set(blockers.map((reason) => messages[reason] ?? "Results are not yet eligible for release. Refresh the gradebook; if this continues, contact support."))];
  if (!canApproveResults(book)) return ["Results are not yet eligible for release. Refresh the gradebook; if this continues, contact support."];
  return [];
}

/** Reviews and release are separate revision-checked BE writes. Retry skips persisted reviews. */
export async function approveAndReleaseResults(scheduleId: string, progress: (done: number, total: number) => void) {
  const first = await getExamGradebook(scheduleId);
  if (first.releasedAt) return { submittedResults: first.submitted };
  if (approvalBlockers(first).length) throw new Error("Complete grading, lecturer confirmation and all release checks before approval.");
  if (!canApproveResults(first)) throw new Error("Results are not ready. Refresh the gradebook.");
  const rows = [...first.results.items];
  for (let page = 2; page <= first.results.totalPages; page++) {
    rows.push(...(await getExamGradebook(scheduleId, page)).results.items);
  }
  const pending = [...new Set(rows.filter((row) => row.attemptId && row.attemptStatus === "Submitted" && row.integrityStatus !== "Invalidated" && !row.reviewedAt).map((row) => row.attemptId!))];
  progress(0, pending.length);
  for (let index = 0; index < pending.length; index++) {
    const id = pending[index];
    const detail = await getAttemptGrading(id);
    if (!detail.reviewedAt) {
      if (detail.scheduleId !== scheduleId || detail.attemptStatus !== "Submitted" || detail.gradingStatus !== "Complete" || detail.totalScore == null || detail.questions.some((question) => question.score == null || !Number.isFinite(question.score) || question.score < 0 || question.score > question.maxScore) || detail.requiresMarkingConfirmation && !detail.markingCompletedAt) {
        throw new Error("A paper is incomplete or changed. Refresh and finish grading before approval.");
      }
      await reviewAttemptResult(id, detail.revision, { reviewed: true, note: detail.reviewNote ?? null });
    }
    progress(index + 1, pending.length);
  }
  const latest = await getExamGradebook(scheduleId);
  if (!latest.canRelease) throw new Error("Reviews were saved, but release checks changed. Refresh the gradebook and resolve the remaining checks.");
  return releaseExamResults(scheduleId, latest.revision);
}
