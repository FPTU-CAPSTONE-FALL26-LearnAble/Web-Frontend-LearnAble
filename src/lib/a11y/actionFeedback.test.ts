import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { listenForActions, nameOf } from "@/lib/a11y/actionFeedback";
import { useFeedbackStore } from "@/lib/a11y/feedback";

const spoken: string[] = [];
const tones: number[] = [];
let stop: () => void;

class FakeUtterance {
  voice: unknown = null;
  lang = "";
  rate = 1;
  constructor(public text: string) {}
}
class FakeAudioContext {
  state = "running";
  currentTime = 0;
  destination = {};
  resume = vi.fn();
  createOscillator() {
    return {
      type: "",
      frequency: {
        set value(hz: number) {
          tones.push(hz);
        },
      },
      connect: (node: unknown) => node,
      start: vi.fn(),
      stop: vi.fn(),
    };
  }
  createGain() {
    return {
      gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
      connect: (node: unknown) => node,
    };
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  spoken.length = 0;
  tones.length = 0;
  vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
  vi.stubGlobal("speechSynthesis", {
    getVoices: () => [],
    cancel: vi.fn(),
    speak: (utterance: FakeUtterance) => spoken.push(utterance.text),
  });
  vi.stubGlobal("AudioContext", FakeAudioContext);
  useFeedbackStore.setState({ speak: true, sounds: true });
  stop = listenForActions();
});
afterEach(() => {
  stop();
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const click = (element: Element) => {
  element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  vi.advanceTimersByTime(100);
};

it("names a pressed button by its visible text, without icons or key hints", () => {
  document.body.innerHTML = `<button><svg></svg>Send <kbd>Enter</kbd></button>`;
  click(document.querySelector("button")!);
  expect(spoken).toEqual(["Send"]);
  expect(tones).toEqual([880]);
});

it("says the new state of checkboxes, toggle buttons, disclosures and selects", () => {
  document.body.innerHTML = `
    <label><input type="checkbox" id="box" /> Read answers aloud</label>
    <button aria-pressed="false" id="large">Large</button>
    <details><summary>Show 2 past exams</summary><p>…</p></details>
    <label for="course">Course</label><select id="course"><option>PRO192</option><option>MAD101</option></select>`;
  // The click itself checks the box and opens the disclosure, as in a browser.
  click(document.querySelector("#box")!);
  const large = document.querySelector("#large")!;
  large.setAttribute("aria-pressed", "true");
  click(large);
  click(document.querySelector("summary")!);
  const select = document.querySelector("select")!;
  select.value = "MAD101";
  select.dispatchEvent(new Event("change", { bubbles: true }));
  expect(spoken).toEqual([
    "Read answers aloud, checked",
    "Large, selected",
    "Show 2 past exams, expanded",
    "MAD101, selected",
  ]);
});

it("names a new page once, from its document title", async () => {
  document.title = "Home — LearnAble";
  stop();
  stop = listenForActions();
  document.title = "Exam schedule — LearnAble";
  await vi.waitFor(() => expect(spoken).toEqual(["Exam schedule page"]));
});

it("plays only a click for a link to another page, which names itself on arrival", () => {
  document.body.innerHTML = `<a href="/schedule">Schedule</a>`;
  click(document.querySelector("a")!);
  expect(spoken).toEqual([]);
  expect(tones).toEqual([880]);
});

it("ignores disabled controls and controls that confirm themselves", () => {
  document.body.innerHTML = `<button disabled>Save</button><button data-feedback="self">Sounds</button>`;
  document.querySelectorAll("button").forEach(click);
  expect(spoken).toEqual([]);
  expect(tones).toEqual([]);
});

it("stays silent in words, but still clicks, when reading aloud is off", () => {
  useFeedbackStore.setState({ speak: false });
  document.body.innerHTML = `<button>Send</button>`;
  click(document.querySelector("button")!);
  expect(spoken).toEqual([]);
  expect(tones).toEqual([880]);
});

it("names the control reached with the keyboard, without a tone", () => {
  document.body.innerHTML = `<button>Practice</button><button>Schedule</button>`;
  const [, second] = document.querySelectorAll("button");
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  second.focus();
  expect(spoken).toEqual(["Schedule, button"]);
  expect(tones).toEqual([]);
  // Focus the page moves by itself is not announced again.
  (document.querySelector("button") as HTMLElement).focus();
  expect(spoken).toEqual(["Schedule, button"]);
});

it("names the control under a resting mouse, with its kind, once", () => {
  document.body.innerHTML = `
    <label for="id">University email or student ID</label><input id="id" />
    <label for="pw">Password</label><input id="pw" type="password" />`;
  let x = 0;
  const over = (element: Element, pointerType = "mouse") =>
    element.dispatchEvent(Object.assign(new MouseEvent("pointermove", { bubbles: true, clientX: (x += 5) }), { pointerType }));
  const [id, pw] = document.querySelectorAll("input");
  over(id);
  vi.advanceTimersByTime(350);
  over(id);
  vi.advanceTimersByTime(350);
  // Passing over a control on the way to another reads only the one the mouse stops on.
  over(document.body);
  over(pw);
  vi.advanceTimersByTime(100);
  over(id, "touch");
  vi.advanceTimersByTime(350);
  over(pw);
  vi.advanceTimersByTime(350);
  expect(spoken).toEqual([
    "Hovering over University email or student ID, text field",
    "Hovering over Password, password field",
  ]);
});

it("does not name a control that a click or a new page left under a still mouse", async () => {
  document.body.innerHTML = `<button role="menuitem">AI learning assistant</button><button>Main menu</button>`;
  const [item, back] = document.querySelectorAll("button");
  const move = (element: Element, clientX: number) =>
    element.dispatchEvent(Object.assign(new MouseEvent("pointermove", { bubbles: true, clientX }), { pointerType: "mouse" }));
  // The mouse comes to rest on a menu item and clicks it before its name is read.
  move(item, 10);
  item.click();
  vi.advanceTimersByTime(350);
  expect(spoken.some((line) => line.startsWith("Hovering"))).toBe(false);
  // The new page draws another link under the same spot: the browser's move to the same place is not a hover.
  move(back, 10);
  vi.advanceTimersByTime(350);
  expect(spoken.some((line) => line.startsWith("Hovering"))).toBe(false);
  // A page change cancels a name still waiting.
  move(back, 20);
  document.title = "Practice — LearnAble";
  await Promise.resolve();
  vi.advanceTimersByTime(350);
  expect(spoken.some((line) => line.startsWith("Hovering"))).toBe(false);
});

it("keeps a title and the line under it apart", () => {
  document.body.innerHTML = `<a href="#"><span>Practice</span><span>Practice sets for your subjects</span></a>`;
  expect(nameOf(document.querySelector("a")!)).toBe("Practice Practice sets for your subjects");
});

it("prefers aria-label and cuts very long names", () => {
  document.body.innerHTML = `<button aria-label="Mark as read: Exam">x</button><button>${"a".repeat(100)}</button>`;
  const [labelled, long] = document.querySelectorAll("button");
  expect(nameOf(labelled)).toBe("Mark as read: Exam");
  expect(nameOf(long)).toHaveLength(78);
});
