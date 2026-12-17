import { forwardRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { AudioLines, Mic, MicOff, Send } from "lucide-react";
import { vi } from "@/shared/strings/vi";
import { cn } from "@/shared/ui/cn";
import { Button } from "@/shared/ui/primitives/button";
import { ACTION, READING } from "@/features/assistant/ui";

const t = vi.assistant;
const ui = t.conversationUi;

/** Turn-based speech to text that fills the box; the student checks it, then sends. */
export type Dictation = {
  listening: boolean;
  start: (onText: (text: string) => void) => void;
  stop: () => void;
};

type Props = {
  /** Defaults to "Your question"; the answer step calls it a follow-up. */
  label?: string;
  pending: boolean;
  /** False until a course is chosen: there is nothing to ask about yet. */
  enabled: boolean;
  onSend: (question: string) => void;
  /** Left out when the browser cannot recognise speech. */
  dictation?: Dictation;
  /** Opens the voice view. */
  onVoice: () => void;
  /** Set when this browser has no voice at all: the Voice button says why it does nothing. */
  voiceUnavailable?: string | null;
};

/**
 * One box: the question, then Dictate, Voice and Send inside it.
 * Enter sends, Shift+Enter starts a new line. Focus stays in the field.
 *
 * Send is never greyed out: a faded button is hard to see and does not say
 * why it does nothing. Pressing it with nothing to send says so in words.
 */
export const ChatComposer = forwardRef<HTMLTextAreaElement, Props>(function ChatComposer(
  { label = t.inputLabel, pending, enabled, onSend, dictation, onVoice, voiceUnavailable = null },
  ref,
) {
  const [value, setValue] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const send = () => {
    // The answer is still coming; the page already says so.
    if (pending) return;
    if (!enabled) return setProblem(t.chooseCourseFirst);
    if (!value.trim()) return setProblem(t.emptyQuestion);
    setProblem(null);
    dictation?.stop();
    onSend(value.trim());
    setValue("");
  };
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    send();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Leave Enter alone while an input method is composing Vietnamese text.
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    send();
  };
  const toggleDictation = () => {
    if (!dictation) return;
    if (dictation.listening) return dictation.stop();
    if (!enabled) return setProblem(t.chooseCourseFirst);
    setProblem(null);
    dictation.start((text) =>
      setValue((current) => (current.trim() ? `${current.trimEnd()} ${text}` : text)),
    );
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2">
      <label htmlFor="assistant-input" className="px-1 text-lg font-bold">
        {label}
      </label>
      {/* The box carries the focus ring for the field inside it. */}
      <div
        className={cn(
          "flex flex-col gap-2 rounded-2xl border-2 border-foreground bg-background p-3",
          "focus-within:outline-4 focus-within:outline-offset-2 focus-within:outline-ring",
          problem && "border-destructive",
        )}
      >
        <textarea
          id="assistant-input"
          ref={ref}
          rows={2}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            if (problem) setProblem(null);
          }}
          onKeyDown={onKeyDown}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? "assistant-input-problem assistant-input-hint" : "assistant-input-hint"}
          className={cn(
            "max-h-[40dvh] min-h-14 w-full resize-none bg-transparent px-2 py-1 text-foreground outline-none [field-sizing:content]",
            READING,
          )}
        />
        <div className="flex flex-wrap items-center justify-end gap-2">
          {dictation ? (
            <Button
              type="button"
              variant={dictation.listening ? "default" : "ghost"}
              size="icon-exam"
              aria-label={dictation.listening ? ui.dictateStop : ui.dictate}
              aria-pressed={dictation.listening}
              title={dictation.listening ? ui.dictateStop : ui.dictate}
              onClick={toggleDictation}
            >
              {dictation.listening ? <MicOff aria-hidden /> : <Mic aria-hidden />}
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline-strong"
            size="exam"
            className={ACTION}
            onClick={onVoice}
            disabled={voiceUnavailable !== null}
            aria-describedby={voiceUnavailable !== null ? "assistant-voice-unavailable" : undefined}
            aria-keyshortcuts="Control+Shift+M"
          >
            <AudioLines aria-hidden />
            {ui.voice}
          </Button>
          <Button type="submit" size="exam" className={ACTION}>
            <Send aria-hidden />
            {t.send}
          </Button>
        </div>
      </div>
      {/* The bottom key bar shows Enter on screen; screen readers hear it here. */}
      <p id="assistant-input-hint" className="sr-only">
        {t.composerHint}
      </p>
      {voiceUnavailable !== null ? (
        <p id="assistant-voice-unavailable" className="px-1 text-base text-muted-foreground">
          {voiceUnavailable}
        </p>
      ) : null}
      {problem ? (
        <p id="assistant-input-problem" role="alert" className="px-1 text-lg font-bold text-destructive">
          {problem}
        </p>
      ) : null}
    </form>
  );
});
