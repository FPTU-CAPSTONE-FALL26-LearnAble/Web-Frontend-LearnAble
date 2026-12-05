import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { ImportQuestionsRoute } from "./ImportQuestionsRoute";
import { ApiFailure } from "@/api/client";

const api = vi.hoisted(() => ({ validateQuestionImport: vi.fn(), importQuestions: vi.fn(), queueMissingSubjectAudioGeneration: vi.fn(async () => ({})), downloadQuestionImportTemplate: vi.fn() }));
vi.mock("@/api/lecturer", () => api);
vi.mock("@/features/lecturer/shared/api/useLecturerData", () => ({ useAcademicOptions: () => ({ subjects: { data: { items: [{ subjectId: "csd", subjectCode: "CSD201", subjectNameEn: "Data Structures and Algorithms" }, { subjectId: "aal", subjectCode: "AAL301", subjectNameEn: "Algorithms" }] }, isPending: false, isError: false } }) }));
vi.mock("../components/AudioGenerationStatus", () => ({ AudioGenerationPanel: () => <div>Imported audio progress</div>, audioGenerationKey: ["audio"] }));
function show(query = "") {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[`/lecturer/questions/import?purpose=exam${query}`]}><ImportQuestionsRoute /></MemoryRouter></QueryClientProvider>);
}
const validation = { subjectId: "csd", fileSha256: "hash", warningFingerprint: "warnings", canImport: true, validRows: 10, totalRows: 10, invalidRows: 0, requiresWarningAcknowledgement: false, errors: [], warnings: [], rows: [] };
beforeEach(() => { vi.clearAllMocks(); api.validateQuestionImport.mockResolvedValue(validation); });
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
  await waitFor(() => expect(api.validateQuestionImport).toHaveBeenCalledWith("csd", file));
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
