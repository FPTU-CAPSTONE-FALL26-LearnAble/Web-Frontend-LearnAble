import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { ApiFailure } from "@/api/client";
import type { CodingQuestionReview } from "@/api/codingReview";
const api = vi.hoisted(() => ({ source: vi.fn(), history: vi.fn() }));
vi.mock("@/api/codingReview", async (original) => ({ ...await original<typeof import("@/api/codingReview")>(), getCodingSubmission: api.source, getCodingSubmissionHistory: api.history }));
import { CodingReviewResults } from "./CodingReviewResults";
Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect ??= () => new DOMRect();
const submission = { submissionId: "s1", sequence: 1, isRun: false, languageCode: "c", status: "Completed", score: 4, errorCode: null, createdAt: "2026-12-01T00:00:00Z", answerRevision: 1 };
const result: CodingQuestionReview = { questionId: "q1", position: 1, content: "Problem", maxScore: 5, recordedScore: 3, gradedSubmission: submission };
function view(props: Partial<React.ComponentProps<typeof CodingReviewResults>> = {}) {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><CodingReviewResults attemptId="a1" result={result} loading={false} error={false} onRetry={() => {}} {...props} /></MemoryRouter></QueryClientProvider>);
}
beforeEach(() => {
  vi.clearAllMocks();
  api.source.mockResolvedValue({ submission, sourceCode: "int main() { return 0; }", usedForGrading: true });
  api.history.mockImplementation(async (_a, _q, page) => ({ items: [submission], pageNumber: page, totalCount: 21, hasNextPage: page === 1, hasPreviousPage: page > 1 }));
});
it("shows actual submission score without inventing test case evidence", () => {
  view(); expect(screen.getByText("4 / 5")).toBeInTheDocument();
  expect(screen.getByText(/Only the overall coding score/)).toBeInTheDocument();
  expect(api.source).toHaveBeenCalledWith("a1", "q1", "s1"); expect(api.history).not.toHaveBeenCalled();
});
it("shows the graded submission in a read-only editor", async () => {
  view();
  expect(await screen.findByRole("textbox", { name: "Submitted source code" })).toHaveTextContent("int main() { return 0; }");
  expect(screen.getByRole("textbox", { name: "Submitted source code" })).toHaveAttribute("aria-readonly", "true");
  expect(api.source).toHaveBeenCalledWith("a1", "q1", "s1");
});

it("shows a friendly language name instead of a compiler identifier", async () => {
  view({ result: { ...result, gradedSubmission: { ...submission, languageCode: "c-gcc-9.2.0" } } });
  expect(screen.getByText("Submission #1 · C")).toBeInTheDocument();
  await screen.findByRole("textbox", { name: "Submitted source code" });
  expect(screen.queryByText(/c-gcc-9.2.0/)).not.toBeInTheDocument();
});
it("loads paginated history and opens source for that submission", async () => {
  view(); fireEvent.click(screen.getByText("Submission history"));
  fireEvent.click(await screen.findByRole("button", { name: "View code #1" }));
  expect((await screen.findAllByRole("textbox", { name: "Submitted source code" })).length).toBeGreaterThan(1);
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await waitFor(() => expect(api.history).toHaveBeenCalledWith("a1", "q1", 2));
});
it("does not expose stale results after a request fails", () => { view({ error: true }); expect(screen.queryByText("4 / 5")).not.toBeInTheDocument(); expect(screen.getByRole("button", { name: "Retry coding review" })).toBeInTheDocument(); });
it("handles questions without a graded submission", () => { view({ result: { ...result, gradedSubmission: null } }); expect(screen.getByText("No code was submitted for grading.")).toBeInTheDocument(); expect(screen.queryByText("Submitted code")).not.toBeInTheDocument(); });

it("opens job recovery from an infrastructure failure", () => {
  view({ result: { ...result, gradedSubmission: { ...submission, status: "InfrastructureFailed", score: null } } });
  expect(screen.getByRole("link", { name: "Review failed job" })).toHaveAttribute("href", "/examiner/coding-jobs?attemptId=a1");
});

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

it("explains zero scores when the server provides no diagnostic", () => {
  view({ result: { ...result, gradedSubmission: { ...submission, score: 0 } } });
  expect(screen.getByText(/Automatic grading returned 0 points/)).toHaveTextContent("did not provide a failure reason");
});
it("explains a compiler error when the server reports it", () => {
  view({ result: { ...result, gradedSubmission: { ...submission, score: 0, errorCode: "CompilationError" } } });
  expect(screen.getByText(/Compilation failed/)).toHaveTextContent("compiler could not build");
});
