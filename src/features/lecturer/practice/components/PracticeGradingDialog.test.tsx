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
  await user.click(screen.getByRole("button", { name: "Save all scores" }));
  await waitFor(() => expect(api.gradePracticeQuestion).toHaveBeenCalledWith("session-1", "attempt-1", "question-1", {
    expectedRevision: "revision-1", score: 8, feedback: "Correct",
  }));
});

it("shows Coding as automatically graded and never offers a manual score", async () => {
  api.getPracticeGrading.mockResolvedValue({ attemptId: "attempt-1", revision: "revision-1", questions: [{ attemptQuestionId: "question-1", position: 1, questionType: "Coding", content: "Print a sum.", answerText: "int main(void) { return 0; }", referenceAnswer: null, gradingCriteria: null, maxScore: 5, score: 4, feedback: null }] });
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><PracticeGradingDialog sessionId="session-1" attemptId="attempt-1" studentName="An" onClose={vi.fn()} /></QueryClientProvider>);
  expect(await screen.findByRole("region", { name: "Coding problem" })).toHaveTextContent("Print a sum.");
  expect(screen.getByRole("textbox", { name: "Submitted source code" })).toHaveAttribute("aria-readonly", "true");
  expect(screen.getByText(/Automatically graded/)).toHaveTextContent("4 / 5");
  expect(screen.queryByLabelText("Score (0–5)")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Save all scores" })).not.toBeInTheDocument();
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
  await user.click(screen.getByRole("button", { name: "Save all scores" }));
  await waitFor(() => expect(api.gradePracticeAttemptQuestion).toHaveBeenCalledWith("attempt-9", "question-1", { expectedRevision: "revision-1", score: 3, feedback: null }));
  await waitFor(() => expect(onGraded).toHaveBeenCalled());
  expect(api.getPracticeGrading).not.toHaveBeenCalled();
  expect(api.gradePracticeQuestion).not.toHaveBeenCalled();
});

it("uses the exam diagram workspace and retains drafts between questions", async () => {
  api.getPracticeAttemptGrading.mockResolvedValue({ attemptId: "attempt-9", revision: "revision-1", scenario: { content: "Clinic case" }, questions: [1,2].map(position => ({ attemptQuestionId: `q${position}`, position, questionType: "Essay", answerFormat: "PlantUml", content: `Draw diagram ${position}`, answerText: "@startuml\nA -> B\n@enduml", maxScore: 5, score: null, feedback: null })) });
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><PracticeGradingDialog attemptId="attempt-9" studentName="An" onClose={vi.fn()} /></QueryClientProvider>);
  expect(await screen.findByText("Clinic case")).toBeInTheDocument();
  expect(screen.getByText("View PlantUML code")).toBeInTheDocument();
  await user.type(screen.getByLabelText("Score (0–5)"), "3");
  await user.click(screen.getByRole("button", { name: "Question 2, awaiting score" }));
  await user.type(screen.getByLabelText("Score (0–5)"), "4");
  await user.click(screen.getByRole("button", { name: "Question 1, awaiting score" }));
  expect(screen.getByLabelText("Score (0–5)")).toHaveValue(3);
});

it("saves sequential revisions and retries only the unsaved question after partial failure", async () => {
  const questions = [1,2].map(position => ({ attemptQuestionId: `q${position}`, position, questionType: "Essay", content: `Explain ${position}`, answerText: "An answer", maxScore: 5, score: null, feedback: null }));
  const original = { attemptId: "attempt-9", revision: "r1", questions };
  const afterFirst = { ...original, revision: "r2", questions: [{ ...questions[0], score: 3 }, questions[1]] };
  api.getPracticeAttemptGrading.mockResolvedValue(original);
  api.gradePracticeAttemptQuestion.mockResolvedValueOnce(afterFirst).mockRejectedValueOnce(new Error("Temporary failure")).mockResolvedValueOnce({ ...afterFirst, revision: "r3", questions: afterFirst.questions.map(q => ({ ...q, score: q.position === 1 ? 3 : 4 })) });
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><PracticeGradingDialog attemptId="attempt-9" studentName="An" onClose={vi.fn()} /></QueryClientProvider>);
  await screen.findByText("Explain 1");
  await user.type(screen.getByLabelText("Score (0–5)"), "3");
  await user.click(screen.getByRole("button", { name: "Question 2" }));
  await user.type(screen.getByLabelText("Score (0–5)"), "4");
  await user.click(screen.getByRole("button", { name: "Save all scores" }));
  await screen.findByText(/Unsaved scores are kept/);
  expect(api.gradePracticeAttemptQuestion).toHaveBeenNthCalledWith(2, "attempt-9", "q2", { expectedRevision: "r2", score: 4, feedback: null });
  expect(screen.getByLabelText("Score (0–5)")).toHaveValue(4);
  await user.click(screen.getByRole("button", { name: "Save all scores" }));
  await waitFor(() => expect(api.gradePracticeAttemptQuestion).toHaveBeenCalledTimes(3));
  expect(api.gradePracticeAttemptQuestion).toHaveBeenNthCalledWith(3, "attempt-9", "q2", { expectedRevision: "r2", score: 4, feedback: null });
});


it("shows the server's automatic MCQ score and selected options without manual score inputs", async () => {
  api.getPracticeAttemptGrading.mockResolvedValue({ attemptId: "mcq", revision: "r1", questions: [{
    attemptQuestionId: "q1", position: 1, questionType: "Multiple", content: "Select valid C types.",
    maxScore: 1, score: 0, answerText: null, selectedOptionIds: ["b"],
    options: [{ optionId: "a", content: "int", isCorrect: true }, { optionId: "b", content: "integer", isCorrect: false }],
  }] });
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><PracticeGradingDialog attemptId="mcq" studentName="An" onClose={vi.fn()} /></QueryClientProvider>);
  expect(await screen.findByText("Select valid C types.")).toBeInTheDocument();
  expect(screen.getByText(/Automatically graded/)).toHaveTextContent("0 / 1");
  expect(screen.getByText("Selected · Incorrect answer")).toBeInTheDocument();
  expect(screen.getByText("Not selected · Correct answer")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Save all scores" })).not.toBeInTheDocument();
});
