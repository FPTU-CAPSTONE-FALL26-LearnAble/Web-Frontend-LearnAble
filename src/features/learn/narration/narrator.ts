import { getStudentPageAudioUrl } from "@/api/studentLearning";
import { useTtsStore } from "@/lib/a11y/ttsStore";
import { studentVoicesAndThemes } from "@/lib/a11y/voicesAndThemesPolicy";
import { isNoveltyVoice, resolveVoice } from "@/shared/a11y/voicesAndThemes";

/**
 * Reads one page of a material aloud.
 *
 * A page with a recording published by the lecturer plays that recording.
 * Any other page is read by the device's own voice, one sentence at a time,
 * from the text of the page. If a recording cannot be played, the device
 * voice takes over, so a page with text is never silent.
 *
 * Kept outside React: it owns an audio element and the speech queue, and both
 * outlive a render.
 */

export type NarrationStatus = "idle" | "loading" | "playing" | "paused" | "error";

export type NarrationState = {
  status: NarrationStatus;
  /** The recording could not be played; the device voice reads the page instead. */
  recordingFailed: boolean;
  /** A recording's position in seconds, once it has loaded. */
  time: { at: number; total: number } | null;
  /** The sentence the device voice is on (0-based). */
  sentence: number;
};

export type NarrationPage = {
  /** Changes when the page changes. */
  key: string;
  slideId: string | null;
  recorded: boolean;
  /** `null` while the text is still being read from the file. */
  sentences: readonly string[] | null;
  language: "vi-VN" | "en-US";
};

const FRESH: NarrationState = { status: "idle", recordingFailed: false, time: null, sentence: 0 };
const SEEK_SECONDS = 10;

export const canSpeak = () =>
  typeof speechSynthesis !== "undefined" && typeof SpeechSynthesisUtterance !== "undefined";

/** The voice chosen in Settings when it speaks the page's language, else any voice that does. */
function voiceFor(language: string): SpeechSynthesisVoice | null {
  const voices = speechSynthesis.getVoices();
  const offered = resolveVoice(studentVoicesAndThemes(), voices, language, useTtsStore.getState().voiceUri).voice;
  return (
    offered ??
    voices.find((voice) => voice.lang.toLowerCase().startsWith(language.slice(0, 2)) && !isNoveltyVoice(voice)) ??
    null
  );
}

export class Narrator {
  /** Called when a page has been heard to its end. Returns true when another page is about to open. */
  onEnded: () => boolean = () => false;

  private state: NarrationState = FRESH;
  private readonly listeners = new Set<() => void>();
  private page: NarrationPage | null = null;
  private speed = 1;
  /** What the student last asked for; it carries over to the next page. */
  private intent: "play" | "pause" | "stop" = "stop";
  /** Every start, pause and page change takes a new number, so late events from an old one are ignored. */
  private run = 0;
  private audio: HTMLAudioElement | null = null;
  private utterance: SpeechSynthesisUtterance | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private delay = 0;
  private waitingForText = false;

  constructor(private readonly loadUrl: (slideId: string) => Promise<string | null> = getStudentPageAudioUrl) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getState = () => this.state;

  /** True from the moment the student asks to play until they pause or stop, across pages. */
  get wantsToPlay() {
    return this.intent === "play";
  }

  /** True while the device voice (not a recording) is the one talking. */
  get speaking() {
    return this.utterance !== null;
  }

  private set(patch: Partial<NarrationState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  /** Give the page to read, and its text once it is known. A new `key` starts a new page. */
  update(page: NarrationPage) {
    if (page.key !== this.page?.key) {
      this.halt();
      this.dropAudio();
      this.page = page;
      if (this.intent === "play") {
        // The student was listening: the new page starts by itself.
        this.set({ ...FRESH, status: "loading" });
        this.timer = setTimeout(() => this.start(), this.delay);
      } else {
        this.intent = "stop";
        this.set(FRESH);
      }
      this.delay = 0;
      return;
    }
    this.page = page;
    if (this.waitingForText && page.sentences !== null) this.start();
  }

  setSpeed(speed: number) {
    if (speed === this.speed) return;
    this.speed = speed;
    if (this.audio) this.audio.playbackRate = speed;
    if (this.utterance) {
      // A voice keeps the speed it started with: say the sentence again at the new one.
      const sentence = this.state.sentence;
      this.halt();
      this.speakFrom(sentence);
    }
  }

  play() {
    if (this.state.status === "playing" || this.state.status === "loading") return;
    this.intent = "play";
    this.start();
  }

  pause() {
    if (this.state.status !== "playing" && this.state.status !== "loading") return;
    this.intent = "pause";
    this.halt();
    this.set({ status: "paused" });
  }

  toggle() {
    if (this.state.status === "playing" || this.state.status === "loading") this.pause();
    else this.play();
  }

  /** Stops and goes back to the start of the page. */
  stop() {
    this.intent = "stop";
    this.halt();
    if (this.audio) this.audio.currentTime = 0;
    this.set({ status: "idle", sentence: 0, time: this.state.time ? { ...this.state.time, at: 0 } : null });
  }

  /** Back or forward: 10 seconds of a recording, or one sentence of the device voice. */
  seek(direction: -1 | 1): boolean {
    if (this.audio) {
      const total = Number.isFinite(this.audio.duration) ? this.audio.duration : 0;
      const target = this.audio.currentTime + direction * SEEK_SECONDS;
      this.audio.currentTime = Math.max(0, total ? Math.min(total, target) : target);
      this.set({ time: { at: this.audio.currentTime, total } });
      return true;
    }
    const count = this.page?.sentences?.length ?? 0;
    if (!count || this.usesRecording()) return false;
    const next = Math.min(count - 1, Math.max(0, this.state.sentence + direction));
    if (this.utterance) {
      this.halt();
      this.speakFrom(next);
    } else {
      this.set({ sentence: next });
    }
    return true;
  }

  /** Keep playing on the page that is about to open, after `delay` ms (time for its heading to be read). */
  keepPlaying(delay = 0) {
    this.intent = "play";
    this.delay = delay;
  }

  /** Silence everything and forget the page. The narrator can be used again afterwards. */
  dispose() {
    this.halt();
    this.dropAudio();
    this.intent = "stop";
    this.page = null;
    this.state = FRESH;
  }

  private usesRecording() {
    return Boolean(this.page?.recorded && this.page.slideId && !this.state.recordingFailed);
  }

  private start() {
    clearTimeout(this.timer);
    this.waitingForText = false;
    const page = this.page;
    if (!page) return;
    if (this.usesRecording() && page.slideId) {
      this.playRecording(page.slideId);
      return;
    }
    if (page.sentences === null) {
      this.waitingForText = true;
      this.set({ status: "loading" });
      return;
    }
    if (!page.sentences.length || !canSpeak()) {
      // Nothing can be read aloud. After a failed recording that is an error; otherwise the page says so itself.
      this.intent = "stop";
      this.set({ status: this.state.recordingFailed ? "error" : "idle" });
      return;
    }
    this.speakFrom(this.state.sentence);
  }

  private playRecording(slideId: string) {
    const run = ++this.run;
    const failed = () => {
      if (run === this.run) this.recordingUnplayable();
    };
    if (this.audio) {
      this.set({ status: "playing" });
      this.audio.play().catch(failed);
      return;
    }
    this.set({ status: "loading" });
    this.loadUrl(slideId)
      .then((url) => {
        if (run !== this.run) return undefined;
        if (!url) throw new Error("no recording");
        const element = new Audio(url);
        element.preload = "auto";
        element.playbackRate = this.speed;
        this.audio = element;
        const current = () => this.audio === element;
        const tick = () => {
          if (!current()) return;
          this.set({
            time: { at: element.currentTime, total: Number.isFinite(element.duration) ? element.duration : 0 },
          });
        };
        element.addEventListener("playing", () => {
          if (current() && this.intent === "play") this.set({ status: "playing" });
        });
        element.addEventListener("timeupdate", tick);
        element.addEventListener("durationchange", tick);
        element.addEventListener("ended", () => {
          if (current()) this.finish();
        });
        element.addEventListener("error", () => {
          if (current()) this.recordingUnplayable();
        });
        return element.play();
      })
      .catch(failed);
  }

  private recordingUnplayable() {
    this.run += 1;
    this.dropAudio();
    this.set({ recordingFailed: true, time: null, sentence: 0 });
    this.start();
  }

  private speakFrom(index: number) {
    const sentences = this.page?.sentences ?? [];
    if (index >= sentences.length) {
      this.finish();
      return;
    }
    const run = ++this.run;
    const utterance = new SpeechSynthesisUtterance(sentences[index]);
    const voice = voiceFor(this.page?.language ?? "en-US");
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang ?? this.page?.language ?? "en-US";
    utterance.rate = this.speed;
    utterance.onend = () => {
      if (run === this.run) this.speakFrom(index + 1);
    };
    utterance.onerror = (event) => {
      if (run !== this.run) return;
      this.run += 1;
      this.utterance = null;
      // Something else silenced the voice (Ctrl stops all speech in LearnAble): that is a pause.
      const silenced = event.error === "interrupted" || event.error === "canceled";
      this.intent = silenced ? "pause" : "stop";
      this.set({ status: silenced ? "paused" : "error" });
    };
    // Held here until it ends: some browsers drop the events of an utterance nothing refers to.
    this.utterance = utterance;
    this.set({ status: "playing", sentence: index });
    speechSynthesis.speak(utterance);
  }

  private finish() {
    this.run += 1;
    this.utterance = null;
    if (this.onEnded()) {
      // The next page is opening; `update` starts it.
      this.set({ status: "loading" });
      return;
    }
    this.intent = "stop";
    if (this.audio) this.audio.currentTime = 0;
    this.set({ status: "idle", sentence: 0, time: this.state.time ? { ...this.state.time, at: 0 } : null });
  }

  /** Silences whatever is playing without touching the position. */
  private halt() {
    this.run += 1;
    clearTimeout(this.timer);
    this.waitingForText = false;
    this.audio?.pause();
    if (this.utterance) {
      this.utterance = null;
      if (canSpeak()) speechSynthesis.cancel();
    }
  }

  private dropAudio() {
    const element = this.audio;
    if (!element) return;
    this.audio = null;
    element.pause();
    element.removeAttribute("src");
  }
}
