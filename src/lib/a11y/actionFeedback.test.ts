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
  window.history.replaceState({}, "", "/student/home");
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

it("says a new page's parts once it has drawn, by their headings, briefly", async () => {
  document.title = "Home — LearnAble";
  stop();
  stop = listenForActions();
  document.body.innerHTML = `
    <main>
      <h1>Exam schedule</h1>
      <section aria-labelledby="up"><h2 id="up">Upcoming</h2></section>
      <section><h2>Past <svg></svg></h2></section>
      <h2 hidden>Hidden</h2>
      <div role="dialog"><h2>Dialog title</h2></div>
      <h2>Filters</h2>
    </main>`;
  document.title = "Exam schedule — LearnAble";
  await vi.waitFor(() => expect(spoken).toEqual(["Exam schedule page"]));
  vi.advanceTimersByTime(1000);
  expect(spoken).toEqual(["Exam schedule page", "3 sections: Upcoming, Past, Filters."]);
});

it("leaves a site that names its own pages to say so: only the tone, no title or outline", async () => {
  document.title = "Home — LearnAble";
  stop();
  stop = listenForActions();
  document.body.innerHTML = `
    <div data-page-arrival="self"><main>
      <h1>Our solution</h1>
      <section><h2>Readable materials</h2></section>
    </main></div>`;
  document.title = "Our solution — LearnAble";
  await vi.waitFor(() => expect(tones.length).toBeGreaterThan(0));
  vi.advanceTimersByTime(1000);
  expect(spoken).toEqual([]);
});

it("names the part of the page the keyboard moves into, once, and an item's place in its list", () => {
  document.body.innerHTML = `
    <nav aria-label="Site pages"><ul><li><a href="/a">Home</a></li><li><a href="/b">Practice</a></li></ul></nav>
    <main><section aria-labelledby="up"><h2 id="up">Upcoming</h2>
      <ul><li><button>PRO192</button></li><li><button>MAD101</button></li><li><button>ENG111</button></li></ul>
    </section></main>`;
  const step = (element: Element) => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
    (element as HTMLElement).focus();
  };
  const [home, practice] = document.querySelectorAll("a");
  const [first, second] = document.querySelectorAll("button");
  step(home);
  step(practice);
  step(first);
  step(second);
  expect(spoken).toEqual([
    "Site pages section. Home, link, 1 of 2",
    "Practice, link, 2 of 2",
    "Upcoming section. PRO192, button, 1 of 3",
    "MAD101, button, 2 of 3",
  ]);
});

it("Alt+W says the page, the part and the control, then the page's parts, even with reading aloud off", () => {
  useFeedbackStore.setState({ speak: false });
  document.title = "Exam schedule — LearnAble";
  document.body.innerHTML = `
    <main><section aria-labelledby="up"><h2 id="up">Upcoming</h2><button>PRO192</button></section><h2>Past</h2></main>`;
  document.querySelector("button")!.focus();
  const key = new KeyboardEvent("keydown", { key: "∑", code: "KeyW", altKey: true, bubbles: true, cancelable: true });
  document.dispatchEvent(key);
  expect(key.defaultPrevented).toBe(true);
  expect(spoken).toEqual(["Exam schedule page. Upcoming section. PRO192, button. 2 sections: Upcoming, Past."]);
});

it("says a page that is one list as its items, not as sections", () => {
  document.title = "Exam results — LearnAble";
  document.body.innerHTML = `<main><h1>Exam results</h1><ul>
    <li><article><h2>DBI202 — Midterm Exam</h2></article></li>
    <li><article><h2>CSD201 — Midterm Exam</h2></article></li></ul></main>`;
  document.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW", altKey: true, bubbles: true }));
  expect(spoken).toEqual(["Exam results page. List of 2: DBI202 — Midterm Exam, CSD201 — Midterm Exam."]);
});

it("Alt+A reads the whole page from the top, text and controls, even with reading aloud off", () => {
  useFeedbackStore.setState({ speak: false });
  document.title = "Learn — LearnAble";
  document.body.innerHTML = `
    <main>
      <h1>Learn</h1><p>Read and listen to your materials.</p>
      <label for="subject">Subject</label><select id="subject"><option>All subjects (2)</option></select>
      <p role="status">2 materials</p>
      <section><h2>AAL301 — Advanced Algorithms</h2>
        <ul>
          <li><a href="/learn/1"><kbd>1</kbd><p>Lecture Material.</p><p>PDF · 40 pages.</p><p>Not started.</p></a></li>
          <li><a href="/learn/2"><p>Exercises.</p></a></li>
        </ul>
      </section>
      <button aria-pressed="true">Large</button>
      <details><summary>Past exams</summary><p>Hidden until opened.</p></details>
      <div role="dialog"><p>Not part of the page.</p></div>
    </main>
    <footer><p>Keys</p></footer>`;
  const key = new KeyboardEvent("keydown", { key: "å", code: "KeyA", altKey: true, bubbles: true, cancelable: true });
  document.dispatchEvent(key);
  expect(key.defaultPrevented).toBe(true);
  expect(spoken).toEqual([
    "Learn page",
    "Learn",
    "Read and listen to your materials.",
    "Subject, drop-down list, All subjects (2)",
    "2 materials",
    "AAL301 — Advanced Algorithms section",
    "List of 2 items",
    "Lecture Material. PDF · 40 pages. Not started., link",
    "Exercises., link",
    "Large, button, selected",
    "Past exams, expandable section",
    "End of page",
  ]);
});

it("says what a new page is for, then its parts", async () => {
  document.title = "Home — LearnAble";
  stop();
  stop = listenForActions();
  document.body.innerHTML = `<main><h1>Learn</h1><p>Read and listen to your materials.</p><h2>Subjects</h2></main>`;
  document.title = "Learn — LearnAble";
  await vi.waitFor(() => expect(spoken).toEqual(["Learn page"]));
  vi.advanceTimersByTime(1000);
  expect(spoken).toEqual(["Learn page", "Read and listen to your materials. 1 section: Subjects."]);
});
