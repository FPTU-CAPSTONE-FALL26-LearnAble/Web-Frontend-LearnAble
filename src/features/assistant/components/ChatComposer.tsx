import { forwardRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Send } from "lucide-react";
import { vi } from "@/shared/strings/vi";
import { Button } from "@/shared/ui/primitives/button";
import { ACTION, FIELD, READING } from "@/features/assistant/ui";
import { isPublicSearchTopic } from "@/features/assistant/webTopic";

const t = vi.assistant;

type Props = {
  /** Defaults to "Your question"; the answer step calls it a follow-up. */
  label?: string;
  pending: boolean;
  /** False until a course is chosen: there is nothing to ask about yet. */
  enabled: boolean;
  /** `webTopic` is the public topic to search the web for, when the student typed one. */
  onSend: (question: string, webTopic?: string) => void;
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
  const [topic, setTopic] = useState("");
  const [topicProblem, setTopicProblem] = useState<string | null>(null);

  const send = () => {
    // The answer is still coming; the page already says so.
    if (pending) return;
    if (!enabled) return setProblem(t.chooseCourseFirst);
    if (!value.trim()) return setProblem(t.emptyQuestion);
    // The Backend refuses the whole question when the topic is not plain public keywords.
    if (topic.trim() && !isPublicSearchTopic(topic)) return setTopicProblem(t.webTopicInvalid);
    setProblem(null);
    onSend(value.trim(), topic.trim() || undefined);
    setValue("");
    setTopic("");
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
      <label htmlFor="assistant-web-topic" className="text-xl font-bold">
        {t.webTopicLabel}
      </label>
      <input
        id="assistant-web-topic"
        type="text"
        maxLength={240}
        autoComplete="off"
        value={topic}
        onChange={(event) => {
          setTopic(event.target.value);
          if (topicProblem) setTopicProblem(null);
        }}
        aria-invalid={topicProblem ? true : undefined}
        aria-describedby={
          topicProblem ? "assistant-web-topic-problem assistant-web-topic-hint" : "assistant-web-topic-hint"
        }
        className={`${FIELD} ${READING}`}
      />
      <p id="assistant-web-topic-hint" className="text-lg">
        {t.webTopicHint}
      </p>
      {topicProblem ? (
        <p id="assistant-web-topic-problem" role="alert" className="text-lg font-bold text-destructive">
          {topicProblem}
        </p>
      ) : null}
      <Button type="submit" size="exam" className={`${ACTION} self-start`}>
        <Send aria-hidden />
        {t.send}
      </Button>
    </form>
  );
});
