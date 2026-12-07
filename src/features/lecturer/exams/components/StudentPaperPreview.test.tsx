import { fireEvent, render, screen } from "@testing-library/react";
import { StudentPaperPreview } from "./StudentPaperPreview";
import type { StudentPreviewQuestion } from "./studentPaperPreviewModel";

vi.mock("@/shared/ui/patterns/exam/CodeEditor", () => ({ CodeEditor: ({ initialValue, label, onChange }: { initialValue: string; label: string; onChange: (value: string) => void }) => <textarea aria-label={label} defaultValue={initialValue} onChange={(event) => onChange(event.target.value)} /> }));
vi.mock("@/lib/plantUml", () => ({ plantUmlRenderer: vi.fn() }));
const base: StudentPreviewQuestion = { questionId: "q1", content: "Print the first index.", questionType: "Coding", maxScore: 5, options: [], coding: { starterCode: "int main(void) {}", testCases: [{ input: "2", expectedOutput: "0", isPublic: true }, { input: "secret", expectedOutput: "hidden", isPublic: false }] } };
function show(question: StudentPreviewQuestion) {
  render(<StudentPaperPreview title="CSD201" code="CSD-FE" durationMinutes={90} totalScore={5} questions={[question]} />);
}
it("uses the student's Coding workspace with an editor and no choice-answer controls", () => {
  show(base);
  expect(screen.queryByRole("main")).not.toBeInTheDocument();
  const tab = screen.queryByRole("tab", { name: /Code/ });
  if (tab) fireEvent.click(tab);
  expect(screen.getByRole("textbox", { name: "Code editor, C" })).toHaveValue("int main(void) {}");
  expect(screen.queryByRole("radio")).not.toBeInTheDocument();
  expect(screen.queryByText("secret")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /^Run/ })).toHaveAttribute("aria-disabled", "true");
});
it("opens PlantUML in its dedicated editor and diagram workspace", () => {
  show({ ...base, questionType: "Essay", answerFormat: "PlantUml", coding: undefined, content: "Draw a package diagram." });
  const tab = screen.queryByRole("tab", { name: /Code/ });
  if (tab) fireEvent.click(tab);
  expect(screen.getByRole("textbox", { name: "PlantUML code editor" })).toBeInTheDocument();
  expect(screen.queryByRole("textbox", { name: "Write your essay" })).not.toBeInTheDocument();
});
it("renders multiple responses as checkboxes and leaves reference answers separate", () => {
  show({ ...base, questionType: "Multiple", options: [{ optionId: "a", content: "Stack", isCorrect: true }, { optionId: "b", content: "Queue", isCorrect: true }] });
  fireEvent.click(screen.getByRole("checkbox", { name: /Stack/ }));
  fireEvent.click(screen.getByRole("checkbox", { name: /Queue/ }));
  expect(screen.getByRole("checkbox", { name: /Stack/ })).toBeChecked();
  expect(screen.getByRole("checkbox", { name: /Queue/ })).toBeChecked();
  expect(screen.getAllByText("Correct answer:")[0]).not.toBeVisible();
});
