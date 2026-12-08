import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { PageKeys } from "@/lib/a11y/PageKeys";
import { useNumberedItems } from "@/lib/a11y/pageShortcuts";
import { shortcut, usePracticeKeys } from "@/features/practice/selfPaced/keys";
import { StatusTag } from "@/features/shared/StatusTag";
import type { AttemptSummary } from "@/features/practice/selfPaced/contract";
import { usePracticeAttempts, usePracticePaper, usePracticeProgress } from "@/features/practice/selfPaced/hooks";
import {
  ACTION,
  DemoNotice,
  FlowError,
  KeyBadge,
  PaperActions,
  PaperFacts,
  Pager,
  PRIMARY,
  SECONDARY,
  SelfPacedUnavailable,
  formatDate,
  subjectLine,
} from "@/features/practice/selfPaced/parts";
import { practicePaths, useSelfPacedScope } from "@/features/practice/selfPaced/scope";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { vi } from "@/shared/strings/vi";
import { cn } from "@/shared/ui/cn";

const p = vi.practice;
const t = p.selfPaced;

/** Read when rendered, so the wording follows the language in use. */
const paperMessages = () => ({ "not-found": t.paperNotFound, forbidden: t.paperForbidden, failed: t.paperFailed });

/** Every page of the flow ends with the same block, under the same name: what the student can do next. */
function ActionsHeading() {
  return <h2 className="text-2xl font-extrabold tracking-tight">{t.actionsHeading}</h2>;
}

/** `/practice/papers/:practiceId` — one self-paced paper and what the student may do with it. */
export function PracticePaperRoute() {
  const { practiceId = "" } = useParams<"practiceId">();
  const { gateway } = useSelfPacedScope();
  const paper = usePracticePaper(practiceId);
  const progress = usePracticeProgress(practiceId).data;
  const name = paper.data?.name.trim() || t.untitledPaper;
  const navigate = useNavigate();
  useRouteAnnouncer(vi.exam.pageTitle(name), name);
  usePracticeKeys({ Backspace: () => void navigate(practicePaths.catalog) });
  if (!gateway) return <SelfPacedUnavailable />;
  const subject = paper.data ? subjectLine(paper.data) : null;

  return (
    <div className="flex flex-col gap-8 text-lg">
      <header className="flex flex-col gap-3 border-b-4 border-foreground pb-6">
        <h1 tabIndex={-1} id="practice-paper-heading" className="text-5xl font-extrabold tracking-tight md:text-7xl break-words">
          {name}
        </h1>
        {subject ? <p className="text-xl font-bold">{subject}</p> : null}
      </header>
      <DemoNotice />

      {paper.isPending ? <p role="status">{t.loadingPaper}</p> : null}
      {paper.isError ? (
        <FlowError error={paper.error} messages={paperMessages()} onRetry={() => void paper.refetch()} />
      ) : null}
      {paper.data ? (
        <section aria-labelledby="practice-paper-about" className="flex flex-col gap-5 rounded-lg border-2 border-border bg-muted p-6">
          <h2 id="practice-paper-about" className="text-2xl font-extrabold tracking-tight">
            {t.aboutHeading}
          </h2>
          {paper.data.activeAttemptId ? (
            <p>
              <StatusTag tone="attention">{t.inProgress}</StatusTag>
            </p>
          ) : null}
          <PaperFacts paper={paper.data} />
          {/* The server sends both scores and names neither as the official one, so both are shown as they are. */}
          {progress?.latestScore != null ? <p>{t.latestScore(progress.latestScore, progress.maxScore)}</p> : null}
          {progress?.bestScore != null ? <p>{t.bestScore(progress.bestScore, progress.maxScore)}</p> : null}
        </section>
      ) : null}

      {/* The actions are the only controls of the page: ↓ from the title lands on the first of them. */}
      <section aria-labelledby="practice-paper-actions" className="flex flex-col gap-4">
        <h2 id="practice-paper-actions" className="text-2xl font-extrabold tracking-tight">
          {t.actionsHeading}
        </h2>
        <PaperActions
          paper={paper.data}
          describedBy="practice-paper-heading"
          numbered
          back={{ to: practicePaths.catalog, label: t.backToCatalog }}
        />
      </section>
      <PageKeys keys={[]} navigation={[["1–9", t.keys.choose], ["Backspace", t.keys.back]]} />
    </div>
  );
}

/**
 * `/practice/papers/:practiceId/history` — every attempt at one paper, newest
 * first. Each row opens that attempt, never "the latest": the result link
 * carries the attempt's own id. No score is singled out as the one that
 * counts.
 */
export function PracticeHistoryRoute() {
  const { practiceId = "" } = useParams<"practiceId">();
  const { gateway } = useSelfPacedScope();
  const [page, setPage] = useState(1);
  const paper = usePracticePaper(practiceId);
  const attempts = usePracticeAttempts(practiceId, page);
  const navigate = useNavigate();
  useRouteAnnouncer(vi.exam.pageTitle(t.historyHeading), t.historyHeading);
  const numbered = useNumberedItems();
  usePracticeKeys({
    Backspace: () => void navigate(practicePaths.paper(practiceId)),
    n: () => (attempts.data && page * attempts.data.pageSize < attempts.data.totalItems ? setPage(page + 1) : undefined),
    p: () => (page > 1 ? setPage(page - 1) : undefined),
  });
  if (!gateway) return <SelfPacedUnavailable />;
  const data = attempts.data;
  const settled = data !== undefined && !attempts.isPlaceholderData;

  return (
    <div className="flex flex-col gap-8 text-lg">
      <header className="flex flex-col gap-3 border-b-4 border-foreground pb-6">
        <h1 tabIndex={-1} className="text-5xl font-extrabold tracking-tight md:text-7xl">
          {t.historyHeading}
        </h1>
        {/* Plain text: the way back to the paper is in the actions at the foot, like on every page. */}
        {paper.data ? <p className="text-2xl font-bold break-words">{paper.data.name.trim() || t.untitledPaper}</p> : null}
        <p className="max-w-prose text-xl">{t.historyIntro}</p>
      </header>
      <DemoNotice />

      {attempts.isPending ? <p role="status">{t.loadingHistory}</p> : null}
      {attempts.isError ? (
        <FlowError
          error={attempts.error}
          messages={{ "not-found": t.paperNotFound, forbidden: t.paperForbidden, failed: t.historyFailed }}
          onRetry={() => void attempts.refetch()}
        />
      ) : null}
      {settled && !attempts.isError && data.totalItems === 0 ? (
        <p className="rounded-lg border-2 border-border bg-muted p-6 text-xl font-semibold">{t.historyEmpty}</p>
      ) : null}

      {data && data.items.length ? (
        <>
          <ol aria-label={t.attemptsLabel} aria-busy={attempts.isFetching} className="flex flex-col gap-4">
            {data.items.map((attempt, index) => (
              <li key={attempt.attemptId}>
                <AttemptRow attempt={attempt} number={index < 9 ? index + 1 : null} />
              </li>
            ))}
          </ol>
          <Pager page={data.page} pageSize={data.pageSize} totalItems={data.totalItems} onChange={setPage} />
        </>
      ) : null}

      <section className="flex flex-col gap-4">
        <ActionsHeading />
        <PaperActions paper={paper.data} back={{ to: practicePaths.paper(practiceId), label: t.backToPaper }} />
      </section>
      <PageKeys
        keys={[["N P", t.keys.pages]]}
        navigation={[...(numbered ? ([["1–9", t.keys.openAttempt]] as const) : []), ["Backspace", t.keys.back]]}
      />
    </div>
  );
}

/**
 * One attempt, one stop: the row's only control opens that attempt (its result,
 * or the player when it is still in progress), and the number in front is its key.
 * An abandoned attempt has nothing to open, so it has no stop and no number.
 */
function AttemptRow({ attempt, number }: { attempt: AttemptSummary; number: number | null }) {
  const headingId = `practice-attempt-${attempt.attemptId}`;
  const active = attempt.status === "Active";
  const abandoned = attempt.status === "Abandoned";
  return (
    <article
      aria-labelledby={headingId}
      className="flex flex-col gap-4 rounded-lg border-2 border-border bg-muted p-6"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <h2 id={headingId} className="text-2xl font-extrabold">
          {t.attemptNumber(attempt.number)}
        </h2>
        <p>
          <StatusTag tone={active ? "attention" : "neutral"}>{t.attemptStatus[attempt.status]}</StatusTag>
        </p>
        <p>{t.startedAt(formatDate(attempt.startedAt))}</p>
        {attempt.submittedAt ? <p>{t.submittedAt(formatDate(attempt.submittedAt))}</p> : null}
        {active ? null : abandoned ? (
          <p className="font-bold">{t.abandoned}</p>
        ) : attempt.totalScore !== null ? (
          <p className="text-xl font-bold">
            {p.totalScore(attempt.totalScore, attempt.maxScore)}
            {attempt.scoreOnTen !== null ? ` · ${p.scoreOnTen(attempt.scoreOnTen)}` : ""}
          </p>
        ) : (
          // No score is not a score of 0: say which it is.
          <p className="font-bold">
            {attempt.gradingStatus === "Complete" ? t.noScoreYet : (t.awaiting[attempt.gradingStatus] ?? t.noScoreYet)}
          </p>
        )}
      </div>
      {active ? (
        <Link
          to={practicePaths.attempt(attempt.attemptId)}
          aria-label={t.continueAttemptOf(attempt.number)}
          className={cn(ACTION, PRIMARY, "w-full justify-start")}
          {...shortcut(number)}
        >
          {number !== null ? <KeyBadge value={number} /> : null}
          {t.continueAttempt}
        </Link>
      ) : abandoned ? null : (
        <Link
          to={practicePaths.result(attempt.attemptId)}
          aria-label={t.viewResultOf(attempt.number)}
          className={cn(ACTION, SECONDARY, "w-full justify-start")}
          {...shortcut(number)}
        >
          {number !== null ? <KeyBadge value={number} /> : null}
          {t.viewResult}
        </Link>
      )}
    </article>
  );
}
