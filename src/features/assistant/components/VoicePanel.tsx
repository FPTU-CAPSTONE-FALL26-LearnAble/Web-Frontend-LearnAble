import { Ear, Loader, Mic, MicOff, Square, TriangleAlert, Volume2 } from "lucide-react";
import { vi } from "@/shared/strings/vi";
import { cn } from "@/shared/ui/cn";
import { Button } from "@/shared/ui/primitives/button";
import { ASSISTANT_SHORTCUTS } from "@/features/assistant/hooks/useAssistantShortcuts";
import { TARGET } from "@/features/assistant/ui";

const t = vi.assistant.voice;

export type VoiceState = "idle" | "listening" | "waiting" | "speaking" | "error";

const STATE: Record<VoiceState, { Icon: typeof Mic; className: string }> = {
  idle: { Icon: Mic, className: "border-border" },
  listening: { Icon: Ear, className: "border-foreground bg-accent" },
  waiting: { Icon: Loader, className: "border-foreground" },
  speaking: { Icon: Volume2, className: "border-success-border bg-success text-success-foreground" },
  error: { Icon: TriangleAlert, className: "border-destructive text-destructive" },
};

type Props = {
  state: VoiceState;
  error: string | null;
  transcript: string | null;
  onToggleListening: () => void;
  onStopAll: () => void;
  /** Live voice holds the microphone; turn-based listening waits until it ends. */
  liveActive?: boolean;
};

/** Voice mode: speak a question, hear the answer. State is always shown in large words. */
export function VoicePanel({
  state,
  error,
  transcript,
  onToggleListening,
  onStopAll,
  liveActive = false,
}: Props) {
  const { Icon, className } = STATE[state];
  const listening = state === "listening";
  const busy = liveActive || (state !== "idle" && state !== "error");
  return (
    <section aria-label={t.panelLabel} className="flex flex-col gap-4">
      <div className={cn("flex items-center justify-center gap-3 rounded-xl border-2 p-4", className)}>
        <Icon
          aria-hidden
          className={cn("size-8 shrink-0", state === "waiting" && "motion-safe:animate-spin")}
        />
        <p className="text-2xl font-semibold">{state === "error" && error ? error : t.state[state]}</p>
      </div>

      {transcript ? (
        <p className="rounded-xl border border-border p-4 text-lg">
          <span className="font-semibold">{t.transcript}: </span>
          {transcript}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button
          className={TARGET}
          onClick={onToggleListening}
          aria-keyshortcuts="Control+Space"
          disabled={state === "waiting" || liveActive}
        >
          {listening ? <MicOff aria-hidden /> : <Mic aria-hidden />}
          {listening ? t.stopListening : t.start}
          <kbd className="font-mono text-sm">{ASSISTANT_SHORTCUTS.talk}</kbd>
        </Button>
        <Button
          variant="secondary"
          className={TARGET}
          onClick={onStopAll}
          disabled={!busy}
          aria-keyshortcuts="Escape"
        >
          <Square aria-hidden />
          {t.stopAll}
          <kbd className="font-mono text-sm">{ASSISTANT_SHORTCUTS.stop}</kbd>
        </Button>
      </div>

    </section>
  );
}
