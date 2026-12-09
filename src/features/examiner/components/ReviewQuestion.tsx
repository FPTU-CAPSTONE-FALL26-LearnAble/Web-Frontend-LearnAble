import { isDiagramQuestion, MarkingGuidance } from "@/features/shared/SwrGradingWorkspace";
import { PlantUmlAnswer } from "@/features/lecturer/exams/components/PlantUmlAnswer";
import { questionCategoryLabel } from "@/features/examiner/workflow/questionCategory";
import type { ExamGradingDetail } from "@/api/grading";
import type { CodingQuestionReview } from "@/api/codingReview";
import { Badge } from "@/shared/ui/primitives/badge";
import { CodingReviewResults, reviewPoints } from "./CodingReviewResults";
import { CodingQuestionDetails } from "./CodingQuestionDetails";
import { CodingGradingWorkspace } from "@/features/shared/CodingGradingWorkspace";

export function ReviewQuestion({ attemptId, attemptSubmitted, question, codingResult, codingLoading, codingError, codingFailure, onRetryCoding, workspace = false }: {
  workspace?: boolean;
  attemptId: string;
  attemptSubmitted: boolean;
  question: ExamGradingDetail["questions"][number];
  codingResult?: CodingQuestionReview;
  codingLoading: boolean;
  codingError: boolean;
  codingFailure?: unknown;
  onRetryCoding: () => void;
}) {
  const coding = question.questionType === "Coding";
  return <article aria-label={`Question ${question.position} review`} className="min-w-0 space-y-4 p-4 sm:p-6">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold">Question {question.position}</h3>
        <Badge variant="outline">{questionCategoryLabel(question)}</Badge>
        <span className="text-sm text-muted-foreground">{question.score == null ? "Awaiting score" : "Scored"}</span>
      </div>
      <p aria-label={`Question ${question.position} score`} className="text-lg font-semibold tabular-nums">{reviewPoints(question.score)} <span className="text-sm font-normal text-muted-foreground">/ {reviewPoints(question.maxScore)}</span></p>
    </header>
    {coding ? <CodingGradingWorkspace
      problem={<CodingQuestionDetails content={question.content} />}
      answer={attemptSubmitted ? <CodingReviewResults attemptId={attemptId} result={codingResult} loading={codingLoading} error={codingError} failure={codingFailure} onRetry={onRetryCoding} />
        : <p role="status" className="rounded-lg bg-muted/30 p-4 text-sm text-muted-foreground">Code and submission history will be available after the student submits this attempt.</p>}
    /> : <>
      {!workspace ? <p className="whitespace-pre-wrap break-words text-base leading-relaxed">{question.content}</p> : null}
      {question.options.length ? <ul aria-label={`Answer options for question ${question.position}`} className="grid gap-2 sm:grid-cols-2">
        {question.options.map((option) => <li key={option.optionId} className={`rounded-lg border p-3 text-sm ${option.isCorrect ? "border-success-border bg-success text-success-foreground" : "border-border"}`}>
          <p className="whitespace-pre-wrap break-words">{option.content}</p>
          <p className="mt-2 text-xs font-semibold">{question.selectedOptionIds.includes(option.optionId) ? "Student selected" : "Not selected"}{option.isCorrect ? " · Correct answer" : ""}</p>
        </li>)}
      </ul> : null}
      {question.answerText || question.questionType === "Essay" ? <div className="rounded-lg bg-muted/40 p-4">
        <p className="mb-2 text-sm font-semibold text-muted-foreground">Student answer</p>
        {isDiagramQuestion(question) ? <PlantUmlAnswer source={question.answerText ?? ""} label={`Question ${question.position}: submitted diagram`} /> : <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{question.answerText || "No written answer submitted."}</p>}
      </div> : null}
    </>}
    <MarkingGuidance referenceAnswer={question.referenceAnswer} gradingCriteria={question.gradingCriteria} />
    {question.feedback ? <p className="text-sm text-muted-foreground">Feedback: {question.feedback}</p> : null}
  </article>;
}
