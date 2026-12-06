import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { ImportQuestionsRoute } from "./ImportQuestionsRoute";
import { ApiFailure } from "@/api/client";

const api = vi.hoisted(() => ({ validateQuestionImport: vi.fn(), importQuestions: vi.fn(), queueMissingSubjectAudioGeneration: vi.fn(async () => ({})), setQuestionStatus: vi.fn(), downloadQuestionImportTemplate: vi.fn(), getExamPaperBank: vi.fn(async () => [] as unknown[]), getExamPaper: vi.fn(), setExamPaperQuestions: vi.fn() }));
vi.mock("@/api/lecturer", () => api);
vi.mock("@/api/exams", () => ({ getExamPaperBank: api.getExamPaperBank, getExamPaper: api.getExamPaper, setExamPaperQuestions: api.setExamPaperQuestions }));
vi.mock("@/features/lecturer/shared/api/useLecturerData", () => ({ useAcademicOptions: () => ({ subjects: { data: { items: [{ subjectId: "csd", subjectCode: "CSD201", subjectNameEn: "Data Structures and Algorithms" }, { subjectId: "aal", subjectCode: "AAL301", subjectNameEn: "Algorithms" }] }, isPending: false, isError: false } }) }));
vi.mock("../components/AudioGenerationStatus", () => ({ AudioGenerationPanel: () => <div>Imported audio progress</div>, audioGenerationKey: ["audio"] }));
function show(query = "") {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[`/lecturer/questions/import?purpose=exam${query}`]}><ImportQuestionsRoute /></MemoryRouter></QueryClientProvider>);
}
const validation = { subjectId: "csd", fileSha256: "hash", warningFingerprint: "warnings", canImport: true, validRows: 10, totalRows: 10, invalidRows: 0, requiresWarningAcknowledgement: false, errors: [], warnings: [], rows: [] };
beforeEach(() => { vi.clearAllMocks(); api.getExamPaperBank.mockResolvedValue([]); api.validateQuestionImport.mockResolvedValue(validation); api.setQuestionStatus.mockResolvedValue(undefined); api.getExamPaper.mockResolvedValue({ questions: [{ questionId: "existing", maxScore: 2 }], eTag: "etag-2" }); api.setExamPaperQuestions.mockResolvedValue({}); });
beforeAll(() => { HTMLElement.prototype.scrollIntoView = () => {}; HTMLElement.prototype.hasPointerCapture = () => false; });

it("explains the missing subject after choosing a workbook and enables validation after selection", async () => {
  const user = userEvent.setup();
  show();
  const file = new File(["test workbook"], "LearnAble-CSD201-Essay.xlsx");
  await user.upload(document.getElementById("question-import-file") as HTMLInputElement, file);
  expect(screen.getByRole("button", { name: "Validate workbook" })).toBeDisabled();
  expect(screen.getByText("File selected. Choose its subject above to enable validation.")).toBeInTheDocument();
  expect(screen.queryByText("Ready to validate")).not.toBeInTheDocument();
  await user.click(screen.getByRole("combobox", { name: "Subject (required)" }));
  await user.click(screen.getByRole("option", { name: /CSD201/ }));
  expect(screen.getByRole("button", { name: "Validate workbook" })).toBeEnabled();
  await user.click(screen.getByRole("button", { name: "Validate workbook" }));
  await waitFor(() => expect(api.validateQuestionImport).toHaveBeenCalledWith("csd", file, undefined));
  expect(await screen.findByRole("button", { name: "Import draft questions" })).toBeEnabled();
  expect(screen.queryByText("Imported audio progress")).not.toBeInTheDocument();
});

it("keeps an explicit subject from the question bank and invalidates validation when it changes", async () => {
  const user = userEvent.setup();
  show("&subjectId=csd");
  await user.upload(document.getElementById("question-import-file") as HTMLInputElement, new File(["xlsx"], "questions.xlsx"));
  await user.click(screen.getByRole("button", { name: "Validate workbook" }));
  await screen.findByRole("button", { name: "Import draft questions" });
  await user.click(screen.getByRole("combobox", { name: "Subject (required)" }));
  await user.click(screen.getByRole("option", { name: /AAL301/ }));
  expect(screen.queryByRole("button", { name: "Import draft questions" })).not.toBeInTheDocument();
  expect(api.importQuestions).not.toHaveBeenCalled();
});

it("requires warning acknowledgement before importing", async () => {
  const user = userEvent.setup();
  api.validateQuestionImport.mockResolvedValue({ ...validation, requiresWarningAcknowledgement: true });
  show("&subjectId=csd");
  await user.upload(document.getElementById("question-import-file") as HTMLInputElement, new File(["xlsx"], "questions.xlsx"));
  await user.click(screen.getByRole("button", { name: "Validate workbook" }));
  expect(await screen.findByRole("button", { name: "Import draft questions" })).toBeDisabled();
  await user.click(screen.getByRole("checkbox", { name: /I reviewed the warnings/ }));
  expect(screen.getByRole("button", { name: "Import draft questions" })).toBeEnabled();
});

it("reports an empty workbook before calling the server", async () => {
  const user = userEvent.setup();
  show("&subjectId=csd");
  await user.upload(document.getElementById("question-import-file") as HTMLInputElement, new File([], "empty.xlsx"));
  await user.click(screen.getByRole("button", { name: "Validate workbook" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("selected file is empty");
  expect(api.validateQuestionImport).not.toHaveBeenCalled();
});

it("shows the backend explanation instead of a generic workbook error", async () => {
  const user = userEvent.setup();
  const explanation = "The template version or subject metadata is invalid.";
  api.validateQuestionImport.mockRejectedValue(new ApiFailure({ kind: "server", status: 400 }, explanation));
  show("&subjectId=csd");
  await user.upload(document.getElementById("question-import-file") as HTMLInputElement, new File(["xlsx"], "questions.xlsx"));
  await user.click(screen.getByRole("button", { name: "Validate workbook" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(explanation);
});

it("explains that questions must be entered in Questions, not Examples", async () => {
  const user = userEvent.setup();
  api.validateQuestionImport.mockResolvedValue({ ...validation, canImport: false, totalRows: 0, validRows: 0, errors: [{ rowNumber: null, column: "Questions", code: "NO_QUESTIONS", message: "Enter at least one question in Questions. Examples is not imported." }] });
  show("&subjectId=csd");
  await user.upload(document.getElementById("question-import-file") as HTMLInputElement, new File(["xlsx"], "questions.xlsx"));
  await user.click(screen.getByRole("button", { name: "Validate workbook" }));
  expect(await screen.findByText("Enter at least one question in Questions. Examples is not imported.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Import draft questions" })).toBeDisabled();
});

it("reviews Coding tests and identifies the sheet containing a validation error", async () => {
  const user = userEvent.setup();
  api.validateQuestionImport.mockResolvedValue({
    ...validation,
    templateVersion: 5,
    canImport: false,
    rows: [{ rowNumber: 2, questionType: "Coding", coding: { languages: ["c-gcc-9.2"], publicTestCount: 2, hiddenTestCount: 3 } }],
    errors: [{ sheet: "CodingTestCases", rowNumber: 4, column: "Weight", code: "INVALID_TEST_WEIGHT", message: "Weight must be between 1 and 10000." }],
  });
  show("&subjectId=csd");
  await user.upload(document.getElementById("question-import-file") as HTMLInputElement, new File(["xlsx"], "coding.xlsx"));
  await user.click(screen.getByRole("button", { name: "Validate workbook" }));
  expect(await screen.findByText("c-gcc-9.2 · 2 public · 3 hidden tests")).toBeInTheDocument();
  expect(screen.getByText("CodingTestCases · row 4 · Weight")).toBeInTheDocument();
  expect(screen.getByText("Needs changes")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Import draft questions" })).toBeDisabled();
});

it("validates and imports the shared scenario against the selected draft paper revision", async () => {
  const user = userEvent.setup();
  api.getExamPaperBank.mockResolvedValue([{ examPaperId: "paper-1", paperCode: "SWR-paper", status: "Draft", examSubject: { subjectId: "csd" } }]);
  api.validateQuestionImport.mockResolvedValue({ ...validation, scenario: "Campus library", instructions: "Draw a use case diagram.", paperRevision: 4 });
  api.importQuestions.mockResolvedValue({ importedQuestions: 1, importedOptions: 0, items: [{ questionId: "new-1" }] });
  show("&subjectId=csd");
  await user.click(await screen.findByRole("combobox", { name: "Add to a draft paper (optional)" }));
  await user.click(screen.getByRole("option", { name: "SWR-paper" }));
  const file = new File(["xlsx"], "swr.xlsx");
  await user.upload(document.getElementById("question-import-file") as HTMLInputElement, file);
  await user.click(screen.getByRole("button", { name: "Validate workbook" }));
  expect(await screen.findByText(/Campus library/)).toBeInTheDocument();
  expect(api.validateQuestionImport).toHaveBeenCalledWith("csd", file, "paper-1");
  await user.click(screen.getByRole("button", { name: "Import draft questions" }));
  await waitFor(() => expect(api.importQuestions).toHaveBeenCalledWith("csd", file, expect.objectContaining({ paperRevision: 4 }), false, "paper-1"));
  await waitFor(() => expect(api.setExamPaperQuestions).toHaveBeenCalledWith("paper-1", [{ questionId: "existing", maxScore: 2 }, { questionId: "new-1" }], "etag-2"));
  expect(await screen.findByText("1 imported question added to the draft paper.")).toBeInTheDocument();
});

it("keeps imported questions available for retry when audio is not ready", async () => {
  const user = userEvent.setup();
  api.getExamPaperBank.mockResolvedValue([{ examPaperId: "paper-1", paperCode: "SWR-paper", status: "Draft", examSubject: { subjectId: "csd" } }]);
  api.validateQuestionImport.mockResolvedValue({ ...validation, paperRevision: 4 });
  api.importQuestions.mockResolvedValue({ importedQuestions: 1, importedOptions: 0, items: [{ questionId: "new-1" }] });
  api.setQuestionStatus.mockRejectedValueOnce(new Error("Audio is still being generated.")).mockResolvedValue(undefined);
  show("&subjectId=csd");
  await user.click(await screen.findByRole("combobox", { name: "Add to a draft paper (optional)" }));
  await user.click(screen.getByRole("option", { name: "SWR-paper" }));
  await user.upload(document.getElementById("question-import-file") as HTMLInputElement, new File(["xlsx"], "swr.xlsx"));
  await user.click(screen.getByRole("button", { name: "Validate workbook" }));
  await user.click(await screen.findByRole("button", { name: "Import draft questions" }));
  expect(await screen.findByText(/could not yet be added to the paper/)).toBeInTheDocument();
  expect(api.setExamPaperQuestions).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Try adding to paper" }));
  await waitFor(() => expect(api.setExamPaperQuestions).toHaveBeenCalledTimes(1));
});

it("blocks a Practice workbook from being imported into the official bank", async () => {
  api.validateQuestionImport.mockResolvedValueOnce({ ...validation, purpose: "Practice" });
  show("&subjectId=csd");
  const user = userEvent.setup();
  await user.upload(document.getElementById("question-import-file") as HTMLInputElement, new File(["xlsx"], "practice.xlsx"));
  await user.click(screen.getByRole("button", { name: "Validate workbook" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Workbook purpose must be Official");
  expect(screen.queryByRole("button", { name: "Import draft questions" })).not.toBeInTheDocument();
  expect(api.importQuestions).not.toHaveBeenCalled();
});
