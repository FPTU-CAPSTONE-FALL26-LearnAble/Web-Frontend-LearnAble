import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ExamOperationsRoute } from "./ExamOperationsRoute";
import { examPaperPreviewSchema } from "@/api/exams";

const api = vi.hoisted(() => ({ coding: vi.fn(), question: vi.fn(), preview: vi.fn() }));
vi.mock("@/api/coding", () => ({ getCodingQuestion: api.coding }));
vi.mock("@/api/lecturer", () => ({ getQuestion: api.question }));
vi.mock("@/api/exams", async (original) => ({ ...await original<typeof import("@/api/exams")>(), getExamPaperPreview: api.preview, getExamSubject: async () => ({ requiresSealing: true }), publishExamPaper: vi.fn() }));
vi.mock("@/features/examiner/workflow/examPreparation", () => ({
  useExamPreparationDraft: () => ({ draft: { examPaperId: "paper", examSubjectId: "subject", paperCode: "PRF192-PE", paperName: "PRF192", selectedQuestions: [{ questionId: "q1" }] }, setDraft: vi.fn() }),
  useSchedulePreparationDraft: () => ({ setDraft: vi.fn() }),
}));
vi.mock("@/features/lecturer/questions/components/QuestionSequenceAudio", () => ({ QuestionSequenceAudio: () => null }));
vi.mock("@/shared/ui/patterns/exam/CodeEditor", () => ({ CodeEditor: ({ initialValue, label }: { initialValue: string; label: string }) => <textarea aria-label={label} defaultValue={initialValue} /> }));
const definition = { starterCodes: { "c-gcc-9.2.0": "int main(void) { return 0; }" }, inputDescription: "One word.", outputDescription: "YES or NO.", constraints: "1..100 letters", cpuSeconds: 2, wallSeconds: 5, memoryKb: 128000, testCases: [
  { input: "Level", expectedOutput: "YES", weight: 1, isPublic: true }, { input: "private input", expectedOutput: "private output", weight: 1, isPublic: false },
] };
beforeEach(() => {
  api.coding.mockReset();
  api.preview.mockResolvedValue(examPaperPreviewSchema.parse({ examPaperId: "paper", version: 1, durationMinutes: 90, totalScore: 2, questions: [{ examQuestionId: "eq1", maxScore: 2, snapshot: { questionId: "q1", questionType: "Coding", content: "Check for a palindrome." } }] }));
  api.question.mockResolvedValue({ questionId: "q1", questionType: "Coding", content: "Check for a palindrome.", options: [] });
});
function show() { render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ExamOperationsRoute /></QueryClientProvider></MemoryRouter>); }
it("hydrates missing Coding settings before opening the actual review player", async () => {
  api.coding.mockResolvedValue(definition);
  show();
  expect(await screen.findByText("One word.")).toBeInTheDocument();
  expect(screen.getByText("YES or NO.")).toBeInTheDocument();
  expect(screen.getByText("Level")).toBeInTheDocument();
  const tab = screen.queryByRole("tab", { name: /^Code$/ }); if (tab) fireEvent.click(tab);
  expect(screen.getByRole("textbox", { name: "Code editor, C" })).toHaveValue(definition.starterCodes["c-gcc-9.2.0"]);
  expect(screen.queryByText("private input")).not.toBeInTheDocument();
  expect(api.coding).toHaveBeenCalledWith("q1");
  expect(screen.getByRole("button", { name: /Continue to seal/ })).toBeEnabled();
});
it("blocks an incomplete preview when Coding settings fail, then retries", async () => {
  api.coding.mockRejectedValueOnce(new Error("Unavailable")).mockResolvedValue(definition);
  show();
  const retry = await screen.findByRole("button", { name: "Retry Coding details" });
  expect(screen.queryByRole("region", { name: "Paper preview" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Continue to seal/ })).toBeDisabled();
  fireEvent.click(retry);
  await waitFor(() => expect(screen.getByText("One word.")).toBeInTheDocument());
});
