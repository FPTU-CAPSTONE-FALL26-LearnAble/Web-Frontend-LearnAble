import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Headphones,
  Play,
  RotateCcw,
  Square,
  Volume2,
} from "lucide-react";
import { create } from "zustand";
import {
  continueSpeaking,
  playCue,
  speak,
  stopSpeaking,
  useFeedbackStore,
  useSpeechStore,
  type Cue,
} from "@/lib/a11y/feedback";
import { vi } from "@/shared/strings/vi";
import { cn } from "@/shared/ui/cn";
import { Dialog as DialogPrimitive } from "radix-ui";

const t = vi.audioGuide;

/** Whether the guide is open; shared by the header button and the G key. */
export const useAudioGuideStore = create<{
  open: boolean;
  setOpen: (open: boolean) => void;
}>((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}));

export type GuideArea = "public" | "student";
type StepId = "welcome" | "changePage" | "move" | "sounds" | "speech" | "keys";
const STEPS: StepId[] = [
  "welcome",
  "changePage",
  "move",
  "sounds",
  "speech",
  "keys",
];
const CUES: Cue[] = ["press", "done", "move", "cancel", "error"];

const copyOf = (step: StepId, area: GuideArea) =>
  step === "changePage"
    ? area === "public"
      ? t.steps.changePagePublic
      : t.steps.changePageStudent
    : t.steps[step];

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/** Always spoken, whatever "Read confirmations aloud" is set to: the guide is how a student learns to turn it on. */
const say = (text: string) => speak(text, { force: true, interrupt: true });

/** The header button that opens the guide. */
export function AudioGuideButton({ className }: { className?: string }) {
  const setOpen = useAudioGuideStore((state) => state.setOpen);
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-keyshortcuts="G"
      aria-describedby="audio-guide-hint"
      // The guide speaks for itself as it opens.
      data-feedback="self"
      className={cn(
        "inline-flex min-h-12 items-center gap-2 rounded-md border-2 border-foreground px-4 text-lg font-bold hover:bg-foreground hover:text-background",
        className,
      )}
    >
      <Headphones aria-hidden className="size-6" strokeWidth={2.5} />
      {t.open}
      <kbd
        aria-hidden
        className="rounded border-2 border-current px-1.5 font-mono text-base"
      >
        G
      </kbd>
      <span id="audio-guide-hint" className="sr-only">
        {t.openHint}
      </span>
    </button>
  );
}

/**
 * A spoken, step-by-step guide to using LearnAble without seeing the screen:
 * how to change page, how to move on a page, what each sound means, and how to
 * turn spoken confirmations on. Each step is read aloud as it opens, and shown
 * in large type with its place in the guide for students who see a little.
 *
 * Space or → next · ← previous · R again · S stop, then continue, speaking · Ctrl stop speaking ·
 * Esc close · 1–5 play a sound ·
 * T turn spoken confirmations on or off. G opens it from any page.
 */
export function AudioGuide({ area }: { area: GuideArea }) {
  const { open, setOpen } = useAudioGuideStore();
  const [index, setIndex] = useState(0);
  const speech = useFeedbackStore((state) => state.speak);
  /** Stopped part way: S, or the same button, picks it up again from that word. */
  const stopped = useSpeechStore((state) => state.status === "stopped");
  const setSpeech = useFeedbackStore((state) => state.setSpeak);
  const body = useRef<HTMLDivElement>(null);
  const step = STEPS[index];
  const copy = copyOf(step, area);
  const last = index === STEPS.length - 1;

  // G opens the guide from anywhere, but never while typing or over another dialog.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        isTyping(event.target)
      )
        return;
      if (event.key?.toLowerCase() !== "g") return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]'))
        return;
      event.preventDefault();
      setOpen(true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setOpen]);

  // Each step reads itself aloud when it opens.
  useEffect(() => {
    if (!open) return;
    playCue("move", true);
    say(`${t.progress(index + 1, STEPS.length)}. ${copy.title}. ${copy.text}`);
  }, [open, index, copy]);

  const close = () => {
    setOpen(false);
    setIndex(0);
    playCue("cancel", true);
    say(t.closed);
  };
  const go = (next: number) => {
    if (next < 0) return;
    if (next >= STEPS.length) return close();
    setIndex(next);
    // Keep the keyboard on the guide, not on a button that may have gone.
    body.current?.focus();
  };
  const demo = (cue: Cue) => {
    playCue(cue, true);
    window.setTimeout(() => say(t.cues[cue as keyof typeof t.cues]), 250);
  };
  const stopOrContinue = () => {
    if (stopped) continueSpeaking();
    else stopSpeaking();
  };
  const toggleSpeech = () => {
    const on = !speech;
    setSpeech(on);
    playCue(on ? "done" : "cancel", true);
    say(on ? t.speechOn : t.speechOff);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    // A button keeps Space and Enter for itself.
    const onButton = event.target instanceof HTMLButtonElement;
    const key = event.key;
    let handled = true;
    if ((key === " " && !onButton) || key === "ArrowRight") go(index + 1);
    else if (key === "ArrowLeft") go(index - 1);
    else if (key?.toLowerCase() === "r") say(`${copy.title}. ${copy.text}`);
    else if (key?.toLowerCase() === "s") stopOrContinue();
    else if (key === "Enter" && last && !onButton) close();
    else if (step === "sounds" && /^[1-5]$/.test(key))
      demo(CUES[Number(key) - 1]);
    else if (step === "speech" && key?.toLowerCase() === "t") toggleSpeech();
    else handled = false;
    if (handled) event.preventDefault();
  };

  const action =
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-md border-2 border-foreground px-4 text-lg font-bold hover:bg-foreground hover:text-background focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-ring";

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(next) => (next ? setOpen(true) : close())}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/70" />
        {/* Its own large-type frame: the shared Dialog is sized for short confirmations. */}
        <DialogPrimitive.Content
          // The guide speaks for itself; the page-wide confirmations stay out of its way.
          data-feedback="self"
          className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border-4 border-foreground bg-background p-6 text-lg text-foreground sm:p-8"
          onOpenAutoFocus={(event) => {
            // Start on the guide itself, so Space moves on instead of pressing a button.
            event.preventDefault();
            body.current?.focus();
          }}
          onKeyDown={onKeyDown}
        >
          <div
            ref={body}
            tabIndex={-1}
            className="flex flex-col gap-5 outline-none"
          >
            <p className="text-xl font-bold">
              {t.progress(index + 1, STEPS.length)}
            </p>
            <div aria-hidden className="flex gap-1.5">
              {STEPS.map((id, i) => (
                <span
                  key={id}
                  className={cn(
                    "h-3 flex-1 rounded-full border-2 border-foreground",
                    i <= index ? "bg-foreground" : "bg-background",
                  )}
                />
              ))}
            </div>
            <DialogPrimitive.Title className="text-3xl font-extrabold tracking-tight">
              {copy.title}
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="text-xl leading-relaxed">
              {copy.text}
            </DialogPrimitive.Description>

            {step === "sounds" ? (
              <ul className="grid gap-2 sm:grid-cols-2">
                {CUES.map((cue, i) => (
                  <li key={cue}>
                    <button
                      type="button"
                      className={cn(action, "w-full justify-start")}
                      onClick={() => demo(cue)}
                    >
                      <Volume2 aria-hidden className="size-6" />
                      {t.playCue(i + 1, t.cues[cue as keyof typeof t.cues])}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}

            {step === "speech" ? (
              <button
                type="button"
                aria-pressed={speech}
                className={cn(
                  action,
                  "self-start",
                  speech && "bg-foreground text-background",
                )}
                onClick={toggleSpeech}
              >
                <kbd
                  aria-hidden
                  className="rounded border-2 border-current px-1.5 font-mono"
                >
                  T
                </kbd>
                {t.toggleSpeech}: {speech ? t.on : t.off}
              </button>
            ) : null}

            <div className="flex flex-wrap gap-3 border-t-2 border-border pt-4">
              {index > 0 ? (
                <button
                  type="button"
                  className={action}
                  onClick={() => go(index - 1)}
                >
                  <ArrowLeft aria-hidden className="size-6" />
                  {t.previous}
                </button>
              ) : null}
              <button
                type="button"
                className={action}
                onClick={() => say(`${copy.title}. ${copy.text}`)}
              >
                <RotateCcw aria-hidden className="size-6" />
                {t.repeat}
              </button>
              <button
                type="button"
                className={action}
                aria-keyshortcuts="S"
                onClick={stopOrContinue}
              >
                {stopped ? (
                  <Play aria-hidden className="size-6" />
                ) : (
                  <Square aria-hidden className="size-6" />
                )}
                {stopped ? t.continue : t.stop}
                <kbd
                  aria-hidden
                  className="rounded border-2 border-current px-1.5 font-mono text-base"
                >
                  S
                </kbd>
              </button>
              <button
                type="button"
                className={cn(action, "ms-auto bg-foreground text-background")}
                onClick={() => go(index + 1)}
              >
                {last ? t.finish : t.next}
                {last ? null : <ArrowRight aria-hidden className="size-6" />}
              </button>
            </div>

            <ul
              aria-label={t.keysLabel}
              className="flex flex-wrap gap-x-5 gap-y-2 text-base"
            >
              {t.keys.map(([key, label]) => (
                <li key={label} className="flex items-center gap-2">
                  <kbd className="rounded-md border-2 border-foreground px-2 font-mono font-bold">
                    {key}
                  </kbd>
                  {label}
                </li>
              ))}
            </ul>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
