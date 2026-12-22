import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useFeedbackStore } from "@/lib/a11y/feedback";
import { spellOut, sayChar } from "@/lib/a11y/spell";
import { listenForTyping } from "@/lib/a11y/typingEcho";

const spoken: string[] = [];
let stop: () => void = () => {};

beforeEach(() => {
  window.history.replaceState({}, "", "/schedule");
  spoken.length = 0;
  vi.stubGlobal("SpeechSynthesisUtterance", class {
    voice: unknown = null;
    lang = "";
    rate = 1;
    constructor(public text: string) {}
  });
  vi.stubGlobal("speechSynthesis", {
    getVoices: () => [],
    cancel: vi.fn(),
    speak: (utterance: { text: string }) => spoken.push(utterance.text),
  });
  useFeedbackStore.setState({ speak: true, sounds: false, typingEcho: "both" });
  stop = listenForTyping();
});
afterEach(() => {
  stop();
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const pause = () => act(async () => vi.advanceTimersByTime(1000));

describe("spelling", () => {
  it("spells a student ID digit by digit", () => {
    expect(spellOut("SE1237")).toBe("S E 1 2 3 7");
  });
  it("says words in an email as words and names the symbols", () => {
    expect(spellOut("name@fpt.edu.vn")).toBe("name at F P T dot E D U dot V N");
  });
  it("reads letters in capitals so a lone letter is not a word", () => {
    expect(sayChar("a")).toBe("A");
    expect(sayChar(" ")).toBe("space");
    expect(sayChar("_")).toBe("underscore");
  });
});

describe("reading back typing", () => {
  it("says each character, then the whole entry after a pause", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<input aria-label="Student ID" />);
    await userEvent.type(screen.getByLabelText("Student ID"), "SE1237");
    expect(spoken).toEqual(["S", "E", "1", "2", "3", "7"]);
    await pause();
    expect(spoken.at(-1)).toBe("S E 1 2 3 7");
  });

  it("says what was deleted", async () => {
    render(<input aria-label="Student ID" defaultValue="SE12" />);
    await userEvent.type(screen.getByLabelText("Student ID"), "{Backspace}");
    expect(spoken.at(-1)).toBe("2 deleted");
  });

  it("never reads a password, and gives its length after a pause", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<input type="password" aria-label="Password" />);
    await userEvent.type(screen.getByLabelText("Password"), "abc");
    expect(spoken).toEqual([]);
    await pause();
    expect(spoken).toEqual(["3 characters"]);
  });

  it("says a finished word in a sentence and does not spell the sentence", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<textarea aria-label="Question" />);
    await userEvent.type(screen.getByLabelText("Question"), "what is ");
    expect(spoken.slice(-1)).toEqual(["is"]);
    expect(spoken).toContain("what");
    await pause();
    expect(spoken.at(-1)).toBe("is");
  });

  it("reads characters only when the whole entry is turned off", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    useFeedbackStore.setState({ typingEcho: "characters" });
    render(<input aria-label="Student ID" />);
    await userEvent.type(screen.getByLabelText("Student ID"), "S1 ");
    await pause();
    expect(spoken).toEqual(["S", "1", "space"]);
  });

  it("stays quiet when turned off, or when spoken confirmations are off", async () => {
    render(<input aria-label="Student ID" />);
    useFeedbackStore.setState({ typingEcho: "off" });
    await userEvent.type(screen.getByLabelText("Student ID"), "S");
    useFeedbackStore.setState({ typingEcho: "both", speak: false });
    await userEvent.type(screen.getByLabelText("Student ID"), "E");
    expect(spoken).toEqual([]);
  });

  it("reads nothing back on a lecturer's page", async () => {
    window.history.pushState({}, "", "/lecturer/questions/exam");
    render(<input aria-label="Question title" defaultValue="Q1" />);
    await userEvent.type(screen.getByLabelText("Question title"), "2");
    screen.getByLabelText("Question title").focus();
    await userEvent.keyboard("{Alt>}r{/Alt}");
    window.history.pushState({}, "", "/");
    expect(spoken).toEqual([]);
  });

  it("reads the field with Alt+R, even with spoken confirmations off", async () => {
    useFeedbackStore.setState({ speak: false });
    render(
      <>
        <label htmlFor="id">University email or student ID</label>
        <input id="id" defaultValue="SE1237" />
      </>,
    );
    screen.getByLabelText("University email or student ID").focus();
    await userEvent.keyboard("{Alt>}r{/Alt}");
    expect(spoken.at(-1)).toBe("University email or student ID, text field, S E 1 2 3 7");
  });
});
