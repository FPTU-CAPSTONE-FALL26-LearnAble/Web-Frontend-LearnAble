import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PracticeGradingDialog } from "./PracticeGradingDialog";

const api = vi.hoisted(() => ({ getPracticeGrading: vi.fn(), gradePracticeQuestion: vi.fn(), getPracticeAttemptGrading: vi.fn(), gradePracticeAttemptQuestion: vi.fn() }));
vi.mock("@/api/practiceSessions", () => api);
Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect ??= () => new DOMRect();

beforeEach(() => vi.clearAllMocks());

it("grades a practice essay with the current revision", async () => {
  api.getPracticeGrading.mockResolvedValue({
    attemptId: "attempt-1", revision: "revision-1", questions: [{
      attemptQuestionId: "question-1", position: 1, questionType: "Essay", content: "Define a binary tree.",
      answerText: "Each node has at most two children.", referenceAnswer: null, gradingCriteria: null,
      maxScore: 10, score: null, feedback: null,
    }],
  });
  api.gradePracticeQuestion.mockResolvedValue({ attemptId: "attempt-1", revision: "revision-2", questions: [] });
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <PracticeGradingDialog sessionId="session-1" attemptId="attempt-1" studentName="An" onClose={vi.fn()} />
    </QueryClientProvider>,
  );
  expect(await screen.findByText("Define a binary tree.")).toBeInTheDocument();
  await user.type(screen.getByLabelText("Score (0–10)"), "8");
  await user.type(screen.getByLabelText("Feedback (optional)"), "Correct");
  await user.click(screen.getByRole("button", { name: "Save grade" }));
  await waitFor(() => expect(api.gradePracticeQuestion).toHaveBeenCalledWith("session-1", "attempt-1", "question-1", {
    expectedRevision: "revision-1", score: 8, feedback: "Correct",
  }));
});

it("shows a Coding answer in a read-only editor and keeps manual Practice grading", async () => {
  api.getPracticeGrading.mockResolvedValue({ attemptId: "attempt-1", revision: "revision-1", questions: [{ attemptQuestionId: "question-1", position: 1, questionType: "Coding", content: "Print a sum.", answerText: "int main(void) { return 0; }", referenceAnswer: null, gradingCriteria: null, maxScore: 5, score: null, feedback: null }] });
  api.gradePracticeQuestion.mockResolvedValue({ attemptId: "attempt-1", revision: "revision-2", questions: [] });
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><PracticeGradingDialog sessionId="session-1" attemptId="attempt-1" studentName="An" onClose={vi.fn()} /></QueryClientProvider>);
  expect(await screen.findByRole("region", { name: "Coding problem" })).toHaveTextContent("Print a sum.");
  expect(screen.getByRole("textbox", { name: "Submitted source code" })).toHaveAttribute("aria-readonly", "true");
  await user.type(screen.getByLabelText("Score (0–5)"), "4");
  await user.click(screen.getByRole("button", { name: "Save grade" }));
  await waitFor(() => expect(api.gradePracticeQuestion).toHaveBeenCalledWith("session-1", "attempt-1", "question-1", { expectedRevision: "revision-1", score: 4, feedback: null }));
});

it("grades a self-paced attempt by attempt id when no session is given", async () => {
  api.getPracticeAttemptGrading.mockResolvedValue({
    attemptId: "attempt-9", revision: "revision-1", questions: [{
      attemptQuestionId: "question-1", position: 2, questionType: "Essay", content: "Explain inheritance.",
      answerText: "A class reuses another.", referenceAnswer: null, gradingCriteria: null, maxScore: 4, score: null, feedback: null,
    }],
  });
  api.gradePracticeAttemptQuestion.mockResolvedValue({ attemptId: "attempt-9", revision: "revision-2", questions: [] });
  const onGraded = vi.fn();
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><PracticeGradingDialog attemptId="attempt-9" studentName="An" onClose={vi.fn()} onGraded={onGraded} /></QueryClientProvider>);
  expect(await screen.findByText("Explain inheritance.")).toBeInTheDocument();
  await user.type(screen.getByLabelText("Score (0–4)"), "3");
  await user.click(screen.getByRole("button", { name: "Save grade" }));
  await waitFor(() => expect(api.gradePracticeAttemptQuestion).toHaveBeenCalledWith("attempt-9", "question-1", { expectedRevision: "revision-1", score: 3, feedback: null }));
  await waitFor(() => expect(onGraded).toHaveBeenCalled());
  expect(api.getPracticeGrading).not.toHaveBeenCalled();
  expect(api.gradePracticeQuestion).not.toHaveBeenCalled();
});
