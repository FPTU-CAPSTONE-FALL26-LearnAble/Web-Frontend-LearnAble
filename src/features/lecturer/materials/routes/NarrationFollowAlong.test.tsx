import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NarrationFollowAlong } from "./NarrationFollowAlong";

describe("narration follow along", () => {
  it("keeps one native editor when correcting narration", () => {
    const onChange = vi.fn();
    const value = "First. A longer second sentence.";
    const onPause = vi.fn();
    const { container } = render(<NarrationFollowAlong value={value} audioText={value} currentTime={8} duration={10} pageLabel="Page 2" onChange={onChange} onPause={onPause} />);

    expect(container.querySelector("mark")).toBeNull();
    expect(screen.queryByLabelText("Playback reading guide")).not.toBeInTheDocument();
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
    const { container } = render(<NarrationFollowAlong value={"First sentence.\nSecond sentence."} audioText="First sentence.Second sentence." currentTime={8} duration={10} pageLabel="Page 1" version={1} onChange={vi.fn()} onPause={vi.fn()} />);
    expect(container.querySelector("mark")).toHaveTextContent("Second sentence.");
  });
  it("shows historical slide narration and playback highlighting in a single surface", () => {
    const value = "First. Second sentence.";
    const { container } = render(<NarrationFollowAlong value={value} audioText={value} currentTime={8} duration={10} pageLabel="Slide 1" version={1} onChange={vi.fn()} onPause={vi.fn()} />);
    expect(screen.getAllByRole("textbox")).toHaveLength(1);
    expect(screen.getByRole("textbox")).toHaveTextContent(value);
    expect(screen.getByRole("textbox")).toHaveAttribute("aria-readonly", "true");
    expect(container.querySelector("mark")).toHaveTextContent("Second sentence.");
    expect(screen.queryByLabelText("Playback reading guide")).not.toBeInTheDocument();
  });
});
