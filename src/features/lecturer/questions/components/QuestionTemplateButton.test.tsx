import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { QuestionTemplateButton } from "./QuestionTemplateButton";
const api = vi.hoisted(() => ({ downloadQuestionImportTemplate: vi.fn(), saveImportTemplate: vi.fn(), prepareQuestionImportTemplate: vi.fn() }));
vi.mock("@/api/lecturer", () => ({ downloadQuestionImportTemplate: api.downloadQuestionImportTemplate }));
vi.mock("@/lib/excelImport", () => ({ saveImportTemplate: api.saveImportTemplate }));
vi.mock("../model/questionImportTemplate", () => ({ prepareQuestionImportTemplate: api.prepareQuestionImportTemplate }));
const subjects = [{ subjectId: "csd", subjectCode: "CSD201" }];
beforeEach(() => { vi.clearAllMocks(); api.downloadQuestionImportTemplate.mockResolvedValue({ blob: new Blob(["xlsx"]), fileName: "template.xlsx" }); api.prepareQuestionImportTemplate.mockResolvedValue(new Blob(["filtered"])); });
beforeAll(() => { HTMLElement.prototype.scrollIntoView = () => {}; HTMLElement.prototype.hasPointerCapture = () => false; });
function show(subjectId = "", onSubjectChange = vi.fn()) {
  render(<QueryClientProvider client={new QueryClient()}><QuestionTemplateButton subjects={subjects} subjectId={subjectId} onSubjectChange={onSubjectChange} /></QueryClientProvider>);
}
it("offers three templates and downloads the general version for the selected subject", async () => {
  show("csd");
  const user = userEvent.setup();
  await user.click(screen.getByRole("combobox", { name: "Download Excel template" }));
  expect(screen.getByRole("option", { name: /PlantUML/ })).not.toHaveAttribute("data-disabled");
  await user.click(screen.getByRole("option", { name: "Single, Multiple & Essay" }));
  await waitFor(() => expect(api.downloadQuestionImportTemplate).toHaveBeenCalledWith("csd", undefined, undefined));
  expect(api.prepareQuestionImportTemplate).toHaveBeenCalledWith(expect.any(Blob), "general");
  expect(api.saveImportTemplate).toHaveBeenCalledWith(expect.objectContaining({ fileName: "LearnAble-CSD201-general-template-v6.xlsx" }), expect.any(String));
});

it("downloads the PlantUML template with selected draft paper context", async () => {
  render(<QueryClientProvider client={new QueryClient()}><QuestionTemplateButton subjects={subjects} subjectId="csd" examPaperId="paper-1" /></QueryClientProvider>);
  const user = userEvent.setup();
  await user.click(screen.getByRole("combobox", { name: "Download Excel template" }));
  await user.click(screen.getByRole("option", { name: "PlantUML (SWR)" }));
  await waitFor(() => expect(api.downloadQuestionImportTemplate).toHaveBeenCalledWith("csd", "paper-1", undefined));
  expect(api.prepareQuestionImportTemplate).toHaveBeenCalledWith(expect.any(Blob), "plantuml");
});
it("asks for a subject after choosing Coding and returns that choice", async () => {
  const user = userEvent.setup(), onSubjectChange = vi.fn();
  show("", onSubjectChange);
  await user.click(screen.getByRole("combobox", { name: "Download Excel template" }));
  await user.click(screen.getByRole("option", { name: "Coding" }));
  expect(screen.getByRole("button", { name: "Download template" })).toBeDisabled();
  await user.click(screen.getByRole("combobox", { name: "Template subject" }));
  await user.click(screen.getByRole("option", { name: /CSD201/ }));
  await user.click(screen.getByRole("button", { name: "Download template" }));
  await waitFor(() => expect(onSubjectChange).toHaveBeenCalledWith("csd"));
  expect(api.prepareQuestionImportTemplate).toHaveBeenCalledWith(expect.any(Blob), "coding");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("downloads a Practice template with the selected paper context", async () => {
  render(<QueryClientProvider client={new QueryClient()}><QuestionTemplateButton subjects={subjects} subjectId="csd" examPaperId="practice-paper" purpose="Practice" /></QueryClientProvider>);
  const user = userEvent.setup();
  await user.click(screen.getByRole("combobox", { name: "Download Excel template" }));
  await user.click(screen.getByRole("option", { name: "Coding" }));
  await waitFor(() => expect(api.downloadQuestionImportTemplate).toHaveBeenCalledWith("csd", "practice-paper", "Practice"));
});
