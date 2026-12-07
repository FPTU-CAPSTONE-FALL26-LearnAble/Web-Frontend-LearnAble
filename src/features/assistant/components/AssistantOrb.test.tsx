import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AssistantOrb } from "@/features/assistant/components/AssistantOrb";

describe("AssistantOrb", () => {
  it("is decorative: hidden from assistive technology, with its state in a data attribute", () => {
    render(<AssistantOrb agentState="thinking" />);
    const orb = screen.getByTestId("assistant-orb");
    expect(orb).toHaveAttribute("aria-hidden", "true");
    expect(orb).toHaveAttribute("data-state", "thinking");
  });

  it("shows a still orb, and no canvas, where WebGL is not available", () => {
    render(<AssistantOrb agentState={null} className="size-16" />);
    const orb = screen.getByTestId("assistant-orb");
    expect(orb).toHaveAttribute("data-state", "idle");
    expect(orb).toHaveClass("size-16");
    expect(orb.querySelector("canvas")).toBeNull();
  });
});
