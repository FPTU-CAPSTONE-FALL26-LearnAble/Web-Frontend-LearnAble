import { approvalBlockerMessages, approveAndReleaseResults } from "./approveResults";
import type { ExamGradebook } from "@/api/grading";
const api = vi.hoisted(() => ({ getExamGradebook: vi.fn(), getAttemptGrading: vi.fn(), reviewAttemptResult: vi.fn(), releaseExamResults: vi.fn() }));
vi.mock("@/api/grading", () => api);
const row = (id: string) => ({ attemptId: id, attemptStatus: "Submitted", integrityStatus: "None", reviewedAt: null });
const book = (extra = {}) => ({ releasedAt: null, submitted: 2, revision: "book-r1", canRelease: false, blockingReasons: ["REVIEW_INCOMPLETE"], results: { items: [row("a1")], totalPages: 1 }, ...extra });
const detail = (extra = {}) => ({ scheduleId: "room1", revision: "attempt-r1", attemptStatus: "Submitted", gradingStatus: "Complete", totalScore: 5, questions: [{ score: 5, maxScore: 5 }], reviewedAt: null, reviewNote: "Existing note", requiresMarkingConfirmation: true, markingCompletedAt: "2026-12-02", ...extra });
it("explains a release blocker without treating the combined review step as a blocker", () => {
  expect(approvalBlockerMessages(book() as ExamGradebook)).toEqual([]);
  expect(approvalBlockerMessages(book({ blockingReasons: ["REVIEW_INCOMPLETE", "SHIFT_NOT_ENDED"] }) as ExamGradebook)).toEqual(["The exam shift has not ended. Results can be released after the shift ends."]);
  expect(approvalBlockerMessages(book({ blockingReasons: [] }) as ExamGradebook)).toHaveLength(1);
  expect(approvalBlockerMessages(book({ releasedAt: "released", blockingReasons: ["SHIFT_NOT_ENDED"] }) as ExamGradebook)).toEqual([]);
});
beforeEach(() => {
  vi.resetAllMocks();
  api.getAttemptGrading.mockResolvedValue(detail());
  api.reviewAttemptResult.mockResolvedValue(undefined);
  api.releaseExamResults.mockResolvedValue({ submittedResults: 2 });
});
it("approves every page and releases using the new gradebook revision", async () => {
  api.getExamGradebook.mockResolvedValueOnce(book({ results: { items: [row("a1")], totalPages: 2 } })).mockResolvedValueOnce(book({ results: { items: [row("a2")], totalPages: 2 } })).mockResolvedValueOnce(book({ revision: "book-r3", canRelease: true, blockingReasons: [] }));
  const progress = vi.fn();
  await approveAndReleaseResults("room1", progress);
  expect(api.getExamGradebook).toHaveBeenCalledWith("room1", 2);
  expect(api.reviewAttemptResult).toHaveBeenNthCalledWith(1, "a1", "attempt-r1", { reviewed: true, note: "Existing note" });
  expect(api.reviewAttemptResult).toHaveBeenCalledTimes(2);
  expect(progress).toHaveBeenLastCalledWith(2, 2);
  expect(api.releaseExamResults).toHaveBeenCalledWith("room1", "book-r3");
});
it.each(["MANUAL_GRADING_INCOMPLETE", "INTEGRITY_REVIEW_PENDING", "SHIFT_NOT_ENDED", "MARKING_CONFIRMATION_INCOMPLETE"])("does not review or release while %s remains", async (reason) => {
  api.getExamGradebook.mockResolvedValue(book({ blockingReasons: [reason, "REVIEW_INCOMPLETE"] }));
  await expect(approveAndReleaseResults("room1", vi.fn())).rejects.toThrow();
  expect(api.reviewAttemptResult).not.toHaveBeenCalled();
  expect(api.releaseExamResults).not.toHaveBeenCalled();
});
it("stops without release when a review fails, then skips saved reviews on retry", async () => {
  api.getExamGradebook.mockResolvedValue(book({ results: { items: [row("a1"), row("a2")], totalPages: 1 } }));
  api.reviewAttemptResult.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("Conflict"));
  await expect(approveAndReleaseResults("room1", vi.fn())).rejects.toThrow("Conflict");
  expect(api.releaseExamResults).not.toHaveBeenCalled();
  api.reviewAttemptResult.mockClear();
  api.reviewAttemptResult.mockResolvedValue(undefined);
  api.getExamGradebook.mockReset().mockResolvedValueOnce(book({ results: { items: [{ ...row("a1"), reviewedAt: "saved" }, row("a2")], totalPages: 1 } })).mockResolvedValueOnce(book({ canRelease: true, revision: "fresh", blockingReasons: [] }));
  await approveAndReleaseResults("room1", vi.fn());
  expect(api.reviewAttemptResult).toHaveBeenCalledTimes(1);
  expect(api.reviewAttemptResult).toHaveBeenCalledWith("a2", "attempt-r1", expect.anything());
  expect(api.releaseExamResults).toHaveBeenCalledWith("room1", "fresh");
});
it("does not release if a lecturer has not confirmed the latest attempt", async () => {
  api.getExamGradebook.mockResolvedValue(book());
  api.getAttemptGrading.mockResolvedValue(detail({ markingCompletedAt: null }));
  await expect(approveAndReleaseResults("room1", vi.fn())).rejects.toThrow();
  expect(api.reviewAttemptResult).not.toHaveBeenCalled();
  expect(api.releaseExamResults).not.toHaveBeenCalled();
});
it("rechecks release blockers after saving reviews", async () => {
  api.getExamGradebook.mockResolvedValueOnce(book()).mockResolvedValueOnce(book({ blockingReasons: ["INTEGRITY_REVIEW_PENDING"] }));
  await expect(approveAndReleaseResults("room1", vi.fn())).rejects.toThrow("Reviews were saved");
  expect(api.releaseExamResults).not.toHaveBeenCalled();
});
it("respects the explicit backend approval gate even when legacy release is allowed", async () => {
  api.getExamGradebook.mockResolvedValue(book({ canRelease: true, blockingReasons: [], canApproveAndRelease: false, approveAndReleaseBlockingReasons: ["UNGRADED_ATTEMPTS"] }));
  await expect(approveAndReleaseResults("room1", vi.fn())).rejects.toThrow();
  expect(api.releaseExamResults).not.toHaveBeenCalled();
});
it("releases server-finalized zero results without inventing or reviewing an attempt", async () => {
  const zeroBook = book({ submitted: 0, registered: 2, canRelease: true, blockingReasons: [], canApproveAndRelease: true, approveAndReleaseBlockingReasons: [], results: { items: [{ attemptId: null, totalScore: 0, gradingStatus: "Complete", participationStatus: "Absent" }], totalPages: 1 } });
  api.getExamGradebook.mockResolvedValue(zeroBook);
  await approveAndReleaseResults("room1", vi.fn());
  expect(api.getAttemptGrading).not.toHaveBeenCalled();
  expect(api.reviewAttemptResult).not.toHaveBeenCalled();
  expect(api.releaseExamResults).toHaveBeenCalledWith("room1", "book-r1");
});
