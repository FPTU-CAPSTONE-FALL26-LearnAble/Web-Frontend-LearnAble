import { render, screen } from "@testing-library/react";
import { Mail } from "lucide-react";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";
import { PassTag, StatusTag } from "./StatusTag";

describe("StatusTag", () => {
  it("says the status in words, with a theme colour for its tone and a decorative icon", async () => {
    render(
      <>
        <StatusTag tone="attention" icon={Mail}>
          Unread
        </StatusTag>
        <StatusTag tone="neutral">Read</StatusTag>
      </>,
    );
    const unread = screen.getByText("Unread");
    expect(unread).toHaveAttribute("data-tone", "attention");
    expect(unread).toHaveClass("bg-warning", "text-warning-foreground", "border-current");
    expect(unread.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("Read")).toHaveClass("text-foreground");
    await expectNoAxeViolations(document.body);
  });

  it("shows passed and not passed with a tick or a cross, as well as a colour", () => {
    render(
      <>
        <PassTag passed>Passed</PassTag>
        <PassTag passed={false}>Not passed</PassTag>
      </>,
    );
    expect(screen.getByText("Passed")).toHaveAttribute("data-tone", "positive");
    expect(screen.getByText("Not passed")).toHaveAttribute("data-tone", "negative");
    expect(screen.getByText("Not passed")).toHaveClass("bg-danger", "text-danger-foreground");
  });
});
