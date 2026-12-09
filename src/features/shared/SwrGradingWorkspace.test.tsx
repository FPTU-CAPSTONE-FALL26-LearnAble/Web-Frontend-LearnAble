import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { SwrGradingWorkspace, isDiagramQuestion } from "./SwrGradingWorkspace";

it("shows one question at a time and preserves the collapsed scenario across navigation", () => {
  render(<SwrGradingWorkspace questions={[
    { attemptQuestionId: "a", position: 1, content: "Draw the model", score: null },
    { attemptQuestionId: "b", position: 2, content: "Explain the model", score: 1 },
  ]} scenario={{ content: "Clinic scheduling", instructions: "Use the shared case" }} renderQuestion={question => <p>Answer {question.position}</p>} />);
  expect(screen.getByText("Clinic scheduling")).toBeVisible();
  expect(screen.queryByText("Answer 2")).not.toBeInTheDocument();
  fireEvent.click(screen.getByText("Shared scenario"));
  fireEvent.click(screen.getByRole("button", { name: "Next question" }));
  expect(screen.getByText("Answer 2")).toBeVisible();
  expect(screen.getByText("Shared scenario").closest("details")).not.toHaveAttribute("open");
  expect(screen.getByRole("button", { name: "Next question" })).toBeDisabled();
});

it("falls back to the first remaining question when the selected question is filtered out", () => {
  const questions = [{ attemptQuestionId: "a", position: 1, content: "First", score: null }, { attemptQuestionId: "b", position: 2, content: "Second", score: 1 }];
  const view = render(<SwrGradingWorkspace questions={questions} renderQuestion={q => <p>Answer {q.position}</p>} />);
  fireEvent.click(screen.getByRole("button", { name: "Next question" }));
  view.rerender(<SwrGradingWorkspace questions={[questions[0]]} renderQuestion={q => <p>Answer {q.position}</p>} />);
  expect(screen.getByText("Answer 1")).toBeVisible();
});

it("recognizes the answer format and legacy PlantUML source", () => {
  expect(isDiagramQuestion({ answerFormat: "plantuml" })).toBe(true);
  expect(isDiagramQuestion({ answerText: "  @startuml\nA -> B\n@enduml" })).toBe(true);
  expect(isDiagramQuestion({ answerText: "An ordinary essay" })).toBe(false);
});
