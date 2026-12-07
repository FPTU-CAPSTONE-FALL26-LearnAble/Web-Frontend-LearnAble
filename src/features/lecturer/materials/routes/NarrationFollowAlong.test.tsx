import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NarrationFollowAlong } from "./NarrationFollowAlong";

describe("narration follow along", () => {
  it("keeps the native editor separate from the estimated reading guide", () => {
    const onChange = vi.fn();
    const value = "First. A longer second sentence.";
    const onPause = vi.fn();
    const { container } = render(<NarrationFollowAlong value={value} audioText={value} currentTime={8} duration={10} pageLabel="Page 2" onChange={onChange} onPause={onPause} />);

    expect(container.querySelector("mark")).toHaveTextContent("A longer second sentence.");
    const editor = screen.getByRole("textbox", { name: /editable narration text for page 2/i });
    expect(editor).toHaveValue(value);
    expect(container.querySelector("pre")).toBeNull();
    expect(editor).toHaveAttribute("data-size", "exam");
    fireEvent.pointerDown(editor);
    expect(onPause).toHaveBeenCalled();
    fireEvent.change(editor, { target: { value: "First. Corrected second sentence." } });
    expect(onChange).toHaveBeenCalledWith("First. Corrected second sentence.");
  });

  it("does not highlight stale audio text after an edit", () => {
    const { container } = render(<NarrationFollowAlong value="Corrected text." audioText="Original text." currentTime={5} duration={10} pageLabel="Page 1" onChange={vi.fn()} onPause={vi.fn()} />);
    expect(container.querySelector("mark")).toBeNull();
    expect(screen.getByText(/created from earlier text/i)).toBeInTheDocument();
  });

  it("keeps the audio highlight when only reading breaks were added", () => {
    const { container } = render(<NarrationFollowAlong value={"First sentence.\nSecond sentence."} audioText="First sentence.Second sentence." currentTime={8} duration={10} pageLabel="Page 1" onChange={vi.fn()} onPause={vi.fn()} />);
    expect(container.querySelector("mark")).toHaveTextContent("Second sentence.");
  });
});
