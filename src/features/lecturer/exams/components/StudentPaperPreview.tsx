import { useId, useState, type ReactNode } from "react";
import { Maximize2, Minimize2, Monitor } from "lucide-react";
import { AssessmentPlayer } from "@/shared/ui/patterns/exam/AssessmentPlayer";
import type { Answers, PlayerNavigation } from "@/shared/ui/patterns/exam/assessment-player-types";
import type { ContrastOption, TextScaleOption } from "@/shared/ui/patterns/exam/AssessmentPlayerOptions";
import { Button } from "@/shared/ui/primitives/button";
import { plantUmlRenderer } from "@/lib/plantUml";
import { PlantUmlAnswer } from "./PlantUmlAnswer";
import { toStudentPreviewQuestion, type StudentPreviewQuestion } from "./studentPaperPreviewModel";
import "./student-paper-preview.css";

export function StudentPaperPreview({ title, code, durationMinutes, totalScore, instructions, scenario, questions, renderMedia, showTimer = true }: {
  title: string; code?: string; durationMinutes: number; totalScore: number; instructions?: string | null;
  scenario?: { content?: string | null; instructions?: string | null } | null;
  questions: StudentPreviewQuestion[]; renderMedia?: (question: StudentPreviewQuestion, index: number) => ReactNode;
  showTimer?: boolean;
}) {
  const heading = useId();
  const [answers, setAnswers] = useState<Answers>({});
  const [flagged, setFlagged] = useState<string[]>([]);
  const [navigation, setNavigation] = useState<PlayerNavigation>({ questionId: questions[0]?.questionId ?? null, view: "question", filter: "all" });
  const [contrast, setContrast] = useState<ContrastOption>("default");
  const [textScale, setTextScale] = useState<TextScaleOption>(100);
  const [expanded, setExpanded] = useState(false);
  const playerQuestions = questions.map(toStudentPreviewQuestion);
  const index = Math.max(0, questions.findIndex((question) => question.questionId === navigation.questionId));
  const current = questions[index];
  const unsupported = playerQuestions.some((question) => question === null);
  return <section aria-label="Paper preview" className={`student-paper-preview ${expanded ? "student-paper-preview-expanded" : ""}`} data-contrast={contrast}>
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-4 py-3">
      <div className="min-w-0"><h2 id={heading} className="flex items-center gap-2 font-bold"><Monitor className="size-5 text-primary" aria-hidden />{title || "Exam paper preview"}</h2><p className="mt-1 text-sm text-muted-foreground">{showTimer ? `${durationMinutes} minutes · ` : ""}{questions.length} {questions.length === 1 ? "question" : "questions"} · {totalScore} {totalScore === 1 ? "point" : "points"}</p></div>
      <Button size="exam-compact" variant="outline" aria-pressed={expanded} onClick={() => setExpanded((value) => !value)}>{expanded ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}{expanded ? "Exit expanded view" : "Expand preview"}</Button>
    </header>
    {instructions ? <details className="border-b border-border bg-card px-4"><summary className="min-h-11 cursor-pointer py-3 font-semibold">Student instructions</summary><p className="whitespace-pre-wrap pb-4 text-sm">{instructions}</p></details> : null}
    {scenario?.content ? <section aria-label="Shared scenario" className="space-y-2 border-b border-border bg-card px-4 py-4"><h3 className="font-bold text-primary">Shared scenario</h3><p className="whitespace-pre-wrap text-sm">{scenario.content}</p></section> : null}
    <p className="border-b border-border bg-muted/30 px-4 py-2 text-sm text-muted-foreground">Student view · Try answers locally. Changes are not saved or scored.</p>
    {!questions.length ? <p className="p-6">This paper has no questions yet.</p> : unsupported ? <p role="alert" className="p-6 text-destructive">This question type or Coding runtime is not supported by the Desktop exam player. Coding preview requires a C runtime.</p> : <div className="student-paper-preview-player">
      <AssessmentPlayer embedded title={title} examCode={code} candidate={{ id: "Preview", name: "Student" }} status="Preview only" remainingTime={showTimer ? `${durationMinutes}:00` : undefined} questions={playerQuestions.filter((question) => question !== null)} answers={answers} flagged={flagged}
        navigation={navigation} onNavigationChange={setNavigation}
        onAnswerChange={(questionId, value) => setAnswers((old) => ({ ...old, [questionId]: value }))}
        onToggleFlag={(questionId) => setFlagged((old) => old.includes(questionId) ? old.filter((id) => id !== questionId) : [...old, questionId])}
        contrast={contrast} onContrastChange={setContrast} textScale={textScale} onTextScaleChange={setTextScale} enabledSettings={["contrast", "textSize"]} onRenderPlantUml={plantUmlRenderer} />
    </div>}
    {current && renderMedia ? <details className="border-t border-border bg-card px-4"><summary className="min-h-11 cursor-pointer py-3 font-semibold">Question {index + 1} audio and images</summary><div className="space-y-3 pb-4">{renderMedia(current, index)}</div></details> : null}
    {current ? <details key={current.questionId} className="border-t border-border bg-card px-4"><summary className="min-h-11 cursor-pointer py-3 font-semibold">Answer key · Question {index + 1} · {current.maxScore ?? 0} points</summary><div className="space-y-3 pb-4 text-sm">
      {current.options.some((option) => option.isCorrect) ? current.options.filter((option) => option.isCorrect).map((option) => <p key={option.optionId}><strong>Correct answer:</strong> {option.content}</p>) : null}
      {current.referenceAnswer ? current.answerFormat === "PlantUml" ? <PlantUmlAnswer source={current.referenceAnswer} label="Reference PlantUML diagram" /> : <p className="whitespace-pre-wrap"><strong>Reference answer:</strong> {current.referenceAnswer}</p> : null}
      {current.gradingCriteria ? <p className="whitespace-pre-wrap"><strong>Grading criteria:</strong> {current.gradingCriteria}</p> : null}
      {!current.referenceAnswer && !current.gradingCriteria && !current.options.some((option) => option.isCorrect) ? <p>No reference answer is available in this snapshot.</p> : null}
    </div></details> : null}
  </section>;
}
