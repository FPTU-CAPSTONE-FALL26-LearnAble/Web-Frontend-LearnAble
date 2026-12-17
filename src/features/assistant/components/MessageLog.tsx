import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bot, ChevronRight, Square, TriangleAlert, User, Volume2 } from "lucide-react";
import type { AssistantMessage } from "@/api/learningAssistant";
import { vi } from "@/shared/strings/vi";
import { announce } from "@/shared/a11y/announcer";
import { cn } from "@/shared/ui/cn";
import { Button } from "@/shared/ui/primitives/button";
import { ACTION, READING } from "@/features/assistant/ui";

const t = vi.assistant;

/** The heading of the newest answer; a shortcut moves focus here. */
export const LATEST_ANSWER_ID = "assistant-latest-answer";

const FOCUS = "focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-ring";

/**
 * Sources sit behind one closed disclosure, so the answer itself is what a
 * low-vision student sees first. Its summary still says how many there are.
 */
function Sources({ message }: { message: AssistantMessage }) {
  if (message.sources.length === 0) {
    // An answer without sources is marked in words and with an icon, never colour alone.
    return (
      <p className="flex items-start gap-3 rounded-lg border-2 border-warning-foreground bg-warning p-4 text-lg text-warning-foreground">
        <TriangleAlert aria-hidden className="mt-1 size-6 shrink-0" />
        {t.noSources}
      </p>
    );
  }
  return (
    <details className="group rounded-lg border-2 border-border">
      <summary
        className={cn(
          "flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-lg px-4 text-lg font-bold hover:bg-muted [&::-webkit-details-marker]:hidden",
          FOCUS,
        )}
      >
        <ChevronRight aria-hidden className="size-6 shrink-0 transition-transform group-open:rotate-90 motion-reduce:transition-none" />
        {t.groundedIn(message.sources.length)}
      </summary>
      <ol aria-label={t.sources} className="list-decimal px-4 pb-3 ps-10 text-lg">
        {message.sources.map((source) => {
          const title = source.title ?? t.untitledSource;
          const where = [
            source.pageNumber !== null ? t.sourcePage(source.pageNumber) : null,
            source.slideNumber !== null ? t.sourceSlide(source.slideNumber) : null,
          ]
            .filter(Boolean)
            .join(", ");
          return (
            <li key={source.key} className="py-1">
              {source.url ? (
                <a
                  href={source.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className={cn("inline-flex min-h-11 items-center font-semibold underline underline-offset-4", FOCUS)}
                >
                  {title}
                  <span className="sr-only"> ({t.opensInNewTab})</span>
                </a>
              ) : (
                <span className="font-semibold">{title}</span>
              )}
              {where ? <span> — {where}</span> : null}
            </li>
          );
        })}
      </ol>
    </details>
  );
}

type Props = {
  messages: AssistantMessage[];
  /** A question that is waiting for its answer. */
  pendingQuestion: string | null;
  /** Shown in place of the conversation before the first question. */
  emptyText: string;
  /** The answer being read aloud in voice mode, marked "Reading aloud". */
  playingId: string | null;
  /** Renders the actions (copy, read aloud) under one answer. */
  renderActions?: (message: AssistantMessage) => ReactNode;
  /** While true, an inline placeholder shows the search time and a Stop button. */
  waiting?: boolean;
  onStop?: () => void;
  /** A failed question, shown inline with a Retry button. */
  failure?: { message: string; onRetry: () => void } | null;
};

const MESSAGE = "[data-message]";

/** ↑ ↓ Home End move between messages while a message (not a control in it) has focus. */
function moveBetweenMessages(event: React.KeyboardEvent<HTMLDivElement>) {
  if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
  const target = event.target as HTMLElement;
  if (!target.matches(`${MESSAGE}, ${MESSAGE} h3`)) return;
  const all = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(MESSAGE));
  const index = all.indexOf(target.closest<HTMLElement>(MESSAGE)!);
  const next =
    event.key === "ArrowDown"
      ? all[index + 1]
      : event.key === "ArrowUp"
        ? all[index - 1]
        : event.key === "Home"
          ? all[0]
          : event.key === "End"
            ? all.at(-1)
            : undefined;
  if (!next) return;
  event.preventDefault();
  next.focus();
}

/** "You" or "Assistant" on screen; the rest of the heading is for screen readers. */
function Label({ isUser, suffix }: { isUser: boolean; suffix: string }) {
  const Icon = isUser ? User : Bot;
  return (
    <>
      <Icon aria-hidden className="size-6 shrink-0" />
      {isUser ? t.you : t.bot}
      <span className="sr-only">{suffix}</span>
    </>
  );
}

const QUESTION = "ms-auto w-fit max-w-[80%] rounded-2xl bg-secondary p-4 text-secondary-foreground";
const ANSWER = "w-full text-foreground";
const HEADING = "flex items-center gap-2 text-lg font-bold";

/**
 * The conversation, built for reading with a screen reader's heading keys:
 * every question and answer is a numbered heading, and the answer heading says
 * how many sources follow. On screen each heading is just "You" or "Assistant".
 *
 * The log itself is not a live region. A new answer is spoken once, through
 * the page's single announcement channel, so nothing is read twice and the
 * student's own question is not read back.
 */
export function MessageLog({
  messages,
  pendingQuestion,
  emptyText,
  playingId,
  renderActions,
  waiting = false,
  onStop,
  failure = null,
}: Props) {
  const end = useRef<HTMLDivElement>(null);
  const count = messages.length + (pendingQuestion ? 1 : 0);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!waiting) return;
    const started = Date.now();
    const timer = setInterval(() => {
      const seconds = Math.round((Date.now() - started) / 1000);
      setElapsed(seconds);
      // A long silence sounds like a frozen page; confirm every ten seconds that it is not.
      if (seconds > 0 && seconds % 10 === 0) announce(t.stillSearching(seconds));
    }, 1000);
    return () => {
      clearInterval(timer);
      setElapsed(0);
    };
  }, [waiting]);
  useEffect(() => {
    // Shows the newest message without moving keyboard focus.
    end.current?.scrollIntoView?.({ block: "nearest" });
  }, [count]);

  const answers = messages.filter((message) => message.role === "assistant").length;
  const questions = messages.length - answers;
  let questionIndex = 0;
  let answerIndex = 0;
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- arrow keys between messages
    <div
      role="log"
      aria-live="off"
      aria-label={t.chatLogLabel}
      className="mx-auto flex w-full max-w-3xl flex-col gap-6"
      onKeyDown={moveBetweenMessages}
    >
      {count === 0 ? (
        // The greeting of an empty conversation: large, centred, right above the question box.
        <p className="py-6 text-center text-3xl font-bold tracking-tight md:text-4xl">
          {emptyText}
        </p>
      ) : null}
      {messages.map((message) => {
        const isUser = message.role === "user";
        const index = isUser ? ++questionIndex : ++answerIndex;
        const playing = playingId === message.messageId;
        const latest = !isUser && index === answers;
        const headingId = `message-${message.messageId}`;
        return (
          <article
            key={message.messageId}
            data-message
            aria-labelledby={latest ? LATEST_ANSWER_ID : headingId}
            // Reached with the "latest answer" shortcut, then ↑ ↓ — not a tab stop of its own.
            tabIndex={-1}
            className={cn("flex flex-col gap-3", FOCUS, isUser ? QUESTION : ANSWER)}
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <h3
                id={latest ? LATEST_ANSWER_ID : headingId}
                tabIndex={latest ? -1 : undefined}
                className={cn(HEADING, FOCUS)}
              >
                <Label
                  isUser={isUser}
                  suffix={isUser ? t.questionSuffix(index) : t.answerSuffix(index, message.sources.length)}
                />
              </h3>
              {playing ? (
                <p className="flex items-center gap-2 text-lg font-bold">
                  <Volume2 aria-hidden className="size-6 shrink-0" />
                  {t.readingAloud}
                </p>
              ) : null}
            </div>
            <p className={cn("whitespace-pre-wrap", READING)}>{message.text}</p>
            {!isUser ? (
              <>
                {message.limitations.length > 0 ? (
                  <div className="text-lg">
                    <h4 className="font-bold">{t.limitations}</h4>
                    <ul className="mt-1 list-disc ps-6">
                      {message.limitations.map((limitation, i) => (
                        <li key={i}>{limitation}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <Sources message={message} />
                {renderActions ? renderActions(message) : null}
              </>
            ) : null}
          </article>
        );
      })}
      {pendingQuestion ? (
        <article
          data-message
          tabIndex={-1}
          aria-labelledby="message-pending"
          className={cn("flex flex-col gap-3", FOCUS, QUESTION)}
        >
          <h3 id="message-pending" className={HEADING}>
            <Label isUser suffix={t.questionSuffix(questions + 1)} />
          </h3>
          <p className={cn("whitespace-pre-wrap", READING)}>{pendingQuestion}</p>
        </article>
      ) : null}
      {waiting ? (
        <div className="flex flex-wrap items-center gap-4 rounded-2xl border-2 border-border p-4">
          <p className="text-xl font-bold motion-safe:animate-pulse">
            {t.searching} <span className="font-mono tabular-nums">{t.elapsed(elapsed)}</span>
          </p>
          {onStop ? (
            <Button variant="outline-strong" size="exam" className={ACTION} onClick={onStop}>
              <Square aria-hidden />
              {t.stop}
            </Button>
          ) : null}
        </div>
      ) : null}
      {failure ? (
        <div role="alert" className="flex flex-wrap items-center gap-4 rounded-2xl border-2 border-destructive p-4">
          <p className="text-xl font-bold text-destructive">{failure.message}</p>
          <Button variant="outline-strong" size="exam" className={ACTION} onClick={failure.onRetry}>
            {t.retry}
          </Button>
        </div>
      ) : null}
      <div ref={end} />
    </div>
  );
}
