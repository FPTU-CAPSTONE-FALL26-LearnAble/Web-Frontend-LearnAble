import { useEffect, useState, type ReactNode } from "react";
import { AudioLines, ChevronRight, Mic, Square, TriangleAlert, Volume2 } from "lucide-react";
import type { AssistantMessage } from "@/api/learningAssistant";
import { vi } from "@/shared/strings/vi";
import { announce } from "@/shared/a11y/announcer";
import {
  Alert,
  AlertAction,
  AlertDescription,
} from "@/shared/ui/primitives/alert";
import { Bubble, BubbleContent } from "@/shared/ui/primitives/bubble";
import { Button } from "@/shared/ui/primitives/button";
import { Empty, EmptyHeader, EmptyTitle } from "@/shared/ui/primitives/empty";
import {
  Message,
  MessageContent,
  MessageFooter,
} from "@/shared/ui/primitives/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/shared/ui/primitives/message-scroller";
import { Spinner } from "@/shared/ui/primitives/spinner";

const t = vi.assistant;

/** The heading of the newest answer; a shortcut moves focus here. */
export const LATEST_ANSWER_ID = "assistant-latest-answer";

/**
 * Sources sit behind one closed disclosure, so the answer itself is what is
 * seen first. Its summary still says how many there are.
 */
function Sources({ message }: { message: AssistantMessage }) {
  if (message.sources.length === 0) {
    // An answer without sources is marked in words and with an icon, never colour alone.
    return (
      <Alert>
        <TriangleAlert aria-hidden />
        <AlertDescription>{t.noSources}</AlertDescription>
      </Alert>
    );
  }
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none items-center gap-1 text-muted-foreground [&::-webkit-details-marker]:hidden">
        <ChevronRight
          aria-hidden
          className="size-4 transition-transform group-open:rotate-90 motion-reduce:transition-none"
        />
        {t.groundedIn(message.sources.length)}
      </summary>
      <ol
        aria-label={t.sources}
        className="mt-1 flex list-decimal flex-col gap-1 ps-8"
      >
        {message.sources.map((source) => {
          const title = source.title ?? t.untitledSource;
          const where = [
            source.pageNumber !== null ? t.sourcePage(source.pageNumber) : null,
            source.slideNumber !== null
              ? t.sourceSlide(source.slideNumber)
              : null,
          ]
            .filter(Boolean)
            .join(", ");
          return (
            <li key={source.key}>
              {source.url ? (
                <a
                  href={source.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="underline underline-offset-4"
                >
                  {title}
                  <span className="sr-only"> ({t.opensInNewTab})</span>
                </a>
              ) : (
                <span className="font-medium">{title}</span>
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
  /** Renders the actions (copy, simpler explanation) under one answer. */
  renderActions?: (message: AssistantMessage) => ReactNode;
  /** While true, an inline placeholder shows the search time and a Stop button. */
  waiting?: boolean;
  onStop?: () => void;
  /** A failed question, shown inline with a Retry button. */
  failure?: { message: string; onRetry: () => void } | null;
  /** Answers given in a voice call; their questions are marked "Spoken". */
  spokenAnswers?: ReadonlySet<string>;
  /** A "Voice call" divider goes above the question of each call's first answer, keyed by that answer. */
  callDividers?: ReadonlyMap<string, string>;
};

const MESSAGE = "[data-message]";

/** ↑ ↓ Home End move between messages while a message (not a control in it) has focus. */
function moveBetweenMessages(event: React.KeyboardEvent<HTMLDivElement>) {
  if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
  const target = event.target as HTMLElement;
  if (!target.matches(`${MESSAGE}, ${MESSAGE} h3`)) return;
  const all = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>(MESSAGE),
  );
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

/**
 * "You" or "Assistant" and the number, for screen readers only: on screen the
 * side and the bubble say who is speaking. When the "latest answer" shortcut
 * focuses it, the message around it shows the focus ring.
 */
function Heading({
  id,
  isUser,
  suffix,
  focusable,
}: {
  id: string;
  isUser: boolean;
  suffix: string;
  focusable?: boolean;
}) {
  return (
    <h3 id={id} tabIndex={focusable ? -1 : undefined} className="sr-only">
      {isUser ? t.you : t.bot}
      {suffix}
    </h3>
  );
}

/** The column every message sits in, as wide as the question box. */
const COLUMN = "mx-auto w-full max-w-3xl px-4";
/** A focused message, or its focused heading, is outlined. */
const FOCUS =
  "rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50 has-[h3:focus-visible]:ring-3 has-[h3:focus-visible]:ring-ring/50";

/**
 * One message in the column. The wrapper, not the Message primitive, is the
 * article that ↑ ↓ and the "latest answer" shortcut move to.
 */
function Row({
  headingId,
  align,
  children,
}: {
  headingId?: string;
  align: "start" | "end";
  children: ReactNode;
}) {
  return (
    <div className={COLUMN}>
      {headingId ? (
        <div
          data-message
          role="article"
          aria-labelledby={headingId}
          tabIndex={-1}
          className={FOCUS}
        >
          <Message align={align}>{children}</Message>
        </div>
      ) : (
        <Message align={align}>{children}</Message>
      )}
    </div>
  );
}

/**
 * The conversation, built from the shadcn Message, Bubble and MessageScroller
 * components. It is still built for reading with a screen reader's heading
 * keys: every question and answer is a numbered heading, and the answer
 * heading says how many sources follow.
 *
 * The log is not a live region. A new answer is spoken once, through the
 * page's single announcement channel, so nothing is read twice and the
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
  spokenAnswers,
  callDividers,
}: Props) {
  const count = messages.length + (pendingQuestion ? 1 : 0);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!waiting) return;
    const started = Date.now();
    const timer = setInterval(() => {
      const seconds = Math.round((Date.now() - started) / 1000);
      setElapsed(seconds);
      // A long silence sounds like a frozen page; confirm every ten seconds that it is not.
      if (seconds > 0 && seconds % 10 === 0)
        announce(t.stillSearching(seconds));
    }, 1000);
    return () => {
      clearInterval(timer);
      setElapsed(0);
    };
  }, [waiting]);

  const empty = count === 0 && !waiting && !failure;
  const answers = messages.filter(
    (message) => message.role === "assistant",
  ).length;
  const questions = messages.length - answers;
  let questionIndex = 0;
  let answerIndex = 0;
  return (
    <MessageScrollerProvider autoScroll>
      {/* Empty, it is only as tall as its greeting; with messages it fills its parent and scrolls. */}
      <MessageScroller>
        <MessageScrollerViewport aria-label={t.chatLogLabel}>
          <MessageScrollerContent
            role="log"
            aria-live="off"
            aria-label={t.chatLogLabel}
            onKeyDown={moveBetweenMessages}
          >
            {empty ? (
              <Empty>
                <EmptyHeader className="max-w-2xl">
                  <EmptyTitle>
                    <p className="text-3xl font-normal tracking-tight">
                      {emptyText}
                    </p>
                  </EmptyTitle>
                </EmptyHeader>
              </Empty>
            ) : null}
            {messages.map((message, position) => {
              const isUser = message.role === "user";
              const next = messages[position + 1];
              const answeredBy = isUser && next?.role === "assistant" ? next.messageId : null;
              const spoken = !!answeredBy && !!spokenAnswers?.has(answeredBy);
              const divider = answeredBy ? callDividers?.get(answeredBy) : undefined;
              const index = isUser ? ++questionIndex : ++answerIndex;
              const playing = playingId === message.messageId;
              const latest = !isUser && index === answers;
              const headingId = latest
                ? LATEST_ANSWER_ID
                : `message-${message.messageId}`;
              return (
                <MessageScrollerItem
                  key={message.messageId}
                  messageId={message.messageId}
                  scrollAnchor={isUser}
                >
                  {divider ? (
                    <div
                      role="separator"
                      aria-label={divider}
                      className="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 py-2 text-sm text-muted-foreground"
                    >
                      <span aria-hidden className="h-px flex-1 bg-border" />
                      <span aria-hidden className="flex items-center gap-1.5">
                        <AudioLines className="size-4" />
                        {divider}
                      </span>
                      <span aria-hidden className="h-px flex-1 bg-border" />
                    </div>
                  ) : null}
                  {/* Reached with the "latest answer" shortcut, then ↑ ↓ — not a tab stop of its own. */}
                  <Row headingId={headingId} align={isUser ? "end" : "start"}>
                    <MessageContent>
                      <Heading
                        id={headingId}
                        isUser={isUser}
                        focusable={latest}
                        suffix={
                          isUser
                            ? t.questionSuffix(index)
                            : t.answerSuffix(index, message.sources.length)
                        }
                      />
                      <Bubble
                        variant={isUser ? "muted" : "ghost"}
                        align={isUser ? "end" : "start"}
                      >
                        <BubbleContent className="whitespace-pre-wrap">
                          {message.text}
                        </BubbleContent>
                      </Bubble>
                      {!isUser ? (
                        <>
                          {message.limitations.length > 0 ? (
                            <div className="text-sm">
                              <h4 className="font-medium">{t.limitations}</h4>
                              <ul className="mt-1 list-disc ps-6">
                                {message.limitations.map((limitation, i) => (
                                  <li key={i}>{limitation}</li>
                                ))}
                              </ul>
                            </div>
                          ) : null}
                          <Sources message={message} />
                        </>
                      ) : null}
                      {spoken ? (
                        <MessageFooter>
                          <p className="flex items-center gap-1 text-muted-foreground">
                            <Mic aria-hidden className="size-3.5" />
                            {t.call.spoken}
                          </p>
                        </MessageFooter>
                      ) : null}
                      {playing ? (
                        <MessageFooter>
                          <p className="flex items-center gap-1">
                            <Volume2 aria-hidden className="size-4" />
                            {t.readingAloud}
                          </p>
                        </MessageFooter>
                      ) : null}
                      {!isUser && renderActions ? renderActions(message) : null}
                    </MessageContent>
                  </Row>
                </MessageScrollerItem>
              );
            })}
            {pendingQuestion ? (
              <MessageScrollerItem messageId="pending" scrollAnchor>
                <Row headingId="message-pending" align="end">
                  <MessageContent>
                    <Heading
                      id="message-pending"
                      isUser
                      suffix={t.questionSuffix(questions + 1)}
                    />
                    <Bubble variant="muted" align="end">
                      <BubbleContent className="whitespace-pre-wrap">
                        {pendingQuestion}
                      </BubbleContent>
                    </Bubble>
                  </MessageContent>
                </Row>
              </MessageScrollerItem>
            ) : null}
            {waiting ? (
              <MessageScrollerItem messageId="waiting">
                <Row align="start">
                  <MessageContent>
                    <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                      <Spinner
                        aria-hidden
                        role={undefined}
                        aria-label={undefined}
                      />
                      <p>
                        {t.searching}{" "}
                        <span className="tabular-nums">
                          {t.elapsed(elapsed)}
                        </span>
                      </p>
                      {onStop ? (
                        <Button variant="outline" size="sm" onClick={onStop}>
                          <Square aria-hidden data-icon="inline-start" />
                          {t.stop}
                        </Button>
                      ) : null}
                    </div>
                  </MessageContent>
                </Row>
              </MessageScrollerItem>
            ) : null}
            {failure ? (
              <MessageScrollerItem messageId="failure">
                <div className={COLUMN}>
                  <Alert variant="destructive" role="alert">
                    <TriangleAlert aria-hidden />
                    <AlertDescription>{failure.message}</AlertDescription>
                    <AlertAction>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={failure.onRetry}
                      >
                        {t.retry}
                      </Button>
                    </AlertAction>
                  </Alert>
                </div>
              </MessageScrollerItem>
            ) : null}
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton />
      </MessageScroller>
    </MessageScrollerProvider>
  );
}
