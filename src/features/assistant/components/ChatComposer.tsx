import { forwardRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowUp, AudioLines, Mic, SlidersHorizontal, Square } from "lucide-react";
import { vi } from "@/shared/strings/vi";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupTextarea } from "@/shared/ui/primitives/input-group";
import { Label } from "@/shared/ui/primitives/label";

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
  /** Left out when the browser cannot recognise speech: Dictate then stays, greyed out, with the reason. */
  dictation?: Dictation;
  /** Starts Call mode. Given, its button stands in for Send while the box is empty. */
  onCallMode?: () => void;
  /** Opens the Options dialog, from a button inside the box. */
  onOptions?: () => void;
};

/**
 * One box: the question, then Dictate and Send inside it. While nothing is typed, Call mode
 * takes Send's place, as there is nothing to send yet; typing brings Send back.
 * Enter sends, Shift+Enter starts a new line. Focus stays in the field.
 *
 * Send is never greyed out: a faded button is hard to see and does not say
 * why it does nothing. Pressing it with nothing to send says so in words.
 */
export const ChatComposer = forwardRef<HTMLTextAreaElement, Props>(function ChatComposer(
  { label = t.inputLabel, pending, enabled, onSend, dictation, onCallMode, onOptions },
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
    <form onSubmit={onSubmit} className="flex w-full flex-col gap-2">
      <Label htmlFor="assistant-input" className="sr-only">
        {label}
      </Label>
      <InputGroup>
        <InputGroupTextarea
          id="assistant-input"
          ref={ref}
          rows={1}
          value={value}
          placeholder={ui.placeholder}
          onChange={(event) => {
            setValue(event.target.value);
            if (problem) setProblem(null);
          }}
          onKeyDown={onKeyDown}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? "assistant-input-problem assistant-input-hint" : "assistant-input-hint"}
          className="max-h-[40dvh] min-h-12 [field-sizing:content]"
        />
        <InputGroupAddon align="block-end">
          {onOptions ? (
            <InputGroupButton size="sm" variant="ghost" aria-haspopup="dialog" onClick={onOptions}>
              <SlidersHorizontal aria-hidden />
              {ui.options}
            </InputGroupButton>
          ) : null}
          {dictation ? (
            <InputGroupButton
              size="icon-sm"
              variant="ghost"
              className="ms-auto"
              aria-label={dictation.listening ? ui.dictateStop : ui.dictate}
              aria-pressed={dictation.listening}
              title={dictation.listening ? ui.dictateStop : ui.dictate}
              onClick={toggleDictation}
            >
              {/* Listening: a stop square, as on a recorder. */}
              {dictation.listening ? <Square aria-hidden className="fill-current" /> : <Mic aria-hidden />}
            </InputGroupButton>
          ) : (
            <InputGroupButton
              size="icon-sm"
              variant="ghost"
              className="ms-auto"
              aria-label={ui.dictate}
              disabled
              aria-describedby="assistant-dictate-unavailable"
            >
              <Mic aria-hidden />
            </InputGroupButton>
          )}
          {/* Nothing typed: Call mode stands where Send goes. While dictating, Send is back:
              like any Send it is never greyed out, and with nothing typed it says so in words. */}
          {onCallMode && !value.trim() && !dictation?.listening ? (
            <InputGroupButton
              size="icon-sm"
              variant="default"
              aria-label={t.call.open}
              title={t.call.open}
              aria-keyshortcuts="Control+Shift+M"
              onClick={onCallMode}
            >
              <AudioLines aria-hidden />
            </InputGroupButton>
          ) : (
          <InputGroupButton
            type="submit"
            size="icon-sm"
            variant="default"
            aria-label={t.send}
            title={t.send}
          >
            <ArrowUp aria-hidden />
          </InputGroupButton>
          )}
        </InputGroupAddon>
      </InputGroup>
      {/* The bottom key bar shows Enter on screen; screen readers hear it here. */}
      <p id="assistant-input-hint" className="sr-only">
        {t.composerHint}
      </p>
      {!dictation ? (
        <p id="assistant-dictate-unavailable" className="px-4 text-xs text-muted-foreground">
          {ui.dictateUnsupported}
        </p>
      ) : null}
      {problem ? (
        <p id="assistant-input-problem" role="alert" className="px-4 text-sm font-medium text-destructive">
          {problem}
        </p>
      ) : null}
    </form>
  );
});
