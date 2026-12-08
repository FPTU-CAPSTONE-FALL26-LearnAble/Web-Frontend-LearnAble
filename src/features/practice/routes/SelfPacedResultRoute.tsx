import { useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { PageKeys } from "@/lib/a11y/PageKeys";
import { usePracticeKeys } from "@/features/practice/selfPaced/keys";
import { PassTag, StatusTag } from "@/features/shared/StatusTag";
import type { AttemptResult } from "@/features/practice/selfPaced/contract";
import {
  awaitingGrade,
  usePracticeAttemptResult,
  usePracticePaper,
} from "@/features/practice/selfPaced/hooks";
import {
  ACTION,
  DemoNotice,
  FlowError,
  PaperActions,
  PRIMARY,
  SECONDARY,
  SelfPacedUnavailable,
  formatDate,
} from "@/features/practice/selfPaced/parts";
import { practicePaths, useSelfPacedScope } from "@/features/practice/selfPaced/scope";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { vi } from "@/shared/strings/vi";
import { cn } from "@/shared/ui/cn";
import { ReviewItem, type Programs } from "./PracticeResultRoute";

const p = vi.practice;
const t = p.selfPaced;

/**
 * `/practice/attempts/:attemptId/result` — the result of exactly this attempt.
 *
 * The states are kept apart in words: still in progress, abandoned, waiting
 * for grading (not a score of 0), not found, not permitted, and failed to
 * load. The review is drawn only from what the server returned
 * for this attempt; when the server withholds it, nothing is filled in.
 */
export function SelfPacedResultRoute() {
  const { attemptId = "" } = useParams<"attemptId">();
  const { gateway } = useSelfPacedScope();
  const { query: result, pollingStopped } = usePracticeAttemptResult(attemptId);
  const data = result.data;
  const heading = data ? t.resultHeading(data.attempt.number) : t.resultTitle;
  const navigate = useNavigate();
  const paper = usePracticePaper(data?.practiceId ?? "");
  const backTo = data ? practicePaths.paper(data.practiceId) : practicePaths.catalog;
  useRouteAnnouncer(vi.exam.pageTitle(heading), heading);
  usePracticeKeys({ Backspace: () => void navigate(backTo) });
  if (!gateway) return <SelfPacedUnavailable />;

  return (
    <div className="flex flex-col gap-8 text-lg">
      <header className="flex flex-col gap-3 border-b-4 border-foreground pb-6">
        <h1 tabIndex={-1} className="text-5xl font-extrabold tracking-tight md:text-7xl">
          {heading}
        </h1>
        {data ? <p className="text-2xl font-bold break-words">{data.paperName.trim() || t.untitledPaper}</p> : null}
      </header>
      <DemoNotice />

      {result.isPending ? <p role="status">{t.loadingResult}</p> : null}
      {result.isError && !data ? (
        <FlowError
          error={result.error}
          messages={{ "not-found": t.resultNotFound, forbidden: t.resultForbidden, failed: t.resultFailed }}
          onRetry={() => void result.refetch()}
        />
      ) : null}

      {data ? (
        <ResultBody
          result={data}
          checking={result.isFetching}
          pollingStopped={pollingStopped}
          onCheckAgain={() => void result.refetch()}
        />
      ) : null}

      {/* Try again creates a new attempt; this one stays as it is. */}
      <section aria-labelledby="practice-result-actions" className="flex flex-col gap-4">
        <h2 id="practice-result-actions" className="text-2xl font-extrabold tracking-tight">
          {t.actionsHeading}
        </h2>
        <PaperActions
          paper={paper.data}
          numbered
          back={data ? { to: backTo, label: t.backToPaper } : { to: backTo, label: t.backToCatalog }}
        />
      </section>
      <PageKeys keys={[]} navigation={[["1–9", t.keys.choose], ["Backspace", t.keys.back]]} />
    </div>
  );
}

function ResultBody({
  result,
  checking,
  pollingStopped,
  onCheckAgain,
}: {
  result: AttemptResult;
  checking: boolean;
  pollingStopped: boolean;
  onCheckAgain: () => void;
}) {
  const { attempt } = result;
  const programs = useMemo<Programs>(
    () => ({ data: new Map(Object.entries(result.programs)), isPending: false, isError: false }),
    [result.programs],
  );
  const active = attempt.status === "Active";
  const abandoned = attempt.status === "Abandoned";
  const waiting = awaitingGrade(result);
  const graded = attempt.status === "Submitted" && !waiting;

  return (
    <>
      <section aria-label={t.resultTitle} className="flex flex-col gap-4 rounded-lg border-2 border-border bg-muted p-6">
        <p>
          <StatusTag tone={active || waiting ? "attention" : "neutral"}>{t.attemptStatus[attempt.status]}</StatusTag>
        </p>
        {attempt.submittedAt ? <p>{t.submittedAt(formatDate(attempt.submittedAt))}</p> : null}

        {active ? (
          <>
            <p className="text-xl font-bold">{t.notSubmitted}</p>
            <Link to={practicePaths.attempt(attempt.attemptId)} className={cn(ACTION, PRIMARY, "w-fit")}>
              {t.continueAttempt}
            </Link>
          </>
        ) : abandoned ? (
          <p className="text-xl font-bold">{t.abandoned}</p>
        ) : waiting ? (
          <>
            <p className="text-xl font-bold">{t.awaiting[attempt.gradingStatus] ?? t.awaiting.NotGraded}</p>
            <p role="status">{checking ? t.checking : pollingStopped ? t.pollingStopped : ""}</p>
            {pollingStopped ? (
              <button type="button" onClick={onCheckAgain} aria-disabled={checking} className={cn(ACTION, SECONDARY, "w-fit")}>
                {t.checkAgain}
              </button>
            ) : null}
          </>
        ) : (
          <>
            {attempt.totalScore !== null ? (
              <p className="text-4xl font-extrabold">{p.totalScore(attempt.totalScore, attempt.maxScore)}</p>
            ) : (
              <p className="text-xl font-bold">{t.noScoreYet}</p>
            )}
            {attempt.scoreOnTen !== null ? (
              <p className="text-2xl font-bold">{p.scoreOnTen(attempt.scoreOnTen)}</p>
            ) : null}
            {attempt.passed !== null ? (
              <p>
                <PassTag passed={attempt.passed}>{attempt.passed ? p.passed : p.notPassed}</PassTag>
              </p>
            ) : null}
            <p>{p.grading(p.gradingStatuses[attempt.gradingStatus] ?? attempt.gradingStatus)}</p>
          </>
        )}
      </section>

      {graded ? (
        result.review ? (
          <ol aria-label={p.reviewLabel} className="flex flex-col gap-5">
            {[...result.review]
              .sort((a, b) => a.position - b.position)
              .map((grade, index) => (
                <li key={grade.attemptQuestionId}>
                  <ReviewItem grade={grade} number={index + 1} programs={programs} />
                </li>
              ))}
          </ol>
        ) : (
          <p className="rounded-lg border-2 border-border bg-muted p-6 text-xl font-semibold">{t.reviewHidden}</p>
        )
      ) : null}
    </>
  );
}
