import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { createDraft } from "@/features/lecturer/questions/model";
import { QuestionPreview } from "./QuestionPreview";

it("lets a lecturer preview the Desktop contrast and text-size modes without changing the app", async () => {
  const user = userEvent.setup();
  const draft = createDraft("single", {
    examTypeId: "",
    course: "CSD201",
    topic: "Arrays",
    difficulty: "Easy",
    points: "1",
    content: "Find the first element.",
  });
  if (draft.type !== "single")
    throw new Error("Expected a single-choice draft");
  render(
    <QuestionPreview
      draft={{
        ...draft,
        options: [
          { text: "A", description: "", correct: true },
          { text: "B", description: "", correct: false },
        ],
      }}
    />,
  );
  const preview = screen.getByRole("region", { name: "Student exam preview" });
  expect(preview).toHaveAttribute("data-contrast", "default");
  await user.click(within(preview).getByRole("button", { name: "Options" }));
  const options = screen.getByRole("dialog", { name: "Display options" });
  expect(within(preview).getByText("Find the first element.")).toBeInTheDocument();
  await user.click(
    within(options).getByRole("button", { name: "Yellow on black" }),
  );
  await user.click(within(options).getByRole("button", { name: "150%" }));
  expect(preview).toHaveAttribute("data-contrast", "yellow");
  expect(preview).toHaveStyle({ "--text-scale": "1.5" });
  expect(document.documentElement).not.toHaveAttribute("data-contrast");
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog", { name: "Display options" })).not.toBeInTheDocument();
  expect(within(preview).getByRole("button", { name: "Options" })).toHaveFocus();
  await user.click(screen.getByRole("button", { name: "Expand preview" }));
  expect(
    screen.getByRole("button", { name: "Exit full screen preview" }),
  ).toBeInTheDocument();
});
