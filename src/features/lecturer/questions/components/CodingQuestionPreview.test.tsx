import { fireEvent, render, screen } from "@testing-library/react";
import { QuestionPreview } from "./QuestionPreview";
import { createDraft, type QuestionDraft } from "../model";

vi.mock("@/shared/ui/patterns/exam/CodeEditor", () => ({ CodeEditor: ({ initialValue, label, onChange }: { initialValue: string; label: string; onChange: (value: string) => void }) => <textarea aria-label={label} defaultValue={initialValue} onChange={(event) => onChange(event.target.value)} /> }));
const coding = (): Extract<QuestionDraft, { type: "code" }> => ({ ...createDraft("code"), type: "code", language: "c-gcc-9.2.0", starterCode: "int main(void) { return 0; }", constraints: "0 <= n <= 100", inputDescription: "Read one integer.", outputDescription: "Print its digit sum.", content: "Calculate the digit sum.", points: "2", testCases: [{ id: "public", input: "5082", expectedOutput: "15", weight: 1, isPublic: true }, { id: "hidden", input: "secret-input", expectedOutput: "secret-output", weight: 1, isPublic: false }] });
function openCode() {
  const tab = screen.queryByRole("tab", { name: "Code" });
  if (tab) fireEvent.click(tab);
}
it("uses the full student player for authoring previews without exposing private cases", () => {
  render(<QuestionPreview draft={coding()} />);
  expect(screen.getByText("Read one integer.")).toBeInTheDocument();
  expect(screen.getByText("Print its digit sum.")).toBeInTheDocument();
  expect(screen.getByText("5082")).toBeInTheDocument();
  expect(screen.queryByText("secret-input")).not.toBeInTheDocument();
  openCode();
  expect(screen.getByRole("textbox", { name: "Code editor, C" })).toHaveValue(coding().starterCode);
  expect(screen.getByRole("button", { name: /^Run/ })).toHaveAttribute("aria-disabled", "true");
  expect(screen.getByRole("button", { name: /Expand editor/ })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Expand preview" })).toBeInTheDocument();
  expect(screen.queryByText("0:00")).not.toBeInTheDocument();
});
it("refreshes the editor when the author changes starter code", () => {
  const { rerender } = render(<QuestionPreview draft={coding()} />);
  openCode();
  rerender(<QuestionPreview draft={{ ...coding(), starterCode: "int main(void) { return 3; }" }} />);
  openCode();
  expect(screen.getByRole("textbox", { name: "Code editor, C" })).toHaveValue("int main(void) { return 3; }");
});
it("reports runtimes the Desktop cannot open rather than showing Python as C", () => {
  render(<QuestionPreview draft={{ ...coding(), language: "python3", starterCode: "print(1)" }} />);
  expect(screen.getByRole("alert")).toHaveTextContent("Coding preview requires a C runtime");
  expect(screen.queryByRole("textbox", { name: "Code editor, C" })).not.toBeInTheDocument();
});
