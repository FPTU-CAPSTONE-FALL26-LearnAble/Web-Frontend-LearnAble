import { ArrowLeft, ArrowRight, FlaskConical, History } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { dateLocale } from "@/shared/strings/catalog";
import { vi } from "@/shared/strings/vi";
import { cn } from "@/shared/ui/cn";
import { ApiFailure } from "@/api/client";
import { flowErrorKind, type PracticePaper } from "./contract";
import { usePracticeProgress, useStartPracticeAttempt } from "./hooks";
import { KeyBadge, shortcut } from "@/lib/a11y/pageShortcuts";

export { KeyBadge };
import { practicePaths, useSelfPacedScope } from "./scope";

const t = vi.practice.selfPaced;

/** The large action of a student page: at least 56 px tall, with a visible focus ring. */
export const ACTION =
  "inline-flex min-h-14 items-center justify-center gap-3 rounded-md border-4 border-foreground px-6 text-xl font-extrabold underline-offset-4 hover:underline focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-ring aria-disabled:cursor-not-allowed aria-disabled:opacity-70 disabled:cursor-not-allowed disabled:opacity-60";
export const PRIMARY = "bg-primary text-primary-foreground";
export const SECONDARY = "bg-background text-foreground";

export const FIELD =
  "min-h-14 w-full rounded-lg border-2 border-foreground bg-background px-4 py-2 text-xl text-foreground focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-ring";

export const formatDate = (value: string) =>
  new Date(value).toLocaleString(dateLocale(), { dateStyle: "medium", timeStyle: "short" });

/** Shown wherever demo data is on screen, so it is never mistaken for the student's record. */
export function DemoNotice() {
  const { gateway } = useSelfPacedScope();
  if (gateway?.source !== "demo") return null;
  return (
    <p className="flex items-start gap-3 rounded-lg border-4 border-dashed border-foreground p-4 text-lg font-bold">
      <FlaskConical aria-hidden className="mt-1 size-6 shrink-0" />
      <span>{t.demoNotice}</span>
    </p>
  );
}

/** A screen of the self-paced flow reached while the flow has no data source. */
export function SelfPacedUnavailable() {
  return (
    <div className="flex flex-col items-start gap-6 text-lg">
      <h1 tabIndex={-1} className="text-5xl font-extrabold tracking-tight md:text-7xl">
        {t.unavailableTitle}
      </h1>
      <p className="max-w-prose text-xl">{t.unavailableBody}</p>
      <Link to={practicePaths.catalog} className={cn(ACTION, SECONDARY)}>
        {vi.practice.title}
      </Link>
    </div>
  );
}

/**
 * Why something did not load, in words that tell the cases apart: it does not
 * exist, the student may not see it, or loading failed. Only a failed load can
 * be tried again.
 */
export function FlowError({
  error,
  messages,
  onRetry,
  children,
}: {
  error: unknown;
  messages: Record<"not-found" | "forbidden" | "failed", string>;
  onRetry: () => void;
  children?: ReactNode;
}) {
  const kind = flowErrorKind(error);
  const shown = kind === "not-found" || kind === "forbidden" ? kind : "failed";
  return (
    <div
      role="alert"
      data-error={shown}
      className={cn(
        "flex flex-col items-start gap-4 rounded-lg border-4 p-5",
        shown === "failed" ? "border-destructive" : "border-foreground",
      )}
    >
      <p className={cn("text-xl font-bold", shown === "failed" && "text-destructive")}>{messages[shown]}</p>
      {shown === "failed" && error instanceof ApiFailure && error.serverMessage ? (
        <p>{t.serverSaid(error.serverMessage)}</p>
      ) : null}
      {shown === "failed" ? (
        <button type="button" onClick={onRetry} className={cn(ACTION, SECONDARY)}>
          {vi.common.retry}
        </button>
      ) : null}
      {children}
    </div>
  );
}

/** One action per line, full width, text on the left: ↓ moves down the screen exactly as it moves through the list. */
const ROW = "w-full justify-start text-left";

/**
 * What the student may do with a paper, as the server allows, always in the
 * same order and one per line: continue the attempt in progress or start one
 * (first time or again), open the history, go back. Continue, History and
 * Back are links: they read. Start and Try again are buttons: they create an
 * attempt, once, only when chosen.
 *
 * `numbered` gives each action a number key, on a page that has no numbered
 * list of its own.
 */
export function PaperActions({
  paper,
  describedBy,
  numbered = false,
  back,
}: {
  paper: PracticePaper | undefined;
  describedBy?: string;
  numbered?: boolean;
  back?: { to: string; label: string };
}) {
  const { start, state } = useStartPracticeAttempt(paper?.practiceId ?? "");
  const progress = usePracticeProgress(paper?.practiceId ?? "").data;
  const opening = state.phase === "opening";
  const activeAttemptId = paper ? (paper.activeAttemptId ?? (state.phase === "active-exists" ? state.attemptId : null)) : null;
  const attempted = (progress?.totalAttempts ?? 0) > 0;
  const hasHistory = paper !== undefined && (attempted || activeAttemptId !== null);
  const blocked = paper && !activeAttemptId && !paper.canStart ? paper.startBlockingReason : null;
  let count = 0;
  const key = () => (numbered ? ++count : null);
  const badge = (value: number | null) => (value === null ? null : <KeyBadge value={value} />);

  const primary = activeAttemptId ? key() : paper?.canStart ? key() : null;
  const historyKey = hasHistory ? key() : null;
  const backKey = back ? key() : null;

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-3">
        {paper && activeAttemptId ? (
          <li>
            <Link
              to={practicePaths.attempt(activeAttemptId)}
              aria-describedby={describedBy}
              className={cn(ACTION, PRIMARY, ROW)}
              {...shortcut(primary)}
            >
              {badge(primary)}
              {t.continueAttempt}
              <ArrowRight aria-hidden className="ms-auto size-6" strokeWidth={3} />
            </Link>
          </li>
        ) : paper?.canStart ? (
          <li>
            {/* Not `disabled` while opening: the button keeps focus, and a second press does nothing. */}
            <button
              type="button"
              onClick={() => void start()}
              aria-disabled={opening}
              aria-describedby={describedBy}
              className={cn(ACTION, PRIMARY, ROW)}
              {...shortcut(primary)}
            >
              {badge(primary)}
              {opening ? t.opening : attempted ? t.tryAgain : t.start}
              {opening ? null : <ArrowRight aria-hidden className="ms-auto size-6" strokeWidth={3} />}
            </button>
          </li>
        ) : null}
        {paper && hasHistory ? (
          <li>
            <Link
              to={practicePaths.history(paper.practiceId)}
              aria-describedby={describedBy}
              className={cn(ACTION, SECONDARY, ROW)}
              {...shortcut(historyKey)}
            >
              {badge(historyKey)}
              <History aria-hidden className="size-6" />
              {t.history}
            </Link>
          </li>
        ) : null}
        {back ? (
          <li>
            <Link to={back.to} className={cn(ACTION, SECONDARY, ROW)} {...shortcut(backKey)}>
              {badge(backKey)}
              <ArrowLeft aria-hidden className="size-6" />
              {back.label}
            </Link>
          </li>
        ) : null}
      </ul>
      <p role="status" className="sr-only">
        {opening ? t.openingStatus : ""}
      </p>
      {blocked ? <p className="font-bold">{t.blocked[blocked] ?? t.blocked.ACCESS_NOT_ALLOWED}</p> : null}
      {state.phase === "failed" ? (
        <p role="alert" className="font-bold text-destructive">
          {state.reason ? t.startRefused(state.reason) : t.startFailed}
        </p>
      ) : null}
      {state.phase === "active-exists" ? (
        <p role="alert" className="font-bold">
          {t.activeExists}
        </p>
      ) : null}
    </div>
  );
}

/** Previous and next page, with the place said in words. Nothing is drawn for a single page. */
export function Pager({
  page,
  pageSize,
  totalItems,
  onChange,
}: {
  page: number;
  pageSize: number;
  totalItems: number;
  onChange: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (pages <= 1) return null;
  return (
    <nav aria-label={t.pagination} className="flex flex-col gap-3">
      <p role="status" className="text-xl font-bold">
        {t.page(page, pages)}
      </p>
      <button
        type="button"
        disabled={page >= pages}
        onClick={() => onChange(page + 1)}
        aria-keyshortcuts="N"
        className={cn(ACTION, SECONDARY, ROW)}
      >
        <KeyBadge value="N" />
        {t.nextPage}
      </button>
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        aria-keyshortcuts="P"
        className={cn(ACTION, SECONDARY, ROW)}
      >
        <KeyBadge value="P" />
        {t.previousPage}
      </button>
    </nav>
  );
}

/** The facts of a paper, as the server sent them. */
export function PaperFacts({ paper }: { paper: PracticePaper }) {
  const progress = usePracticeProgress(paper.practiceId).data;
  const facts = [
    t.questions(paper.questionCount),
    t.marks(paper.totalMarks),
    paper.durationMinutes !== null ? t.timed(paper.durationMinutes) : t.untimed,
    // The count is the server's; until it arrives nothing is said about attempts.
    progress ? t.attemptsDone(progress.submittedAttempts) : null,
  ].filter((fact): fact is string => fact !== null);
  return (
    <ul aria-label={t.paperFacts} className="flex flex-wrap gap-x-6 gap-y-2">
      {facts.map((fact) => (
        <li key={fact}>{fact}</li>
      ))}
    </ul>
  );
}

/** The Backend sends the subject's code, not its name. */
export const subjectLine = (paper: PracticePaper) => paper.subjectCode;
