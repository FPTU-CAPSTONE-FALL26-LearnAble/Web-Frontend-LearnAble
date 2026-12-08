import { PageKeys } from "@/lib/a11y/PageKeys";
import { KeyBadge, shortcut, useNumberedItems, usePageShortcuts } from "@/lib/a11y/pageShortcuts";
import { dateLocale } from "@/shared/strings/catalog";
import { ArrowRight, CalendarClock, Clock } from "lucide-react";
import { Link } from "react-router";
import { describeError } from "@/app/providers";
import type { PracticeSession } from "@/api/studentPractice";
import { useMyPracticeSessions } from "@/features/practice/api/usePracticeSessions";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { vi } from "@/shared/strings/vi";
import { StatusTag } from "@/features/shared/StatusTag";
import { SelfPacedCatalog } from "@/features/practice/selfPaced/SelfPacedCatalog";
import { useSelfPacedScope } from "@/features/practice/selfPaced/scope";
import { cn } from "@/shared/ui/cn";

const t = vi.practice;

type SessionState = "open" | "upcoming" | "closed";

/** Where a session stands for the student, from its status and its window. */
export function sessionState(session: PracticeSession, now = Date.now()): SessionState {
  const status = session.status ?? "Draft";
  if (status === "Open") return now > Date.parse(session.closesAt) ? "closed" : "open";
  if (status === "Draft" || status === "Scheduled") return "upcoming";
  return "closed";
}

const formatDate = (value: string) =>
  new Date(value).toLocaleString(dateLocale(), { dateStyle: "medium", timeStyle: "short" });

/** Open sessions first, then those about to open, then the closed ones. */
const ORDER: Record<SessionState, number> = { open: 0, upcoming: 1, closed: 2 };

const action =
  "inline-flex min-h-14 items-center justify-center gap-3 rounded-md border-4 border-foreground px-6 text-xl font-extrabold underline-offset-4 hover:underline";

/**
 * SCR-04 (list) — FR-07. Two kinds of practice live here:
 *
 * - Self-paced papers (practice activities), which have no window and no
 *   "closed": the student starts and repeats them at will.
 * - Scheduled sessions a lecturer registered this student for. They keep
 *   their window: open, not open yet, closed.
 *
 * Outside `SelfPacedPracticeProvider` only the scheduled list is drawn.
 */
export function PracticeListRoute() {
  useRouteAnnouncer(t.pageTitle, t.title);
  const selfPaced = useSelfPacedScope().gateway !== null;
  const sessions = useMyPracticeSessions();
  const sorted = [...(sessions.data ?? [])].sort(
    (a, b) => ORDER[sessionState(a)] - ORDER[sessionState(b)] || Date.parse(a.opensAt) - Date.parse(b.opensAt),
  );

  usePageShortcuts();
  const numbered = useNumberedItems();
  return (
    <div className="flex flex-col gap-8 text-lg">
      <header className="flex flex-col gap-3 border-b-4 border-foreground pb-6">
        <h1 tabIndex={-1} className="text-5xl font-extrabold tracking-tight md:text-7xl">
          {t.title}
        </h1>
        <p className="max-w-prose text-xl">{selfPaced ? t.selfPaced.catalogIntro : t.intro}</p>
      </header>

      {selfPaced ? <SelfPacedCatalog /> : null}
      {selfPaced ? (
        <h2 className="border-t-4 border-foreground pt-6 text-3xl font-extrabold tracking-tight">
          {t.selfPaced.scheduledHeading}
        </h2>
      ) : null}
      {selfPaced ? <p className="max-w-prose text-xl">{t.intro}</p> : null}

      {sessions.isPending ? <p role="status">{vi.common.loading}</p> : null}
      {sessions.isError ? (
        <div role="alert" className="flex flex-col items-start gap-4 rounded-lg border-4 border-destructive p-5">
          <p className="font-bold text-destructive">{describeError(sessions.error)}</p>
          <button type="button" onClick={() => void sessions.refetch()} className={action}>
            {vi.common.retry}
          </button>
        </div>
      ) : null}
      {sessions.data && sessions.data.length === 0 ? (
        <p className="rounded-lg border-2 border-border bg-muted p-6 text-xl">{t.empty}</p>
      ) : null}

      {sorted.length ? (
        <ul aria-label={t.sessionsLabel} className="flex flex-col gap-5">
          {sorted.map((session, index) => (
            <li key={session.sessionId}>
              {/* The numbers belong to the practice papers above when the page has them. */}
              <SessionCard session={session} number={!selfPaced && index < 9 ? index + 1 : null} />
            </li>
          ))}
        </ul>
      ) : null}
      {selfPaced ? null : <PageKeys keys={[]} navigation={numbered ? [["1–9", vi.app.keys.chooseItem]] : []} />}
    </div>
  );
}

function SessionCard({ session, number }: { session: PracticeSession; number: number | null }) {
  const state = sessionState(session);
  const name = session.name?.trim() || t.untitled;
  const headingId = `practice-${session.sessionId}`;
  return (
    <article
      aria-labelledby={headingId}
      className={cn(
        "flex flex-col gap-5 rounded-lg border-2 bg-muted p-6",
        state === "open" ? "border-foreground" : "border-border",
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <p>
          <StatusTag tone={state === "open" ? "attention" : state === "upcoming" ? "info" : "neutral"}>
            {t.status[state]}
          </StatusTag>
        </p>
        <SessionHeading id={headingId}>{name}</SessionHeading>
        <p className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <span className="flex items-center gap-2">
            <Clock aria-hidden className="size-5 shrink-0" />
            {t.duration(session.durationMinutes)}
          </span>
          <span className="flex items-center gap-2">
            <CalendarClock aria-hidden className="size-5 shrink-0" />
            {t.window(formatDate(session.opensAt), formatDate(session.closesAt))}
          </span>
        </p>
      </div>
      <div>
        {state === "open" ? (
          <Link
            to={`/practice/${encodeURIComponent(session.sessionId)}`}
            aria-describedby={headingId}
            className={cn(action, "w-full justify-start bg-primary text-primary-foreground")}
            {...shortcut(number)}
          >
            {number !== null ? <KeyBadge value={number} /> : null}
            {t.startOrContinue}
            <ArrowRight aria-hidden className="size-6" strokeWidth={3} />
          </Link>
        ) : state === "upcoming" ? (
          <p className="text-xl font-bold">{t.opensLater(formatDate(session.opensAt))}</p>
        ) : session.releasedAt ? (
          <Link
            to={`/practice/${encodeURIComponent(session.sessionId)}/result`}
            aria-describedby={headingId}
            className={cn(action, "w-full justify-start bg-background text-foreground")}
            {...shortcut(number)}
          >
            {number !== null ? <KeyBadge value={number} /> : null}
            {t.viewResult}
          </Link>
        ) : (
          <p className="text-xl font-bold">{t.resultPending}</p>
        )}
      </div>
    </article>
  );
}

/** One level below the "Scheduled practice sessions" heading when the page has both sections. */
function SessionHeading({ id, children }: { id: string; children: string }) {
  const Heading = useSelfPacedScope().gateway !== null ? "h3" : "h2";
  return (
    <Heading id={id} className="text-3xl font-extrabold tracking-tight">
      {children}
    </Heading>
  );
}
