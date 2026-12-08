import { PageKeys } from "@/lib/a11y/PageKeys";
import { usePageShortcuts } from "@/lib/a11y/pageShortcuts";
import { Check, X } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router";
import { describeError } from "@/app/providers";
import type { QuestionGrade } from "@/api/assessmentAttempt";
import { usePracticePrograms, usePracticeResult } from "@/features/practice/api/usePracticeSessions";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { CodeEditor } from "@/shared/ui/patterns/exam/CodeEditor";
import { LimitedMarkdown } from "@/shared/ui/patterns/exam/LimitedMarkdown";
import { vi } from "@/shared/strings/vi";
import { PassTag } from "@/features/shared/StatusTag";
import { cn } from "@/shared/ui/cn";

const t = vi.practice;

/** The programs saved in the attempt under review, by attempt question id, and how their loading stands. */
export type Programs = {
  data?: ReadonlyMap<string, { sourceCode: string; languageCode: string }>;
  isPending: boolean;
  isError: boolean;
};

const backLink =
  "inline-flex min-h-14 w-fit items-center rounded-md border-4 border-foreground px-6 text-xl font-extrabold underline-offset-4 hover:underline";

/**
 * SCR-06 (practice) — the score and the question-by-question review of a
 * submitted practice attempt, in the same grading shape as an exam result.
 * Before the lecturer releases results the Backend refuses, and the page says
 * why in its own words.
 */
export function PracticeResultRoute() {
  const { sessionId = "" } = useParams<"sessionId">();
  useRouteAnnouncer(vi.exam.pageTitle(t.resultHeading), t.resultHeading);
  const navigate = useNavigate();
  usePageShortcuts({ Backspace: () => void navigate("/practice") });
  const result = usePracticeResult(sessionId);
  const hasCoding = result.data?.review.some((grade) => grade.questionType === "Coding") ?? false;
  const programs = usePracticePrograms(sessionId, hasCoding);
  const status = result.data?.result.gradingStatus;

  return (
    <div className="flex flex-col gap-8 text-lg">
      <header className="flex flex-col gap-3 border-b-4 border-foreground pb-6">
        <h1 tabIndex={-1} className="text-5xl font-extrabold tracking-tight md:text-7xl">
          {t.resultHeading}
        </h1>
      </header>

      {result.isPending ? <p role="status">{vi.common.loading}</p> : null}
      {result.isError ? (
        <div className="flex flex-col gap-3 rounded-lg border-2 border-border bg-muted p-6">
          <p className="text-xl font-bold">{t.resultPending}</p>
          <p>{describeError(result.error)}</p>
        </div>
      ) : null}

      {result.data ? (
        <>
          <section aria-label={t.resultHeading} className="flex flex-col gap-3 rounded-lg border-2 border-border bg-muted p-6">
            {result.data.result.totalScore != null ? (
              <p className="text-4xl font-extrabold">
                {t.totalScore(result.data.result.totalScore, result.data.result.maxScore)}
              </p>
            ) : null}
            {result.data.result.scoreOnTen != null ? (
              <p className="text-2xl font-bold">{t.scoreOnTen(result.data.result.scoreOnTen)}</p>
            ) : null}
            {result.data.result.passed != null ? (
              <p>
                <PassTag passed={result.data.result.passed}>{result.data.result.passed ? t.passed : t.notPassed}</PassTag>
              </p>
            ) : null}
            {status ? <p>{t.grading(t.gradingStatuses[status] ?? status)}</p> : null}
          </section>

          {result.data.scenario?.content?.trim() || result.data.scenario?.instructions?.trim() ? (
            <section
              aria-label={vi.exam.player.scenarioHeading}
              className="flex flex-col gap-3 rounded-lg border-4 border-foreground bg-card p-6"
            >
              <h2 className="text-2xl font-extrabold">{vi.exam.player.scenarioHeading}</h2>
              {result.data.scenario.audio?.url ? (
                <audio
                  controls
                  preload="none"
                  src={result.data.scenario.audio.url}
                  aria-label={vi.exam.player.scenarioAudioLabel}
                  className="w-full"
                />
              ) : null}
              {result.data.scenario.instructions?.trim() ? (
                <div className="flex flex-col gap-1 rounded-md border-2 border-border p-3">
                  <p className="font-extrabold">{vi.exam.player.scenarioInstructions}</p>
                  <p className="whitespace-pre-wrap">{result.data.scenario.instructions}</p>
                </div>
              ) : null}
              {result.data.scenario.content?.trim() ? (
                <p className="whitespace-pre-wrap">{result.data.scenario.content}</p>
              ) : null}
            </section>
          ) : null}

          {result.data.review.length ? (
            <ol aria-label={t.reviewLabel} className="flex flex-col gap-5">
              {[...result.data.review]
                .sort((a, b) => a.position - b.position)
                .map((grade, index) => (
                  <li key={grade.attemptQuestionId}>
                    <ReviewItem grade={grade} number={index + 1} programs={programs} />
                  </li>
                ))}
            </ol>
          ) : null}
        </>
      ) : null}

      <Link to="/practice" className={backLink}>
        {t.backToList}
      </Link>
      <PageKeys keys={[]} navigation={[["Backspace", vi.app.keys.back]]} />
    </div>
  );
}

/** One question of a review. `programs` must be those of the attempt being reviewed. */
export function ReviewItem({ grade, number, programs }: { grade: QuestionGrade; number: number; programs: Programs }) {
  const headingId = `review-${grade.attemptQuestionId}`;
  const options = [...grade.options].sort((a, b) => a.position - b.position);
  const choice = grade.questionType === "Single" || grade.questionType === "Multiple";
  const coding = grade.questionType === "Coding";
  return (
    <article aria-labelledby={headingId} className="flex flex-col gap-4 rounded-lg border-2 border-border bg-muted p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id={headingId} className="text-2xl font-extrabold">
          {t.questionHeading(number)} · {grade.questionType === "Essay" && grade.answerFormat === "PlantUml" ? t.questionTypes.Diagram : t.questionTypes[grade.questionType]}
        </h2>
        <p className="text-xl font-bold">{t.points(grade.score, grade.maxScore)}</p>
      </div>
      {/* A Coding statement is limited Markdown, rendered as the player renders it. */}
      {grade.content && coding ? <LimitedMarkdown source={grade.content} /> : null}
      {grade.content && !coding ? <p className="whitespace-pre-line">{grade.content}</p> : null}

      {choice ? (
        <ul className="flex flex-col gap-2">
          {options.map((option) => {
            const chosen = grade.selectedOptionIds.includes(option.optionId);
            return (
              <li
                key={option.optionId}
                className={cn(
                  "flex flex-wrap items-center gap-3 rounded-md border-2 p-3",
                  option.isCorrect ? "border-foreground" : "border-border",
                )}
              >
                {option.isCorrect ? (
                  <Check aria-hidden className="size-6 shrink-0" strokeWidth={3} />
                ) : chosen ? (
                  <X aria-hidden className="size-6 shrink-0" strokeWidth={3} />
                ) : (
                  <span aria-hidden className="size-6 shrink-0" />
                )}
                <span className="flex-1">{option.content}</span>
                {/* The state is written out, never shown by colour or icon alone. */}
                {chosen ? <span className="font-extrabold">{t.chosen}</span> : null}
                {option.isCorrect ? <span className="font-extrabold">{t.correctOption}</span> : null}
              </li>
            );
          })}
          {grade.selectedOptionIds.length === 0 ? <li className="font-bold">{t.noAnswer}</li> : null}
        </ul>
      ) : coding ? (
        <ProgramReview questionId={grade.attemptQuestionId} programs={programs} />
      ) : (
        <div className="flex flex-col gap-2">
          <p className="font-extrabold">{t.yourAnswer}</p>
          <p className="whitespace-pre-line rounded-md border-2 border-border p-3">{grade.answerText?.trim() || t.noAnswer}</p>
        </div>
      )}

      {grade.referenceAnswer ? (
        <div className="flex flex-col gap-2">
          <p className="font-extrabold">{t.referenceAnswer}</p>
          {coding ? (
            <ReadOnlyProgram code={grade.referenceAnswer} label={t.referenceEditorLabel} />
          ) : (
            <p className="whitespace-pre-line">{grade.referenceAnswer}</p>
          )}
        </div>
      ) : null}
      {grade.feedback ? (
        <div className="flex flex-col gap-2">
          <p className="font-extrabold">{t.feedback}</p>
          <p className="whitespace-pre-line">{grade.feedback}</p>
        </div>
      ) : null}
    </article>
  );
}

/**
 * The program the student saved, read from the submitted attempt because the
 * result carries no source code for Coding. Sample-test results are not
 * shown: the Backend keeps no student-readable record of runs.
 */
function ProgramReview({ questionId, programs }: { questionId: string; programs: Programs }) {
  const program = programs.data?.get(questionId);
  const code = program?.sourceCode.trim() ? program.sourceCode : null;
  return (
    <div className="flex flex-col gap-2">
      <p className="font-extrabold">{t.yourProgram}</p>
      {programs.isPending ? (
        <p role="status">{t.loadingProgram}</p>
      ) : programs.isError ? (
        <p className="rounded-md border-2 border-border p-3">{t.programUnavailable}</p>
      ) : code && program?.languageCode.startsWith("c-") ? (
        <ReadOnlyProgram code={code} label={t.programEditorLabel} />
      ) : code ? (
        <pre className="m-0 overflow-x-auto rounded-md border-2 border-border p-3 font-mono text-base">{code}</pre>
      ) : (
        <p className="rounded-md border-2 border-border p-3">{t.noAnswer}</p>
      )}
    </div>
  );
}

/** The same C editor as in the attempt, read only, so the code is read line by line as it was written. */
function ReadOnlyProgram({ code, label }: { code: string; label: string }) {
  return <CodeEditor initialValue={code} label={label} readOnly onChange={() => {}} className="rounded-md border-2 border-border" />;
}
