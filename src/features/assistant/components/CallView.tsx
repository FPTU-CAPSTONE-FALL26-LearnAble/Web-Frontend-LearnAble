import { useEffect, useRef, useState, type Ref } from "react";
import {
  AudioLines,
  BookOpen,
  Captions,
  Mic,
  MicOff,
  Pause,
  Play,
  SlidersHorizontal,
  TriangleAlert,
  X,
} from "lucide-react";
import { vi } from "@/shared/strings/vi";
import { cn } from "@/shared/ui/cn";
import type { VoiceDiagnostic } from "@/features/assistant/hooks/realtimeBridge";

const t = vi.assistant.call;

export type CallPhase =
  "connecting" | "listening" | "thinking" | "speaking" | "held" | "error";
export type CallTurn = { question: string; answer?: string };

type Props = {
  courseName: string | null;
  phase: CallPhase;
  muted: boolean;
  /** What was said in this call, oldest first. */
  turns: CallTurn[];
  captions: boolean;
  onCaptionsChange: (on: boolean) => void;
  onToggleMute: () => void;
  onToggleHold: () => void;
  onEnd: () => void;
  onOptions: () => void;
  error: string | null;
  onRetry: () => void;
  playbackBlocked?: boolean;
  onResumeAudio?: () => void;
  diagnostics?: VoiceDiagnostic[];
  /** Live loudness, 0–1, that moves the glow. Without it the glow follows the phase. */
  getLevel?: () => number;
  /**
   * Live voice: the words of the current answer as the voice says them, as its transcript
   * arrives. Empty until the first words; undefined shows the knowledge-base answer instead.
   */
  answerCaption?: string;
  /** Focus lands here when the call opens, so Esc and Tab start from the call controls. */
  endRef?: Ref<HTMLButtonElement>;
};

const GLOW: Record<CallPhase, string> = {
  connecting:
    "motion-safe:animate-[call-pulse_1.4s_ease-in-out_infinite] opacity-50",
  listening:
    "motion-safe:animate-[call-listen_1.6s_ease-in-out_infinite] opacity-80",
  thinking:
    "motion-safe:animate-[call-pulse_2.4s_ease-in-out_infinite] opacity-70",
  speaking:
    "motion-safe:animate-[call-breathe_3.2s_ease-in-out_infinite] opacity-100",
  held: "opacity-20 grayscale",
  error: "hidden",
};

function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Call time that stops while connecting, on hold, or failed. */
function useCallTimer(running: boolean) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [running]);
  return seconds;
}

function CallButton({
  label,
  visibleLabel,
  pressed,
  danger,
  onClick,
  buttonRef,
  shortcut,
  children,
}: {
  label: string;
  visibleLabel: string;
  pressed?: boolean;
  danger?: boolean;
  onClick: () => void;
  buttonRef?: Ref<HTMLButtonElement>;
  shortcut?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2">
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-pressed={pressed}
        aria-keyshortcuts={shortcut}
        onClick={onClick}
        className={cn(
          "grid size-16 place-items-center rounded-full outline-none transition-colors focus-visible:ring-4 focus-visible:ring-ring md:size-[72px] [&_svg]:size-7",
          danger
            ? "bg-destructive text-[#ffffff] hover:bg-destructive/90"
            : pressed
              ? "bg-background text-foreground"
              : "bg-background/15 text-background hover:bg-background/25",
        )}
      >
        {children}
      </button>
      <span aria-hidden className="text-sm text-background/90">
        {visibleLabel}
      </span>
    </div>
  );
}

/**
 * Voice as a call: it takes the whole chat box. There is no conversation list,
 * because a call stays in one conversation and one course; ending it returns to
 * that conversation with what was said written in.
 */
export function CallView({
  courseName,
  phase,
  muted,
  turns,
  captions,
  onCaptionsChange,
  onToggleMute,
  onToggleHold,
  onEnd,
  onOptions,
  error,
  onRetry,
  playbackBlocked,
  onResumeAudio,
  diagnostics = [],
  getLevel,
  answerCaption,
  endRef,
}: Props) {
  const held = phase === "held";
  const seconds = useCallTimer(
    phase !== "connecting" && !held && phase !== "error",
  );

  // With live loudness the glow rises and falls with the voices instead of a fixed rhythm.
  const glow = useRef<HTMLDivElement>(null);
  const metered =
    !!getLevel &&
    (phase === "listening" || phase === "speaking" || phase === "thinking");
  useEffect(() => {
    if (
      !metered ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    )
      return;
    let frame = 0;
    let level = 0;
    const tick = () => {
      // Ignore room noise, then ease towards the reading: quicker up than down, so the
      // halo swells gently with a voice instead of flickering with every syllable.
      const target = Math.max(0, getLevel!() - 0.1) / 0.9;
      level += (target - level) * (target > level ? 0.08 : 0.03);
      glow.current?.style.setProperty("--call-level", level.toFixed(3));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [getLevel, metered]);

  const current = turns.at(-1);
  const answerText = answerCaption ?? current?.answer;
  // Without a transcript of the voice, the written answer is the knowledge-base text it is
  // reading from, so say so while it speaks rather than imply the words are live.
  const readingWritten = answerCaption === undefined && !!current?.answer && phase === "speaking";
  const earlier = turns.at(-2);
  const quiet = phase === "connecting" || held || phase === "error";
  const bigKey =
    phase === "error" ? "connecting" : muted && !quiet ? "muted" : phase;
  const status =
    phase === "error"
      ? null
      : muted && !quiet
        ? t.status.muted
        : t.status[phase];
  const showTranscript = captions && !quiet && !!current;

  // Keep the newest words in view while the answer grows, unless the student scrolled up to reread.
  const scrollBox = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const followCaptions = () => {
    const box = scrollBox.current;
    if (box) following.current = box.scrollHeight - box.scrollTop - box.clientHeight < 48;
  };
  // A new question starts following again.
  useEffect(() => {
    following.current = true;
  }, [current?.question]);
  useEffect(() => {
    const box = scrollBox.current;
    if (box && showTranscript && following.current) box.scrollTop = box.scrollHeight;
  }, [showTranscript, answerText, current?.question]);
  const bigHint =
    phase === "connecting"
      ? t.hint.connecting
      : held
        ? t.hint.held
        : muted
          ? t.hint.muted
          : courseName
            ? t.hint.ask(courseName)
            : null;

  return (
    <section
      aria-labelledby="assistant-call-title"
      className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-foreground text-background"
    >
      <div
        ref={glow}
        aria-hidden
        className={cn(
          "pointer-events-none absolute -bottom-48 left-1/2 h-[26rem] w-[min(1500px,180%)] -translate-x-1/2 rounded-[50%] blur-[34px] transition-opacity duration-500 [transform-origin:50%_100%]",
          metered
            ? "[transform:scaleY(calc(0.9+var(--call-level,0)*0.25))]"
            : GLOW[phase],
          muted && !quiet && "opacity-40",
        )}
        style={{
          background:
            "radial-gradient(ellipse at 50% 40%, #176eb4 0%, color-mix(in oklab, #176eb4 75%, #ffffff) 22%, color-mix(in oklab, #176eb4 55%, transparent) 50%, transparent 72%)",
        }}
      />

      <header className="relative flex h-16 shrink-0 items-center gap-3 px-4">
        <p className="flex min-w-0 items-center gap-2 text-sm text-background/75">
          <BookOpen aria-hidden className="size-4 shrink-0" />
          <span className="truncate">{courseName}</span>
        </p>
        <h2
          id="assistant-call-title"
          className="flex items-center gap-2 text-lg font-medium md:absolute md:left-1/2 md:-translate-x-1/2 md:text-xl"
        >
          <AudioLines aria-hidden className="size-5" />
          {t.live}
          <span
            aria-label={t.timer(clock(seconds))}
            className="text-base font-normal tabular-nums text-background/75"
          >
            {clock(seconds)}
          </span>
        </h2>
        <div className="ms-auto flex gap-2">
          <button
            type="button"
            aria-pressed={captions}
            onClick={() => onCaptionsChange(!captions)}
            className={cn(
              "flex h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium outline-none focus-visible:ring-4 focus-visible:ring-ring",
              captions
                ? "bg-background text-foreground"
                : "bg-background/15 text-background hover:bg-background/25",
            )}
          >
            <Captions aria-hidden className="size-5" />
            <span className="max-sm:sr-only">{t.captions}</span>
          </button>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={onOptions}
            className="flex h-11 items-center gap-2 rounded-lg bg-background/15 px-3 text-sm font-medium outline-none hover:bg-background/25 focus-visible:ring-4 focus-visible:ring-ring"
          >
            <SlidersHorizontal aria-hidden className="size-5" />
            <span className="max-sm:sr-only">{t.options}</span>
          </button>
        </div>
      </header>

      {/* my-auto centres short content but, unlike justify-center, never clips the top of long captions. */}
      <div
        ref={scrollBox}
        onScroll={followCaptions}
        className="relative mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col overflow-y-auto px-6 py-4 md:px-10"
      >
        {phase === "error" ? (
          <div
            role="alert"
            className="my-auto flex flex-col items-center gap-4 text-center"
          >
            <TriangleAlert aria-hidden className="size-10" />
            <h3 className="text-3xl font-medium">{t.failedTitle}</h3>
            <p className="max-w-lg text-lg text-background/80">{error}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={onRetry}
                className="h-11 rounded-lg bg-background px-4 font-medium text-foreground outline-none focus-visible:ring-4 focus-visible:ring-ring"
              >
                {t.tryAgain}
              </button>
              <button
                type="button"
                onClick={onEnd}
                className="h-11 rounded-lg bg-background/15 px-4 font-medium outline-none hover:bg-background/25 focus-visible:ring-4 focus-visible:ring-ring"
              >
                {t.backToChat}
              </button>
            </div>
            {diagnostics.length ? (
              <details className="w-full max-w-lg text-start text-sm">
                <summary className="min-h-11 cursor-pointer py-3 font-medium">
                  {vi.assistant.voice.live.diagnostics}
                </summary>
                <p className="text-background/80">
                  {vi.assistant.voice.live.diagnosticsHint}
                </p>
                <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap rounded-lg bg-background/10 p-3">
                  {diagnostics
                    .map(
                      (entry) =>
                        `${entry.at} ${entry.event}${entry.detail ? ` · ${entry.detail}` : ""}`,
                    )
                    .join("\n")}
                </pre>
              </details>
            ) : null}
          </div>
        ) : showTranscript ? (
          <div className="my-auto flex flex-col gap-6">
            {earlier ? (
              <div className="flex flex-col gap-1 text-base text-background/55">
                <p>
                  {t.you} · {earlier.question}
                </p>
                {earlier.answer ? (
                  <p className="line-clamp-2">
                    {t.assistant} · {earlier.answer}
                  </p>
                ) : null}
              </div>
            ) : null}
            <div className="flex flex-col gap-1">
              <p className="text-sm text-background/70">{t.you}</p>
              <p className="text-lg leading-snug text-background/90 md:text-xl">
                {current!.question}
              </p>
            </div>
            {answerText || current!.answer || phase === "thinking" ? (
              <div className="flex flex-col gap-1">
                <p className="flex items-center gap-2 text-sm text-background/70">
                  {t.assistant}
                  {readingWritten ? (
                    <span className="flex items-center gap-1.5 rounded-full bg-background/15 px-2.5 py-0.5 text-sm font-medium text-background">
                      <AudioLines aria-hidden className="size-4" />
                      {t.big.speaking}
                    </span>
                  ) : null}
                </p>
                <p
                  className={cn(
                    "text-xl font-medium leading-snug md:text-2xl",
                    !answerText && "text-background/55",
                  )}
                >
                  {answerText || (phase === "thinking" ? t.status.thinking : "…")}
                </p>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="my-auto flex flex-col items-center gap-3 text-center">
            <p className="text-4xl font-medium tracking-tight md:text-5xl">
              {t.big[bigKey]}
            </p>
            {bigHint ? (
              <p className="max-w-lg text-lg text-background/75">{bigHint}</p>
            ) : null}
          </div>
        )}
      </div>

      <footer className="relative flex shrink-0 flex-col items-center gap-4 px-4 pt-2 pb-5">
        {playbackBlocked ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-center gap-3 text-sm"
          >
            <p>{vi.assistant.voice.live.playbackBlocked}</p>
            <button
              type="button"
              onClick={onResumeAudio}
              className="h-11 rounded-lg bg-background px-4 font-medium text-foreground outline-none focus-visible:ring-4 focus-visible:ring-ring"
            >
              {vi.assistant.voice.live.resumeAudio}
            </button>
          </div>
        ) : null}
        {/* The one live region of the call: each change of state is said once, in words. */}
        {/* Said by screen readers every time, but only shown when the big state word is not
            already on screen above, so held or muted is not written out three times. */}
        <p
          role="status"
          className={cn(
            "min-h-6 text-base text-background/90",
            !showTranscript && "sr-only",
          )}
        >
          {status}
        </p>
        <div className="flex gap-8 md:gap-14">
          {phase !== "error" ? (
            <>
              <CallButton
                label={t.muteLabel}
                visibleLabel={muted ? t.unmute : t.mute}
                pressed={muted}
                onClick={onToggleMute}
                shortcut="Control+Space"
              >
                {muted ? <MicOff aria-hidden /> : <Mic aria-hidden />}
              </CallButton>
              <CallButton
                label={held ? t.resume : t.hold}
                visibleLabel={held ? t.resume : t.hold}
                onClick={onToggleHold}
              >
                {held ? <Play aria-hidden /> : <Pause aria-hidden />}
              </CallButton>
            </>
          ) : null}
          <CallButton
            label={t.endLabel}
            visibleLabel={t.end}
            danger
            onClick={onEnd}
            buttonRef={endRef}
            shortcut="Escape"
          >
            <X aria-hidden />
          </CallButton>
        </div>
        <p className="text-center text-xs text-background/60">{t.keysHint}</p>
      </footer>
    </section>
  );
}
