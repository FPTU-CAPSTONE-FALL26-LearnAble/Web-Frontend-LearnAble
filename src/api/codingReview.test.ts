import { ApiFailure } from "@/api/client";
import { codingReviewSchema, getCodingSubmission, getCodingSubmissionHistory, getAttemptCodingReview, isCodingReviewPending } from "./codingReview";

const reply = { attemptId: "attempt-1", questions: [] };
const respond = (body: unknown, status = 200) => vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify(body), { status }));

describe("coding review API", () => {
  afterEach(() => vi.restoreAllMocks());

  it("requests the operator-only endpoint and parses its envelope", async () => {
    const fetch = respond({ success: true, data: reply });
    await expect(getAttemptCodingReview("attempt-1")).resolves.toEqual(reply);
    expect(fetch.mock.calls[0][0]).toBe("/api/v1/exam-attempts/attempt-1/coding-review");
  });

  it.each([404, 501])("treats HTTP %s as unavailable details", async (status) => {
    respond({}, status);
    await expect(getAttemptCodingReview("attempt-1")).resolves.toBeNull();
  });

  it.each([403, 500])("does not disguise HTTP %s as unsupported", async (status) => {
    respond({ message: "Cannot load" }, status);
    await expect(getAttemptCodingReview("attempt-1")).rejects.toBeInstanceOf(ApiFailure);
  });

  it.each([
    { success: false, data: null },
    { success: true, data: { attemptId: "other-student", questions: [] } },
    { success: true, data: { attemptId: "attempt-1", questions: [{ score: 5 }] } },
  ])("rejects failed, mismatched or malformed responses (%j)", async (body) => {
    respond(body);
    await expect(getAttemptCodingReview("attempt-1")).rejects.toBeInstanceOf(ApiFailure);
  });

  it("polls only explicitly pending states", () => {
    expect(isCodingReviewPending(null)).toBe(false);
    for (const status of ["Pending", "Dispatching", "Running", "Completed", "InfrastructureFailed", "NoSubmission", "NewStatus"]) {
      const data = codingReviewSchema.parse({ ...reply, questions: [{ questionId: "q1", position: 1, content: "Problem", maxScore: 5, recordedScore: null, gradedSubmission: { submissionId: "s1", sequence: 1, isRun: false, languageCode: "c", status, score: null, errorCode: null, createdAt: "2026-12-01T00:00:00Z", answerRevision: 1 } }] });
      expect(isCodingReviewPending(data)).toBe(["Pending", "Dispatching", "Running"].includes(status));
    }
  });
});

it("requests paginated history and the chosen submission source", async () => {
  const submission = { submissionId: "s2", sequence: 2, isRun: true, languageCode: "c", status: "Completed", score: 3, errorCode: null, createdAt: "2026-12-01T00:00:00Z", answerRevision: 2 };
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(JSON.stringify({ success: true, data: { items: [submission], pageNumber: 2, pageSize: 20, totalCount: 21, totalPages: 2, hasPreviousPage: true, hasNextPage: false } }))).mockResolvedValueOnce(new Response(JSON.stringify({ success: true, data: { submission, sourceCode: "student code", usedForGrading: false } })));
  expect((await getCodingSubmissionHistory("a1", "q1", 2)).items[0].isRun).toBe(true);
  expect(fetch.mock.calls[0][0]).toBe("/api/v1/exam-attempts/a1/coding-review/questions/q1/submissions?page=2&pageSize=20");
  expect((await getCodingSubmission("a1", "q1", "s2")).sourceCode).toBe("student code");
  expect(fetch.mock.calls[1][0]).toBe("/api/v1/exam-attempts/a1/coding-review/questions/q1/submissions/s2");
  vi.restoreAllMocks();
});
