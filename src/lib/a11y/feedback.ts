import { create } from "zustand";
import { persist } from "zustand/middleware";
import { announce, onAnnounce } from "@/shared/a11y/announcer";
import { onStudentFacingPage } from "@/lib/a11y/area";
import { useTtsStore } from "@/lib/a11y/ttsStore";
import { studentVoicesAndThemes } from "@/lib/a11y/voicesAndThemesPolicy";
import { clampSpeed, isNoveltyVoice, resolveVoice } from "@/shared/a11y/voicesAndThemes";
import { getLocale } from "@/shared/strings/catalog";

/**
 * Audio feedback for every action, so a student who cannot see the screen
 * hears that a key did something.
 *
 * - Every confirmation is written to the aria-live region, so a screen reader
 *   reads it. That stays the one channel for screen-reader speech.
 * - "Read confirmations aloud" (off by default) speaks them with the voice and
 *   speed chosen in Settings, for students who do not run a screen reader.
 *   With a screen reader on as well, each message would be heard twice.
 * - "Sounds" (on by default) plays a short tone: rising when an action is done,
 *   falling when it is cancelled, low when something went wrong. A tone does
 *   not talk over a screen reader.
 *
 * None of it plays on lecturer, examiner, staff or admin pages (area.ts): they
 * are sighted workspaces.
 */
/** How much of what the student types is read back: each character and the whole entry, characters only, or none. */
export type TypingEchoMode = "both" | "characters" | "off";

type FeedbackState = {
  speak: boolean;
  sounds: boolean;
  typingEcho: TypingEchoMode;
  /** The one-time spoken welcome has been given on this device. */
  introduced: boolean;
  setIntroduced: (introduced: boolean) => void;
  setSpeak: (speak: boolean) => void;
  setSounds: (sounds: boolean) => void;
  setTypingEcho: (typingEcho: TypingEchoMode) => void;
};

export const useFeedbackStore = create<FeedbackState>()(
  persist(
    (set) => ({
      speak: false,
      sounds: true,
      typingEcho: "both",
      introduced: false,
      setIntroduced: (introduced) => set({ introduced }),
      setSpeak: (speak) => set({ speak }),
      setSounds: (sounds) => set({ sounds }),
      setTypingEcho: (typingEcho) => set({ typingEcho }),
    }),
    { name: "learnable.feedback" },
  ),
);

/**
 * press: a control was activated · done: an action finished · move: a new page
 * or box opened · cancel: backed out · error: it failed.
 */
export type Cue = "press" | "done" | "move" | "cancel" | "error";

/** Each cue as notes of [frequency in Hz, length in seconds]. */
const CUES: Record<Cue, readonly (readonly [number, number])[]> = {
  press: [[880, 0.035]],
  done: [
    [660, 0.07],
    [990, 0.1],
  ],
  move: [[520, 0.05]],
  cancel: [
    [520, 0.07],
    [390, 0.1],
  ],
  error: [
    [220, 0.12],
    [220, 0.12],
  ],
};

let audio: AudioContext | null = null;

/** Plays a cue's tone, if sounds are on and the browser can play audio. */
export function playCue(cue: Cue, force = false): void {
  if (!onStudentFacingPage()) return;
  if (!force && !useFeedbackStore.getState().sounds) return;
  const Context = typeof window === "undefined" ? undefined : window.AudioContext;
  if (!Context) return;
  try {
    audio ??= new Context();
    if (audio.state === "suspended") void audio.resume();
    let start = audio.currentTime + 0.01;
    for (const [frequency, length] of CUES[cue]) {
      const tone = audio.createOscillator();
      const volume = audio.createGain();
      tone.type = "sine";
      tone.frequency.value = frequency;
      // A soft start and end, so the tone does not click.
      volume.gain.setValueAtTime(0, start);
      volume.gain.linearRampToValueAtTime(0.18, start + 0.01);
      volume.gain.linearRampToValueAtTime(0, start + length);
      tone.connect(volume).connect(audio.destination);
      tone.start(start);
      tone.stop(start + length + 0.02);
      start += length + 0.03;
    }
  } catch {
    // No audio device, or the browser blocked it: the words still reach the screen reader.
  }
}

/**
 * The voice for the interface language: the one chosen in Settings when it
 * speaks that language, or else the first voice that does. English words read
 * by a Vietnamese voice (or the other way round) are hard to follow.
 */
function pickVoice(): SpeechSynthesisVoice | null {
  const voices = speechSynthesis.getVoices();
  const language = getLocale();
  const { voiceUri } = useTtsStore.getState();
  const speaks = (voice: SpeechSynthesisVoice) => voice.lang.toLowerCase().startsWith(language);
  // Only voices LearnAble offers (UC-62); with none installed, the device's own voice still reads.
  const offered = resolveVoice(studentVoicesAndThemes(), voices, language === "vi" ? "vi-VN" : "en-US", voiceUri).voice;
  // Never a joke or singing voice (macOS "Albert", "Cellos"...): with nothing better, the browser picks for the language.
  return offered ?? voices.find((voice) => speaks(voice) && !isNoveltyVoice(voice)) ?? null;
}

// Chrome loads the device's voices in the background: asking early means they are there for the first message.
if (typeof speechSynthesis !== "undefined") speechSynthesis.getVoices();

/**
 * Whether LearnAble is talking: "stopped" means the student stopped it part
 * way, and continueSpeaking() can pick it up again.
 */
export const useSpeechStore = create<{ status: "idle" | "speaking" | "stopped" }>(() => ({ status: "idle" }));

/** The message being read, and where it has got to (the start of the word being spoken). */
let active: { utterance: SpeechSynthesisUtterance; text: string; at: number } | null = null;
/** What was left unsaid when the student stopped. */
let remaining = "";
/** Messages handed to the voice that it has not started yet (a page read line by line). */
let waiting: { utterance: SpeechSynthesisUtterance; text: string }[] = [];

/**
 * Reads a message aloud when "Read confirmations aloud" is on. `interrupt`
 * stops what is still being read, for a new page that makes it stale.
 */
export function speak(message: string, { interrupt = false, force = false } = {}): void {
  if (!onStudentFacingPage()) return;
  if (!force && !useFeedbackStore.getState().speak) return;
  if (typeof speechSynthesis === "undefined" || typeof SpeechSynthesisUtterance === "undefined") return;
  // Something new to say: whatever was stopped earlier is no longer picked up again.
  remaining = "";
  const utterance = new SpeechSynthesisUtterance(message);
  utterance.onstart = () => {
    waiting = waiting.filter((entry) => entry.utterance !== utterance);
    active = { utterance, text: message, at: 0 };
    useSpeechStore.setState({ status: "speaking" });
  };
  utterance.onboundary = (event) => {
    if (active?.utterance === utterance) active.at = event.charIndex;
  };
  utterance.onend = utterance.onerror = () => {
    if (active?.utterance !== utterance) return;
    active = null;
    useSpeechStore.setState({ status: "idle" });
  };
  const voice = pickVoice();
  if (voice) {
    utterance.voice = voice;
    utterance.lang = voice.lang;
  } else {
    utterance.lang = getLocale() === "vi" ? "vi-VN" : "en-US";
  }
  utterance.rate = clampSpeed(studentVoicesAndThemes(), useTtsStore.getState().rate);
  if (interrupt) {
    waiting = [];
    speechSynthesis.cancel();
  }
  waiting.push({ utterance, text: message });
  speechSynthesis.speak(utterance);
}

/**
 * Reads several lines one after another, replacing whatever was being read: a
 * whole page, line by line. Stopping part way keeps the rest for continueSpeaking().
 */
export function speakAll(lines: readonly string[], { force = false } = {}): void {
  lines.forEach((line, index) => speak(line, { force, interrupt: index === 0 }));
}

/** Stops whatever LearnAble is reading aloud, at once, and remembers where, for continueSpeaking(). */
export function stopSpeaking(): void {
  if (typeof speechSynthesis === "undefined") return;
  // The rest of the line being read, then every line still waiting its turn.
  remaining = [active ? active.text.slice(active.at).trim() : "", ...(active ? waiting.map((entry) => entry.text) : [])]
    .filter(Boolean)
    .join(" ");
  active = null;
  waiting = [];
  speechSynthesis.cancel();
  useSpeechStore.setState({ status: remaining ? "stopped" : "idle" });
}

/**
 * Picks up what stopSpeaking() cut off, from the word it stopped on. A voice
 * that does not report its position starts that message again from the top.
 * Returns false when there is nothing to continue.
 */
export function continueSpeaking(): boolean {
  if (!remaining) return false;
  speak(remaining, { force: true, interrupt: true });
  return true;
}

/**
 * Ctrl on its own, or Esc, stops LearnAble's voice from any page. Ctrl is the
 * key screen readers use to stop talking, so it is the one students already
 * know. Neither key is taken from anything else: Esc still closes a dialog,
 * Ctrl still starts a shortcut. Mount once, near the root.
 */
export function listenForStopKeys(): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Control" || event.key === "Escape") stopSpeaking();
  };
  document.addEventListener("keydown", onKeyDown, true);
  return () => document.removeEventListener("keydown", onKeyDown, true);
}

/**
 * The first key or click on a device that has never used LearnAble says, once,
 * that the site can read itself aloud and which keys do it. Reading aloud is
 * off until asked for (a screen reader would say everything twice), so without
 * this a student who cannot see the screen would never learn it is there.
 * Browsers only let a page speak after a key or a click, hence not on load.
 * Mount once, near the root.
 */
export function listenForFirstVisit(welcome: () => string): () => void {
  const stop = () => {
    document.removeEventListener("keydown", greet, true);
    document.removeEventListener("pointerdown", greet, true);
  };
  function greet(event: Event) {
    const state = useFeedbackStore.getState();
    if (state.introduced) return stop();
    if (!onStudentFacingPage()) return;
    const key = event instanceof KeyboardEvent ? event.key : "";
    // A modifier on its own is the start of a shortcut, and Ctrl and Esc mean "stop talking".
    if (/^(Control|Shift|Alt|Meta|Escape)$/.test(key)) return;
    state.setIntroduced(true);
    stop();
    // Already reading aloud, or pressing the very keys the welcome is about, which speak for themselves.
    if (state.speak || /^[tg]$/i.test(key)) return;
    speak(welcome(), { force: true });
  }
  document.addEventListener("keydown", greet, true);
  document.addEventListener("pointerdown", greet, true);
  return stop;
}

/**
 * Confirms an action: a tone, and the words.
 *
 * `live: false` is for words a screen reader already reads by itself, such as
 * the heading of a page that just opened or the title of a dialog that took
 * focus: they are only read aloud for students who turned that on.
 */
export function confirmAction(
  message: string,
  { cue = "done", live = true, interrupt = false }: { cue?: Cue; live?: boolean; interrupt?: boolean } = {},
): void {
  // An urgent announcement plays the error tone by itself (listenForAnnouncements).
  if (!(live && cue === "error")) playCue(cue);
  if (live) announce(message, { assertive: cue === "error" });
  else speak(message, { interrupt });
}

/**
 * Reads every announcement aloud when that is turned on, and plays the error
 * tone for an urgent one. Mount once, near the root. Returns the unsubscribe.
 */
export function listenForAnnouncements(): () => void {
  return onAnnounce((message, { assertive }) => {
    if (assertive) playCue("error");
    speak(message, { interrupt: assertive });
  });
}
