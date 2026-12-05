import { fireEvent, render, screen } from "@testing-library/react";
import { CodingGradingWorkspace } from "./CodingGradingWorkspace";

it("keeps problem and code in a named workspace and switches the compact panel", () => {
  render(<CodingGradingWorkspace problem={<p>Problem statement</p>} answer={<p>Student code and grade</p>} />);
  expect(screen.getByRole("region", { name: "Coding problem" })).toHaveTextContent("Problem statement");
  expect(screen.getByRole("region", { name: "Code and grading results" })).toHaveTextContent("Student code and grade");
  const problem = screen.getByRole("button", { name: "Problem" });
  const answer = screen.getByRole("button", { name: "Code & results" });
  expect(problem).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(answer);
  expect(answer).toHaveAttribute("aria-pressed", "true");
  expect(problem).toHaveAttribute("aria-pressed", "false");
});

it("resizes the columns with arrow keys and respects the minimum and maximum", () => {
  render(<CodingGradingWorkspace problem={<p>Problem</p>} answer={<p>Code</p>} />);
  const separator = screen.getByRole("separator", { name: "Resize problem and code" });
  expect(separator).toHaveAttribute("aria-valuenow", "45");
  fireEvent.keyDown(separator, { key: "ArrowRight" });
  expect(separator).toHaveAttribute("aria-valuenow", "50");
  fireEvent.keyDown(separator, { key: "End" });
  fireEvent.keyDown(separator, { key: "ArrowRight" });
  expect(separator).toHaveAttribute("aria-valuenow", "70");
  fireEvent.keyDown(separator, { key: "Home" });
  fireEvent.keyDown(separator, { key: "ArrowLeft" });
  expect(separator).toHaveAttribute("aria-valuenow", "30");
});
