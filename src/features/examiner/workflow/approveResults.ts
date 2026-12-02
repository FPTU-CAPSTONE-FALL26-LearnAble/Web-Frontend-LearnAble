import { getExamGradebook, getAttemptGrading, reviewAttemptResult, releaseExamResults, type ExamGradebook } from "@/api/grading";

export const approvalBlockers = (book: ExamGradebook) => book.blockingReasons.filter((reason) => reason !== "REVIEW_INCOMPLETE");

/** Reviews and release are separate revision-checked BE writes. Retry skips persisted reviews. */
export async function approveAndReleaseResults(scheduleId: string, progress: (done: number, total: number) => void) {
  const first = await getExamGradebook(scheduleId);
  if (first.releasedAt) return { submittedResults: first.submitted };
  if (approvalBlockers(first).length) throw new Error("Complete grading, lecturer confirmation and all release checks before approval.");
  if (!first.canRelease && !first.blockingReasons.includes("REVIEW_INCOMPLETE")) throw new Error("Results are not ready. Refresh the gradebook.");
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
