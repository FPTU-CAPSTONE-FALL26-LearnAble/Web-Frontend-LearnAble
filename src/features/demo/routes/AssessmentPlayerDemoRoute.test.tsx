import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { AssessmentPlayerDemoRoute } from "./AssessmentPlayerDemoRoute";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";

function renderPlayer() {
  return render(<MemoryRouter><AssessmentPlayerDemoRoute /></MemoryRouter>);
}

describe("AssessmentPlayerDemoRoute", () => {
  it("starts at question 1 from the briefing and records a response", async () => {
    const user = userEvent.setup();
    renderPlayer();

    await user.click(screen.getByRole("button", { name: "Start question 1" }));
    expect(screen.getByRole("heading", { name: /single entry point for routing requests/i })).toBeInTheDocument();

    const response = screen.getByRole("radio", { name: "API Gateway" });
    await user.click(response);
    expect(response).toHaveAttribute("aria-checked", "true");
  });

  it("can flag a question and find it under Flagged on review", async () => {
    const user = userEvent.setup();
    renderPlayer();

    await user.click(screen.getByRole("button", { name: "Start question 1" }));
    await user.click(screen.getByRole("button", { name: "Flag" }));
    await user.click(screen.getByRole("button", { name: "Review and submit" }));

    const flaggedGroup = screen.getByRole("region", { name: "Flagged (1)" });
    expect(within(flaggedGroup).getByRole("button", { name: "Question 1, Multiple choice, Not attempted, Flagged" })).toBeInTheDocument();
    expect(within(flaggedGroup).getAllByRole("button")).toHaveLength(1);
  });

  it("shows the supporting image for the multiple-response question", async () => {
    const user = userEvent.setup();
    renderPlayer();

    await user.click(screen.getByRole("button", { name: "Question 2, not answered" }));
    expect(screen.getByRole("img", { name: "An 18th-century economist portrait" })).toBeInTheDocument();
  });

  it("opens the options as an overlay", async () => {
    const user = userEvent.setup();
    renderPlayer();

    await user.click(screen.getByRole("button", { name: "Open options" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Options" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Go to submission page/i })).toBeInTheDocument();
  });

  it("navigates from the question list through questions to review", async () => {
    const user = userEvent.setup();
    renderPlayer();

    const previous = screen.getByRole("button", {
      name: "Previous",
    });
    const next = screen.getByRole("button", { name: "Next" });

    expect(previous).toBeDisabled();
    await user.click(next);
    expect(screen.getByRole("heading", { name: /single entry point for routing requests/i })).toBeInTheDocument();

    await user.click(previous);
    expect(screen.getByRole("button", { name: "Start question 1" })).toBeInTheDocument();

    await user.click(next);
    for (let questionIndex = 1; questionIndex < 37; questionIndex += 1) {
      await user.click(next);
    }
    expect(screen.getByRole("heading", { name: /trade-offs between a monolith and microservices/i })).toBeInTheDocument();

    await user.click(next);
    expect(screen.getByRole("heading", { name: "Review your answers" })).toBeInTheDocument();
    expect(next).toBeDisabled();

    await user.click(previous);
    expect(screen.getByRole("heading", { name: /trade-offs between a monolith and microservices/i })).toBeInTheDocument();
    // Clicks through all 37 questions; slower than the 5 s default in a full run.
  }, 15_000);

  it("applies the selected contrast option to the document root and cleans up on unmount", async () => {
    const user = userEvent.setup();
    const { unmount } = renderPlayer();

    expect(document.documentElement).not.toHaveAttribute("data-contrast");

    await user.click(screen.getByRole("button", { name: "Open options" }));
    await user.click(screen.getByRole("button", { name: "Contrast" }));

    const defaultOption = screen.getByRole("radio", { name: "Light" });
    const darkOption = screen.getByRole("radio", { name: "Dark" });
    const yellowOption = screen.getByRole("radio", { name: "Yellow on black" });
    const whiteOption = screen.getByRole("radio", { name: "Black on white" });
    const root = document.documentElement;

    expect(defaultOption).toBeChecked();

    await user.click(darkOption);
    expect(darkOption).toBeChecked();
    expect(root).toHaveAttribute("data-contrast", "dark");
    expect(root).toHaveClass("dark");

    await user.click(yellowOption);
    expect(yellowOption).toBeChecked();
    expect(root).toHaveAttribute("data-contrast", "yellow");
    expect(root).toHaveClass("dark");

    await user.click(whiteOption);
    expect(root).toHaveAttribute("data-contrast", "white");
    expect(root).not.toHaveClass("dark");

    await user.click(defaultOption);
    expect(defaultOption).toBeChecked();
    expect(root).not.toHaveAttribute("data-contrast");

    await user.click(darkOption);
    expect(root).toHaveAttribute("data-contrast", "dark");

    unmount();
    expect(root).not.toHaveAttribute("data-contrast");
    expect(root).not.toHaveClass("dark");
  });

  it("has one level-one heading, the exam name, and a briefing instead of a table", () => {
    renderPlayer();
    const h1s = screen.getAllByRole("heading", { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0]).toHaveTextContent("PRO192 - Final Exam");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    expect(screen.getByText(/^This exam has 37 questions: /)).toBeInTheDocument();
  });

  it("passes axe accessibility checks", async () => {
    const { container } = renderPlayer();
    await expectNoAxeViolations(container);
  });
});
