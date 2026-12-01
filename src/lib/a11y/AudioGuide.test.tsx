import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AudioGuide, AudioGuideButton, useAudioGuideStore } from "@/lib/a11y/AudioGuide";
import { useFeedbackStore } from "@/lib/a11y/feedback";

type FakeUtterance = {
  text: string;
  onstart?: () => void;
  onboundary?: (event: { charIndex: number }) => void;
};
const spoken: string[] = [];
const utterances: FakeUtterance[] = [];
const cancel = vi.fn();

beforeEach(() => {
  spoken.length = 0;
  utterances.length = 0;
  vi.stubGlobal("SpeechSynthesisUtterance", class {
    voice: unknown = null;
    lang = "";
    rate = 1;
    constructor(public text: string) {}
  });
  vi.stubGlobal("speechSynthesis", {
    getVoices: () => [],
    cancel,
    speak: (utterance: FakeUtterance) => {
      spoken.push(utterance.text);
      utterances.push(utterance);
    },
  });
  // Spoken confirmations off, as by default: the guide must still talk.
  useFeedbackStore.setState({ speak: false, sounds: false });
  useAudioGuideStore.setState({ open: false });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("opens with G and reads each step aloud even when spoken confirmations are off", async () => {
  render(<AudioGuide area="student" />);
  await userEvent.keyboard("g");
  expect(await screen.findByRole("dialog", { name: "Welcome" })).toBeInTheDocument();
  expect(screen.getByText("Step 1 of 6")).toBeInTheDocument();
  expect(spoken.at(-1)).toMatch(/^Step 1 of 6\. Welcome\. Welcome to the LearnAble audio guide/);

  await userEvent.keyboard("{ArrowRight}");
  expect(screen.getByRole("dialog", { name: "Change page" })).toBeInTheDocument();
  expect(spoken.at(-1)).toMatch(/hold Alt and press H to go back to the main menu/);

  await userEvent.keyboard("r");
  expect(spoken.at(-1)).toMatch(/^Change page\. To change page/);

  await userEvent.keyboard("{ArrowLeft}");
  expect(screen.getByText("Step 1 of 6")).toBeInTheDocument();
});

it("explains changing page with number keys on the public site", async () => {
  render(<AudioGuide area="public" />);
  act(() => useAudioGuideStore.setState({ open: true }));
  await screen.findByRole("dialog");
  await userEvent.keyboard(" ");
  expect(spoken.at(-1)).toMatch(/1 opens the home page, 2 to 5 open the other pages, and 0 opens sign in/);
});

it("plays each sound with its name, and turns spoken confirmations on with T", async () => {
  render(<AudioGuide area="student" />);
  act(() => useAudioGuideStore.setState({ open: true }));
  await screen.findByRole("dialog");
  await userEvent.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
  expect(screen.getByRole("dialog", { name: "Sounds" })).toBeInTheDocument();
  vi.useFakeTimers({ shouldAdvanceTime: true });
  await userEvent.keyboard("5");
  await act(async () => vi.advanceTimersByTime(300));
  vi.useRealTimers();
  expect(spoken.at(-1)).toBe("Error");

  await userEvent.keyboard("{ArrowRight}");
  const toggle = screen.getByRole("button", { name: /Spoken confirmations/ });
  expect(toggle).toHaveAttribute("aria-pressed", "false");
  await userEvent.keyboard("t");
  expect(useFeedbackStore.getState().speak).toBe(true);
  expect(toggle).toHaveAttribute("aria-pressed", "true");
  expect(spoken.at(-1)).toBe("Spoken confirmations are on");
});

it("closes with Escape, says so, and starts over next time", async () => {
  render(<AudioGuide area="student" />);
  act(() => useAudioGuideStore.setState({ open: true }));
  await screen.findByRole("dialog");
  await userEvent.keyboard("{ArrowRight}{Escape}");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(spoken.at(-1)).toBe("Audio guide closed");
  act(() => useAudioGuideStore.setState({ open: true }));
  expect(await screen.findByText("Step 1 of 6")).toBeInTheDocument();
});

it("finishes from the last step with Enter", async () => {
  render(<AudioGuide area="student" />);
  act(() => useAudioGuideStore.setState({ open: true }));
  await screen.findByRole("dialog");
  for (let i = 0; i < 5; i += 1) await userEvent.keyboard("{ArrowRight}");
  expect(screen.getByText("Step 6 of 6")).toBeInTheDocument();
  await userEvent.keyboard("{Enter}");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("stops speaking with S or its button, keeps the guide open, and continues from the word it stopped on", async () => {
  render(<AudioGuide area="student" />);
  act(() => useAudioGuideStore.setState({ open: true }));
  await screen.findByRole("dialog");
  const welcome = utterances.at(-1)!;
  // The voice starts, and gets as far as "It has 6 short steps."
  const at = welcome.text.indexOf("It has");
  act(() => {
    welcome.onstart?.();
    welcome.onboundary?.({ charIndex: at });
  });
  cancel.mockClear();
  await userEvent.keyboard("s");
  expect(cancel).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  const button = screen.getByRole("button", { name: /Continue speaking/ });

  await userEvent.keyboard("s");
  expect(spoken.at(-1)).toBe(welcome.text.slice(at));
  const rest = utterances.at(-1)!;
  act(() => rest.onstart?.());
  expect(button).toHaveAccessibleName(/Stop speaking/);

  // The button does the same as S.
  await userEvent.click(button);
  expect(button).toHaveAccessibleName(/Continue speaking/);
  await userEvent.click(button);
  expect(spoken.at(-1)).toBe(rest.text);
});

it("opens from its button, and G does nothing while typing", async () => {
  render(
    <>
      <input aria-label="Search" />
      <AudioGuideButton />
      <AudioGuide area="student" />
    </>,
  );
  await userEvent.type(screen.getByLabelText("Search"), "g");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: /Audio guide/ }));
  expect(await screen.findByRole("dialog")).toBeInTheDocument();
});
