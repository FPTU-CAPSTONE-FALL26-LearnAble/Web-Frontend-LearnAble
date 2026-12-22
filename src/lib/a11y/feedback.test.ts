import { announce, onAnnounce } from "@/shared/a11y/announcer";
import { confirmAction, listenForAnnouncements, listenForFirstVisit, speak, useFeedbackStore } from "@/lib/a11y/feedback";
import { useTtsStore } from "@/lib/a11y/ttsStore";

const spoken: SpeechSynthesisUtterance[] = [];
const tones: number[] = [];

class FakeUtterance {
  text: string;
  voice: SpeechSynthesisVoice | null = null;
  lang = "";
  rate = 1;
  constructor(text: string) {
    this.text = text;
  }
}

class FakeAudioContext {
  currentTime = 0;
  state = "running";
  destination = {};
  createOscillator() {
    const node = {
      type: "",
      frequency: { value: 0 },
      connect: (next: unknown) => next,
      start: () => tones.push(node.frequency.value),
      stop: () => {},
    };
    return node;
  }
  createGain() {
    return {
      gain: { setValueAtTime: () => {}, linearRampToValueAtTime: () => {} },
      connect: (next: unknown) => next,
    };
  }
}

let stopListening = () => {};

beforeAll(() => {
  vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
  vi.stubGlobal("speechSynthesis", {
    getVoices: () => [{ voiceURI: "en-1", lang: "en-US", name: "English" }],
    speak: (utterance: SpeechSynthesisUtterance) => spoken.push(utterance),
    cancel: () => {},
  });
  vi.stubGlobal("AudioContext", FakeAudioContext);
});

afterAll(() => vi.unstubAllGlobals());

beforeEach(() => {
  window.history.replaceState({}, "", "/schedule");
  spoken.length = 0;
  tones.length = 0;
  useFeedbackStore.setState({ speak: false, sounds: true });
  useTtsStore.setState({ voiceUri: null, rate: 1.25 });
  stopListening = listenForAnnouncements();
});

afterEach(() => stopListening());

describe("audio feedback", () => {
  it("confirms an action with a rising tone and words for the screen reader, without its own voice by default", () => {
    const heard: string[] = [];
    const stop = onAnnounce((message) => heard.push(message));
    confirmAction("Marked as read");
    stop();
    expect(heard).toEqual(["Marked as read"]);
    expect(tones).toEqual([660, 990]);
    expect(spoken).toHaveLength(0);
  });

  it("reads every announcement aloud with the chosen speed once that is turned on", () => {
    useFeedbackStore.setState({ speak: true });
    announce("Saved");
    expect(spoken.map((utterance) => utterance.text)).toEqual(["Saved"]);
    expect(spoken[0].rate).toBe(1.25);
    expect(spoken[0].lang).toBe("en-US");
  });

  it("keeps words the screen reader already reads out of the live region, but still reads them aloud when asked", () => {
    useFeedbackStore.setState({ speak: true });
    const heard: string[] = [];
    const stop = onAnnounce((message) => heard.push(message));
    confirmAction("Exam schedule page", { cue: "move", live: false });
    stop();
    expect(heard).toEqual([]);
    expect(spoken.map((utterance) => utterance.text)).toEqual(["Exam schedule page"]);
    expect(tones).toEqual([520]);
  });

  it("plays the low tone once for an urgent announcement, and nothing when sounds are off", () => {
    confirmAction("Could not save", { cue: "error" });
    expect(tones).toEqual([220, 220]);
    tones.length = 0;
    useFeedbackStore.setState({ sounds: false });
    confirmAction("Cancelled", { cue: "cancel" });
    expect(tones).toEqual([]);
  });
});

describe("stop keys", () => {
  it("stops the voice on Ctrl or Esc, and leaves the key to the page", async () => {
    const { listenForStopKeys } = await import("@/lib/a11y/feedback");
    const cancel = vi.fn();
    vi.stubGlobal("speechSynthesis", { cancel, speak: vi.fn(), getVoices: () => [] });
    const stop = listenForStopKeys();
    const ctrl = new KeyboardEvent("keydown", { key: "Control", bubbles: true, cancelable: true });
    document.body.dispatchEvent(ctrl);
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
    expect(cancel).toHaveBeenCalledTimes(2);
    expect(ctrl.defaultPrevented).toBe(false);
    stop();
    vi.unstubAllGlobals();
  });
});

describe("voice", () => {
  it("reads with the device's reading voice at a normal speed, not a joke voice, and keeps a saved speed in range", async () => {
    const samantha = { voiceURI: "Samantha", name: "Samantha", lang: "en-US", default: true };
    const device = [{ voiceURI: "Albert", name: "Albert", lang: "en-US" }, { voiceURI: "Linh", name: "Linh", lang: "vi-VN" }, samantha];
    const said: { voice: unknown; lang: string; rate: number; pitch: number }[] = [];
    class Utterance {
      voice: unknown = null;
      lang = "";
      rate = 1;
      pitch = 1;
      constructor(public text: string) {}
    }
    vi.stubGlobal("SpeechSynthesisUtterance", Utterance);
    vi.stubGlobal("speechSynthesis", { getVoices: () => device, cancel: vi.fn(), speak: (u: (typeof said)[number]) => said.push(u) });
    const { speak } = await import("./feedback");

    useTtsStore.setState({ voiceUri: null, rate: 1 });
    speak("Welcome", { force: true });
    // A speed and a voice left over from another session.
    useTtsStore.setState({ voiceUri: "Albert", rate: 0.1 });
    speak("Welcome", { force: true });
    useTtsStore.setState({ voiceUri: null, rate: 9 });
    speak("Welcome", { force: true });

    expect(said.map((u) => u.voice)).toEqual([samantha, samantha, samantha]);
    expect(said.map((u) => u.rate)).toEqual([1, 0.5, 2]);
    expect(said.every((u) => u.pitch === 1 && u.lang === "en-US")).toBe(true);
  });

  it("speaks Vietnamese with a Vietnamese voice once the language is Vietnamese", async () => {
    const { setLocale } = await import("@/shared/strings/catalog");
    const english = { voiceURI: "en", lang: "en-US" };
    const vietnamese = { voiceURI: "vi", lang: "vi-VN" };
    const said: { voice: unknown; lang: string }[] = [];
    vi.stubGlobal("SpeechSynthesisUtterance", class {
      voice: unknown = null;
      lang = "";
      rate = 1;
      constructor(public text: string) {}
    });
    vi.stubGlobal("speechSynthesis", { getVoices: () => [english, vietnamese], cancel: vi.fn(), speak: (u: { voice: unknown; lang: string }) => said.push(u) });
    useFeedbackStore.setState({ speak: true });
    setLocale("vi");
    speak("Xin chào");
    setLocale("en");
    speak("Hello");
    expect(said.map((u) => u.voice)).toEqual([vietnamese, english]);
    expect(said[0].lang).toBe("vi-VN");
    vi.unstubAllGlobals();
  });
});

describe("staff pages", () => {
  it("plays nothing and says nothing on lecturer, examiner, staff and admin pages", () => {
    const said: string[] = [];
    vi.stubGlobal("SpeechSynthesisUtterance", class {
      voice: unknown = null;
      lang = "";
      rate = 1;
      constructor(public text: string) {}
    });
    vi.stubGlobal("speechSynthesis", { getVoices: () => [], cancel: vi.fn(), speak: (u: { text: string }) => said.push(u.text) });
    useFeedbackStore.setState({ speak: true });
    for (const path of ["/lecturer/dashboard", "/examiner/schedule", "/staff/exam-rooms", "/admin/users", "/login"]) {
      window.history.pushState({}, "", path);
      speak("Lecturer dashboard page", { force: true });
    }
    expect(said).toEqual([]);
    window.history.pushState({}, "", "/schedule");
    speak("Exam schedule page");
    expect(said).toEqual(["Exam schedule page"]);
    window.history.pushState({}, "", "/");
    vi.unstubAllGlobals();
  });
});

describe("the first-visit welcome", () => {
  const said: string[] = [];
  let stopListening: () => void;
  beforeEach(() => {
  window.history.replaceState({}, "", "/schedule");
    said.length = 0;
    vi.stubGlobal(
      "SpeechSynthesisUtterance",
      class {
        constructor(public text: string) {}
      },
    );
    vi.stubGlobal("speechSynthesis", {
      getVoices: () => [],
      cancel: vi.fn(),
      speak: (utterance: { text: string }) => said.push(utterance.text),
    });
    useFeedbackStore.setState({ speak: false, introduced: false });
    stopListening = listenForFirstVisit(() => "Welcome");
  });
  afterEach(() => {
    stopListening();
    vi.unstubAllGlobals();
  });
  const press = (key: string) => document.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));

  it("is spoken once, at the first real key, even with reading aloud off", () => {
    press("Control");
    expect(said).toEqual([]);
    press("Tab");
    press("Tab");
    expect(said).toEqual(["Welcome"]);
    expect(useFeedbackStore.getState().introduced).toBe(true);
  });

  it("stays quiet when the first key is T or G, which speak for themselves", () => {
    press("t");
    press("Tab");
    expect(said).toEqual([]);
    expect(useFeedbackStore.getState().introduced).toBe(true);
  });

  it("is not repeated on a device that has heard it", () => {
    stopListening();
    useFeedbackStore.setState({ introduced: true });
    stopListening = listenForFirstVisit(() => "Welcome");
    document.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(said).toEqual([]);
  });
});
