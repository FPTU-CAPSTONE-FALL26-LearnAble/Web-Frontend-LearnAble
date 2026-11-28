import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { QuestionTemplateButton } from "./QuestionTemplateButton";
const api = vi.hoisted(() => ({ downloadQuestionImportTemplate: vi.fn(), saveImportTemplate: vi.fn() }));
vi.mock("@/api/lecturer", () => ({ downloadQuestionImportTemplate: api.downloadQuestionImportTemplate }));
vi.mock("@/lib/excelImport", () => ({ saveImportTemplate: api.saveImportTemplate }));
const subjects = [{ subjectId: "csd", subjectCode: "CSD201" }];
beforeEach(() => { vi.clearAllMocks(); api.downloadQuestionImportTemplate.mockResolvedValue({ blob: new Blob(["xlsx"]), fileName: "template.xlsx" }); });
beforeAll(() => { HTMLElement.prototype.scrollIntoView = () => {}; HTMLElement.prototype.hasPointerCapture = () => false; });
function show(subjectId = "", onSubjectChange = vi.fn()) {
  render(<QueryClientProvider client={new QueryClient()}><QuestionTemplateButton subjects={subjects} subjectId={subjectId} onSubjectChange={onSubjectChange} /></QueryClientProvider>);
}
it("downloads the selected subject template directly", async () => {
  show("csd");
  await userEvent.click(screen.getByRole("button", { name: "Download Excel template" }));
  await waitFor(() => expect(api.downloadQuestionImportTemplate).toHaveBeenCalledWith("csd"));
  expect(api.saveImportTemplate).toHaveBeenCalled();
});
it("asks for a subject when no filter is selected and returns that choice", async () => {
  const user = userEvent.setup(), onSubjectChange = vi.fn();
  show("", onSubjectChange);
  await user.click(screen.getByRole("button", { name: "Download Excel template" }));
  expect(screen.getByRole("button", { name: "Download template" })).toBeDisabled();
  await user.click(screen.getByRole("combobox", { name: "Template subject" }));
  await user.click(screen.getByRole("option", { name: /CSD201/ }));
  await user.click(screen.getByRole("button", { name: "Download template" }));
  await waitFor(() => expect(onSubjectChange).toHaveBeenCalledWith("csd"));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
