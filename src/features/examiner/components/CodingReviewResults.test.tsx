import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiFailure } from "@/api/client";
import type { CodingQuestionReview } from "@/api/codingReview";
const api = vi.hoisted(() => ({ source: vi.fn(), history: vi.fn() }));
vi.mock("@/api/codingReview", async (original) => ({ ...await original<typeof import("@/api/codingReview")>(), getCodingSubmission: api.source, getCodingSubmissionHistory: api.history }));
import { CodingReviewResults } from "./CodingReviewResults";
const submission = { submissionId: "s1", sequence: 1, isRun: false, languageCode: "c", status: "Completed", score: 4, errorCode: null, createdAt: "2026-12-01T00:00:00Z", answerRevision: 1 };
const result: CodingQuestionReview = { questionId: "q1", position: 1, content: "Problem", maxScore: 5, recordedScore: 3, gradedSubmission: submission };
function view(props: Partial<React.ComponentProps<typeof CodingReviewResults>> = {}) {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><CodingReviewResults attemptId="a1" result={result} loading={false} error={false} onRetry={() => {}} {...props} /></QueryClientProvider>);
}
beforeEach(() => {
  vi.clearAllMocks();
  api.source.mockResolvedValue({ submission, sourceCode: "int main() { return 0; }", usedForGrading: true });
  api.history.mockImplementation(async (_a, _q, page) => ({ items: [submission], pageNumber: page, totalCount: 21, hasNextPage: page === 1, hasPreviousPage: page > 1 }));
});
it("shows actual submission score without inventing test case evidence", () => {
  view(); expect(screen.getByText("4 / 5")).toBeInTheDocument();
  expect(screen.getByText(/Only the overall coding score/)).toBeInTheDocument();
  expect(api.source).not.toHaveBeenCalled(); expect(api.history).not.toHaveBeenCalled();
});
it("fetches the selected submission source only when expanded", async () => {
  view(); fireEvent.click(screen.getByText("Submitted code"));
  expect(await screen.findByText("int main() { return 0; }")).toBeInTheDocument();
  expect(api.source).toHaveBeenCalledWith("a1", "q1", "s1");
});
it("loads paginated history and opens source for that submission", async () => {
  view(); fireEvent.click(screen.getByText("Submission history"));
  fireEvent.click(await screen.findByRole("button", { name: "View code #1" }));
  expect(await screen.findByText("int main() { return 0; }")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await waitFor(() => expect(api.history).toHaveBeenCalledWith("a1", "q1", 2));
});
it("does not expose stale results after a request fails", () => { view({ error: true }); expect(screen.queryByText("4 / 5")).not.toBeInTheDocument(); expect(screen.getByRole("button", { name: "Retry coding review" })).toBeInTheDocument(); });
it("handles questions without a graded submission", () => { view({ result: { ...result, gradedSubmission: null } }); expect(screen.getByText("No code was submitted for grading.")).toBeInTheDocument(); expect(screen.queryByText("Submitted code")).not.toBeInTheDocument(); });

it.each([403, 409])("does not offer a pointless retry for HTTP %s", (status) => {
  view({ error: true, failure: new ApiFailure({ kind: "server", status }) });
  expect(screen.getByRole("alert")).toHaveTextContent(status === 403 ? "permission" : "after the student submits");
  expect(screen.queryByRole("button", { name: "Retry coding review" })).not.toBeInTheDocument();
});
it("explains when the submission score has not been recorded in the gradebook", () => {
  view(); expect(screen.getByText(/submission score differs from the recorded question grade/)).toBeInTheDocument();
});
it("marks runs as excluded and identifies the selected grading submission in history", async () => {
  api.history.mockResolvedValue({ items: [submission, { ...submission, submissionId: "run", sequence: 2, isRun: true }], pageNumber: 1, totalCount: 2, hasNextPage: false, hasPreviousPage: false });
  view(); fireEvent.click(screen.getByText("Submission history"));
  expect(await screen.findByText(/Test run · Not used for grading/)).toBeInTheDocument();
  expect(screen.getByText(/Submission · Used for grading/)).toBeInTheDocument();
});
