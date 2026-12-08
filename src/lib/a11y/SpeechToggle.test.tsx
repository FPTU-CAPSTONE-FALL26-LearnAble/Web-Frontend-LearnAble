import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useFeedbackStore } from "@/lib/a11y/feedback";
import { SpeechToggleButton } from "./SpeechToggle";

describe("SpeechToggleButton", () => {
  beforeEach(() => useFeedbackStore.getState().setSpeak(false));

  it("turns spoken confirmations on and off with the button and with T", async () => {
    render(
      <>
        <SpeechToggleButton />
        <input aria-label="Name" />
      </>,
    );
    const button = screen.getByRole("button", { name: /Spoken confirmations: Off/ });
    expect(button).toHaveAttribute("aria-keyshortcuts", "T");
    expect(button).toHaveAttribute("aria-pressed", "false");

    await userEvent.click(button);
    expect(useFeedbackStore.getState().speak).toBe(true);
    expect(screen.getByRole("button", { name: /Spoken confirmations: On/ })).toHaveAttribute("aria-pressed", "true");

    button.blur();
    await userEvent.keyboard("t");
    expect(useFeedbackStore.getState().speak).toBe(false);

    // A "t" typed into a field is text.
    await userEvent.type(screen.getByRole("textbox", { name: "Name" }), "tt");
    expect(useFeedbackStore.getState().speak).toBe(false);
  });
});
