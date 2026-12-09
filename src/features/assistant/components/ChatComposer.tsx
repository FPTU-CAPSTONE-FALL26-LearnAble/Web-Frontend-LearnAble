import { forwardRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Send } from "lucide-react";
import { vi } from "@/shared/strings/vi";
import { Button } from "@/shared/ui/primitives/button";
import { Checkbox } from "@/shared/ui/primitives/checkbox";
import { Label } from "@/shared/ui/primitives/label";
import { ACTION, FIELD, READING } from "@/features/assistant/ui";

const t = vi.assistant;

type Props = {
  /** Defaults to "Your question"; the answer step calls it a follow-up. */
  label?: string;
  pending: boolean;
  /** False until a course is chosen: there is nothing to ask about yet. */
  enabled: boolean;
  /** `searchWeb` is true when the student allowed a web search for missing sources. */
  onSend: (question: string, searchWeb: boolean) => void;
};

/**
 * Enter sends, Shift+Enter starts a new line. Focus stays in the field.
 *
 * Send is never greyed out: a faded button is hard to see and does not say
 * why it does nothing. Pressing it with nothing to send says so in words.
 */
export const ChatComposer = forwardRef<HTMLTextAreaElement, Props>(function ChatComposer(
  { label = t.inputLabel, pending, enabled, onSend },
  ref,
) {
  const [value, setValue] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  // Off by default: the course materials come first, and the web only when the student allows it.
  const [searchWeb, setSearchWeb] = useState(false);

  const send = () => {
    // The answer is still coming; the page already says so.
    if (pending) return;
    if (!enabled) return setProblem(t.chooseCourseFirst);
    if (!value.trim()) return setProblem(t.emptyQuestion);
    setProblem(null);
    onSend(value.trim(), searchWeb);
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

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <label htmlFor="assistant-input" className="text-xl font-bold">
        {label}
      </label>
      <textarea
        id="assistant-input"
        ref={ref}
        rows={3}
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          if (problem) setProblem(null);
        }}
        onKeyDown={onKeyDown}
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? "assistant-input-problem assistant-input-hint" : "assistant-input-hint"}
        className={`${FIELD} ${READING}`}
      />
      {/* The bottom key bar shows Enter on screen; screen readers hear it here. */}
      <p id="assistant-input-hint" className="sr-only">
        {t.composerHint}
      </p>
      {problem ? (
        <p id="assistant-input-problem" role="alert" className="text-lg font-bold text-destructive">
          {problem}
        </p>
      ) : null}
      <div className="flex min-h-11 items-center gap-3">
        <Checkbox
          id="assistant-search-web"
          checked={searchWeb}
          onCheckedChange={(checked) => setSearchWeb(checked === true)}
          aria-describedby="assistant-search-web-hint"
        />
        <Label htmlFor="assistant-search-web" size="exam" className="min-h-11 cursor-pointer">
          {t.searchWebLabel}
        </Label>
      </div>
      <p id="assistant-search-web-hint" className="text-lg">
        {t.searchWebHint}
      </p>
      <Button type="submit" size="exam" className={`${ACTION} self-start`}>
        <Send aria-hidden />
        {t.send}
      </Button>
    </form>
  );
});
