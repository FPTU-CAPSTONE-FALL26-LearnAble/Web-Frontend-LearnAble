import { useState, type ReactNode } from "react";
import { BookOpen, Check, ChevronDown, ChevronLeft, ChevronRight, FileText, Network } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { PlantUmlAnswer } from "@/features/lecturer/exams/components/PlantUmlAnswer";

export function isDiagramQuestion(question: { answerFormat?: string | null; answerText?: string | null }) {
  return question.answerFormat?.trim().toLowerCase() === "plantuml" || /^\s*@startuml\b/i.test(question.answerText ?? "");
}

export function MarkingGuidance({ referenceAnswer, gradingCriteria }: { referenceAnswer?: string | null; gradingCriteria?: string | null }) {
  if (!referenceAnswer && !gradingCriteria) return null;
  return <details className="border-t border-border pt-2">
    <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-primary focus-visible:outline-2 focus-visible:outline-ring">Reference answer & marking guidance</summary>
    <div className="space-y-4 pb-3 text-sm leading-relaxed">
      {referenceAnswer ? <div><h4 className="mb-2 font-semibold">Reference answer</h4>{/^\s*@startuml\b/i.test(referenceAnswer) ? <PlantUmlAnswer source={referenceAnswer} label="Reference diagram" /> : <p className="whitespace-pre-wrap break-words">{referenceAnswer}</p>}</div> : null}
      {gradingCriteria ? <div><h4 className="mb-2 font-semibold">Grading criteria</h4><p className="whitespace-pre-wrap break-words">{gradingCriteria}</p></div> : null}
    </div>
  </details>;
}

type WorkspaceQuestion = { attemptQuestionId: string; position: number; content: string; score?: number | null };
export function SwrGradingWorkspace<T extends WorkspaceQuestion>({ questions, scenario, renderQuestion, disabled = false }: {
  questions: T[];
  scenario?: { content?: string | null; instructions?: string | null } | null;
  renderQuestion: (question: T) => ReactNode;
  disabled?: boolean;
}) {
  const [selected, setSelected] = useState("");
  const [scenarioOpen, setScenarioOpen] = useState(true);
  const index = Math.max(0, questions.findIndex(question => question.attemptQuestionId === selected));
  const question = questions[index];
  const hasScenario = Boolean(scenario?.content?.trim() || scenario?.instructions?.trim());
  if (!question) return <p className="p-6 text-sm text-muted-foreground">No questions match this filter.</p>;
  return <section aria-label="SWR grading workspace" className="min-w-0 overflow-hidden rounded-xl border border-border bg-card">
    <nav aria-label="Browse questions" className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
      <div className="flex min-w-0 flex-wrap items-center gap-2"><Network aria-hidden className="size-5 text-primary" /><h3 className="mr-2 font-bold text-primary">Questions</h3>{questions.map(item => <Button key={item.attemptQuestionId} size="icon" variant={item === question ? "default" : "outline"} disabled={disabled} className="relative" aria-label={`Question ${item.position}, ${item.score == null ? "awaiting score" : "scored"}`} aria-current={item === question ? "step" : undefined} onClick={() => setSelected(item.attemptQuestionId)}>{item.position}{item.score != null ? <Check aria-hidden className="absolute top-0.5 right-0.5 size-3" /> : null}</Button>)}</div>
      <div className="flex items-center gap-2"><span className="text-xs tabular-nums text-muted-foreground">{index + 1} / {questions.length}</span><Button size="icon" variant="outline" aria-label="Previous question" disabled={disabled || index === 0} onClick={() => setSelected(questions[index - 1].attemptQuestionId)}><ChevronLeft aria-hidden className="size-4" /></Button><Button size="icon" variant="outline" aria-label="Next question" disabled={disabled || index === questions.length - 1} onClick={() => setSelected(questions[index + 1].attemptQuestionId)}><ChevronRight aria-hidden className="size-4" /></Button></div>
    </nav>
    <div className="grid min-w-0 items-start xl:grid-cols-[minmax(15rem,0.7fr)_minmax(0,1.3fr)]">
      <aside aria-label="Case and requirements" className="min-w-0 space-y-5 border-b border-border bg-muted/20 p-4 xl:border-r xl:border-b-0 xl:p-5">
        {hasScenario ? <details open={scenarioOpen} onToggle={event => setScenarioOpen(event.currentTarget.open)}>
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-bold text-primary focus-visible:outline-2 focus-visible:outline-ring"><BookOpen aria-hidden className="size-4" />Shared scenario<ChevronDown aria-hidden className={`ml-auto size-4 ${scenarioOpen ? "rotate-180" : ""}`} /></summary>
          <div className="max-h-[45vh] space-y-3 overflow-y-auto py-3 pr-2 text-sm leading-relaxed">{scenario?.instructions?.trim() ? <p className="whitespace-pre-wrap break-words"><strong>Instructions: </strong>{scenario.instructions}</p> : null}{scenario?.content?.trim() ? <p className="whitespace-pre-wrap break-words">{scenario.content}</p> : null}</div>
        </details> : null}
        <section aria-label={`Question ${question.position} requirements`} className="space-y-3"><h3 className="flex items-center gap-2 font-bold text-primary"><FileText aria-hidden className="size-4" />Question {question.position}</h3><p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{question.content}</p></section>
      </aside>
      <div className="min-w-0" aria-live="polite">{renderQuestion(question)}</div>
    </div>
  </section>;
}
