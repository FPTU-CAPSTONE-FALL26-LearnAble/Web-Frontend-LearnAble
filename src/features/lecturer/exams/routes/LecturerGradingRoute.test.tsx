import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { LecturerGradingRoute } from "./LecturerGradingRoute";
import { gradeEssayQuestion, type ExamGradingDetail } from "@/api/grading";
import { getAttemptCodingReview, getCodingSubmission } from "@/api/codingReview";
import { ApiFailure } from "@/api/client";
const api = vi.hoisted(() => ({ getLecturerAttemptGrading: vi.fn(async () => ({ studentName: "Demo student", attemptId: "pending", maxScore: 10, autoScore: 3, manualScore: null, totalScore: null, revision: "r1", questions: [] })), getLecturerGradingAssignments: vi.fn(async () => ({ items: [{ attemptId: "done", markingCompletedAt: "2026-11-20" }, { attemptId: "pending", markingCompletedAt: null }] })) }));
vi.mock("@/api/grading", async (original) => ({ ...await original<typeof import("@/api/grading")>(), ...api, gradeEssayQuestion: vi.fn() }));
vi.mock("@/api/codingReview", async (original) => ({ ...await original<typeof import("@/api/codingReview")>(), getAttemptCodingReview: vi.fn(), getCodingSubmission: vi.fn() }));
Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect ??= () => new DOMRect();

describe("Lecturer marking workspace", () => {
  it("saves all edited essays sequentially using the latest revision for each question", async () => {
    const current = { studentName: "Demo student", attemptId: "pending", maxScore: 2, autoScore: 0, manualScore: null, totalScore: null, revision: "r1", questions: [
      { attemptQuestionId: "q1", position: 1, questionType: "Essay", content: "Explain a stack", maxScore: 1, score: null, feedback: null },
      { attemptQuestionId: "q2", position: 2, questionType: "Essay", content: "Explain a queue", maxScore: 1, score: null, feedback: null },
    ] } as unknown as ExamGradingDetail;
    api.getLecturerAttemptGrading.mockImplementation(async () => structuredClone(current) as never);
    const writes = vi.mocked(gradeEssayQuestion).mockImplementation(async (_attempt, questionId, revision, input) => {
      expect(revision).toBe(current.revision);
      const question = current.questions.find((item) => item.attemptQuestionId === questionId)!;
      question.score = input.score ?? null;
      question.feedback = input.feedback ?? null;
      current.revision = "r2";
    });
    render(<QueryClientProvider client={new QueryClient()}><LecturerGradingRoute /></QueryClientProvider>);
    await screen.findByText("Explain a stack");
    expect(screen.queryByRole("button", { name: "Save score" })).not.toBeInTheDocument();
    const scores = screen.getAllByLabelText("Score");
    fireEvent.change(scores[0], { target: { value: "0" } });
    fireEvent.change(scores[1], { target: { value: "2" } });
    expect(screen.getByRole("button", { name: "Save all scores" })).toBeDisabled();
    expect(scores[1]).toHaveAttribute("aria-invalid", "true");
    fireEvent.change(scores[1], { target: { value: "1" } });
    fireEvent.change(screen.getAllByLabelText("Feedback")[1], { target: { value: "Correct" } });
    fireEvent.click(screen.getByRole("button", { name: "Save all scores" }));
    await waitFor(() => expect(writes).toHaveBeenCalledTimes(2));
    expect(writes).toHaveBeenNthCalledWith(1, "pending", "q1", "r1", { score: 0, feedback: null });
    expect(writes).toHaveBeenNthCalledWith(2, "pending", "q2", "r2", { score: 1, feedback: "Correct" });
    await screen.findByText("All changes saved");
  });
  it("uses the diagram viewer for a PlantUML answer and keeps score entry available", async () => {
    api.getLecturerAttemptGrading.mockResolvedValue({ studentName: "Demo student", attemptId: "pending", revision: "r1", maxScore: 10, questions: [{ attemptQuestionId: "uml-1", position: 1, questionType: "Essay", answerFormat: "PlantUml", content: "Draw a class diagram", answerText: "@startuml\nclass Student\n@enduml", maxScore: 10, score: null, feedback: null }] } as never);
    render(<QueryClientProvider client={new QueryClient()}><LecturerGradingRoute /></QueryClientProvider>);
    expect(await screen.findByText("View PlantUML code")).toBeInTheDocument();
    expect(screen.getByLabelText("Score")).toBeEnabled();
    expect(screen.getByLabelText("Feedback")).toBeEnabled();
  });
  it("shows pending assignments immediately and opens the first pending attempt automatically", async () => {
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><LecturerGradingRoute /></QueryClientProvider>);
    expect(await screen.findByRole("heading", { name: "Paper 2" })).toBeInTheDocument();
    expect(screen.getByText((_, element) => element?.tagName === "P" && element.textContent === "1 pending · 1 completed")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Choose paper" }));
    expect(screen.getByRole("button", { name: /Paper 2 · PENDING/ })).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(api.getLecturerAttemptGrading).toHaveBeenCalledWith("pending"));
  });
});

function renderWorkspace() {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><LecturerGradingRoute /></QueryClientProvider>);
}
it("paginates hundreds of papers without reading every answer", async () => {
  api.getLecturerGradingAssignments.mockResolvedValue({ items: Array.from({ length: 105 }, (_, index) => ({ attemptId: `attempt-${index}`, markingCompletedAt: null })) });
  api.getLecturerAttemptGrading.mockClear();
  api.getLecturerAttemptGrading.mockImplementation(async (...args: unknown[]) => ({ studentName: `Student ${args[0]}`, studentCode: `SE-${args[0]}`, attemptId: args[0], revision: "r1", maxScore: 10, questions: [] }) as never);
  renderWorkspace();
  const picker = await screen.findByRole("button", { name: "Choose paper" });
  await waitFor(() => expect(picker).toBeEnabled());
  fireEvent.click(picker);
  expect(await screen.findByRole("button", { name: "Paper 1 · ATTEMPT-" })).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole("button", { name: "Paper 10 · ATTEMPT-" })).toBeInTheDocument());
  expect(screen.getByText("1–10 of 105")).toBeInTheDocument();
  expect(api.getLecturerAttemptGrading).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Next assignment page" }));
  expect(await screen.findByRole("button", { name: "Paper 11 · ATTEMPT-" })).toBeInTheDocument();
  expect(screen.getByText("11–20 of 105")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Paper 1 · ATTEMPT-" })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Search attempt ID"), { target: { value: "attempt-104" } });
  expect(await screen.findByRole("button", { name: "Paper 105 · ATTEMPT-" })).toBeInTheDocument();
  expect(screen.getByText("1–1 of 1")).toBeInTheDocument();
});
it("keeps unsaved scores when moving between papers", async () => {
  api.getLecturerGradingAssignments.mockResolvedValue({ items: [{ attemptId: "paper-a", markingCompletedAt: null }, { attemptId: "paper-b", markingCompletedAt: null }] });
  api.getLecturerAttemptGrading.mockImplementation(async (...args: unknown[]) => ({ studentName: args[0] === "paper-a" ? "Student A" : "Student B", studentCode: args[0] === "paper-a" ? "SE001" : "SE002", attemptId: args[0], revision: "r1", maxScore: 10, questions: [{ attemptQuestionId: "q1", position: 1, questionType: "Essay", content: "Explain a stack", answerText: "LIFO", maxScore: 10, score: null, feedback: null }] }) as never);
  renderWorkspace();
  await screen.findByRole("heading", { name: "Paper 1" });
  expect(screen.queryByText("Student A")).not.toBeInTheDocument();
  expect(screen.queryByText(/SE001/)).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Score"), { target: { value: "7" } });
  fireEvent.click(screen.getByRole("button", { name: "Next paper" }));
  await screen.findByRole("heading", { name: "Paper 2" });
  expect(screen.getByLabelText("Score")).toHaveValue(null);
  fireEvent.click(screen.getByRole("button", { name: "Previous paper" }));
  await screen.findByRole("heading", { name: "Paper 1" });
  expect(screen.getByLabelText("Score")).toHaveValue(7);
});

it("keeps a completed single paper to one overview without redundant notices or navigation", async () => {
  api.getLecturerGradingAssignments.mockResolvedValue({ items: [{ attemptId: "finished", markingCompletedAt: "2026-12-02" }] });
  api.getLecturerAttemptGrading.mockResolvedValue({ attemptId: "finished", studentName: "Hidden Student", studentCode: "SE123", revision: "r1", markingCompletedAt: "2026-12-02", maxScore: 10, autoScore: 0, manualScore: 8, totalScore: 8, questions: [{ attemptQuestionId: "q1", position: 1, questionType: "Essay", score: 8, maxScore: 10 }] } as never);
  renderWorkspace();
  expect(await screen.findByRole("button", { name: "Reopen marking" })).toBeEnabled();
  expect(screen.getByRole("region", { name: "Paper overview" })).toHaveTextContent("Completed");
  expect(screen.queryByRole("navigation", { name: "Browse assigned papers" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Next assignment page" })).not.toBeInTheDocument();
  expect(screen.queryByText("Finish marking")).not.toBeInTheDocument();
  expect(screen.queryByText(/Marking is complete/)).not.toBeInTheDocument();
  expect(screen.queryByText("Hidden Student")).not.toBeInTheDocument();
  expect(screen.queryByText(/SE123/)).not.toBeInTheDocument();
});

it("lets a Lecturer read an automatically graded Coding submission without score controls", async () => {
  vi.mocked(gradeEssayQuestion).mockClear();
  const submission = { submissionId: "s1", sequence: 1, isRun: false, languageCode: "c", status: "Completed", score: 4, errorCode: null, createdAt: "2026-12-02", answerRevision: 1 };
  api.getLecturerAttemptGrading.mockResolvedValue({ attemptId: "pending", studentName: "Student", attemptStatus: "Submitted", revision: "r1", maxScore: 5, autoScore: 4, manualScore: 0, totalScore: 4, questions: [{ attemptQuestionId: "q1", position: 1, questionType: "Coding", content: "Print the sum.", score: 4, maxScore: 5 }] } as never);
  vi.mocked(getAttemptCodingReview).mockResolvedValue({ attemptId: "pending", questions: [{ questionId: "q1", position: 1, content: "Print the sum.", maxScore: 5, recordedScore: 4, gradedSubmission: submission }] });
  vi.mocked(getCodingSubmission).mockResolvedValue({ submission, sourceCode: "int main(void) { return 0; }", usedForGrading: true });
  renderWorkspace();
  expect(await screen.findByRole("region", { name: "Question 1 coding review" })).toBeInTheDocument();
  expect(await screen.findByRole("textbox", { name: "Submitted source code" })).toHaveAttribute("aria-readonly", "true");
  expect(screen.queryByLabelText("Score")).not.toBeInTheDocument();
  expect(gradeEssayQuestion).not.toHaveBeenCalled();
});

it("explains when the Backend denies Lecturer access to Coding evidence", async () => {
  api.getLecturerAttemptGrading.mockResolvedValue({ attemptId: "pending", studentName: "Student", attemptStatus: "Submitted", revision: "r1", maxScore: 5, questions: [{ attemptQuestionId: "q1", position: 1, questionType: "Coding", content: "Print the sum.", score: 4, maxScore: 5 }] } as never);
  vi.mocked(getAttemptCodingReview).mockRejectedValue(new ApiFailure({ kind: "server", status: 403 }));
  renderWorkspace();
  expect(await screen.findByRole("alert")).toHaveTextContent("permission");
  expect(screen.queryByRole("textbox", { name: "Submitted source code" })).not.toBeInTheDocument();
});

it("keeps SWR scores and feedback while switching questions without exposing student identity", async () => {
  api.getLecturerGradingAssignments.mockResolvedValue({ items: [{ attemptId: "swr-paper", markingCompletedAt: null }] });
  api.getLecturerAttemptGrading.mockResolvedValue({ studentName: "Private student", studentCode: "PRIVATE01", attemptId: "swr-paper", revision: "r1", maxScore: 10, scenario: { content: "Clinic appointment scenario" }, questions: [
    { attemptQuestionId: "diagram", position: 1, questionType: "Essay", answerFormat: "plantuml", content: "Draw the clinic", answerText: "@startuml\nclass Clinic\n@enduml", maxScore: 5, score: null, feedback: null },
    { attemptQuestionId: "essay", position: 2, questionType: "Essay", content: "Explain the actors", answerText: "Doctor and patient", maxScore: 5, score: null, feedback: null },
  ] } as never);
  renderWorkspace();
  expect(await screen.findByText("Clinic appointment scenario")).toBeVisible();
  expect(screen.queryByText("Private student")).not.toBeInTheDocument();
  expect(screen.queryByText("PRIVATE01")).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Score"), { target: { value: "3" } });
  fireEvent.change(screen.getByLabelText("Feedback"), { target: { value: "Check associations" } });
  fireEvent.click(screen.getByRole("button", { name: "Next question" }));
  expect(screen.getByText("Doctor and patient")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Previous question" }));
  expect(screen.getByLabelText("Score")).toHaveValue(3);
  expect(screen.getByLabelText("Feedback")).toHaveValue("Check associations");
  expect(screen.getByRole("button", { name: "Save all scores" })).toBeEnabled();
});

it("uses a top paper picker that closes after selection and preserves draft scores", async () => {
  api.getLecturerGradingAssignments.mockResolvedValue({ items: [{ attemptId: "a", markingCompletedAt: null }, { attemptId: "b", markingCompletedAt: null }] });
  api.getLecturerAttemptGrading.mockImplementation(async (...args: unknown[]) => ({ attemptId: args[0], revision: "r1", maxScore: 5, questions: [{ attemptQuestionId: "essay", position: 1, questionType: "Essay", content: "Explain the model", answerText: "An answer", maxScore: 5, score: null, feedback: null }] }) as never);
  renderWorkspace();
  await screen.findByLabelText("Score");
  expect(screen.queryByRole("region", { name: "Paper selection" })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Score"), { target: { value: "4" } });
  fireEvent.click(screen.getByRole("button", { name: "Choose paper" }));
  fireEvent.click(screen.getByRole("button", { name: "Paper 2 · B" }));
  expect(screen.queryByRole("region", { name: "Paper selection" })).not.toBeInTheDocument();
  await screen.findByRole("heading", { name: "Paper 2" });
  fireEvent.click(screen.getByRole("button", { name: "Choose paper" }));
  fireEvent.click(screen.getByRole("button", { name: "Paper 1 · A" }));
  expect(await screen.findByLabelText("Score")).toHaveValue(4);
});
