import type { Ref } from "react";
import { CircleCheck, CircleDashed } from "lucide-react";
import { practiceInput } from "@/features/practice/input/inputStrings";
import { MultipleChoiceQuestion } from "@/shared/ui/patterns/exam/MultipleChoiceQuestion";
import { MultipleResponseQuestion } from "@/shared/ui/patterns/exam/MultipleResponseQuestion";
import {
  answerState,
  type Answers,
  type PlayerNavigation,
  type PlayerQuestion,
} from "@/shared/ui/patterns/exam/assessment-player-types";
import { Button } from "@/shared/ui/primitives/button";
import { inputPracticeStrings as t } from "./inputPracticeStrings";

export const OPTION_LETTERS = "ABCD";

/** Where the mock attempt stands: the open view and the answers given. Never saved. */
export interface MockSession {
  navigation: PlayerNavigation;
  answers: Answers;
}

/** The mock questions, built on each render so their words follow the chosen language. Option IDs end in their letter. */
export function mockQuestions(): PlayerQuestion[] {
  const { questions, kinds } = t.mock;
  const make = (id: string, kind: "single" | "multi", { prompt, options }: { prompt: string; options: readonly string[] }): PlayerQuestion => ({
    id,
    kind,
    title: kinds[kind],
    prompt,
    options: options.map((text, index) => ({ id: `${id}-${OPTION_LETTERS[index]}`, text })),
  });
  return [make("planet", "single", questions.planet), make("product", "single", questions.product), make("primes", "multi", questions.primes)];
}

export const initialSession = (questions: PlayerQuestion[]): MockSession => ({
  navigation: { questionId: questions[0]?.id ?? null, view: "question", filter: "all" },
  answers: {},
});

const letterOf = (optionId: string) => optionId.slice(-1);
const selectedIds = (value: Answers[string]) => (Array.isArray(value) ? value : value ? [value] : []);

/** Where the student is now, in words: "Now on question 2 of 3." */
export function describePlace(navigation: PlayerNavigation, questions: PlayerQuestion[]): string {
  if (navigation.view === "contents") return t.effects.contents;
  if (navigation.view === "review") return t.effects.review;
  const index = Math.max(0, questions.findIndex((question) => question.id === navigation.questionId));
  return t.effects.question(index + 1, questions.length);
}

/** The open question and its answer, read when nothing in the question area has focus. */
export function describeSession({ navigation, answers }: MockSession, questions: PlayerQuestion[]): string {
  const place = describePlace(navigation, questions);
  if (navigation.view !== "question") {
    return `${place} ${t.mock.answeredCount(questions.filter((question) => answerState(answers[question.id])).length, questions.length)}`;
  }
  const question = questions.find((item) => item.id === navigation.questionId) ?? questions[0];
  const selected = selectedIds(answers[question.id]).map(letterOf);
  return `${place} ${question.prompt} ${selected.length ? t.mock.selected(selected.join(", ")) : t.mock.noneSelected}`;
}

/**
 * The mock attempt: a question, the list of questions or Review, as the player
 * shows them, with Previous and Next. Every control here can be reached by the
 * focus actions (move to the next or previous control, activate).
 */
export function MockQuestions({ ref, questions, session, onNavigate, onAnswer, onStep }: {
  ref?: Ref<HTMLElement>;
  questions: PlayerQuestion[];
  session: MockSession;
  onNavigate: (navigation: PlayerNavigation) => void;
  onAnswer: (questionId: string, value: string | string[]) => void;
  onStep: (direction: "next" | "prev") => void;
}) {
  const { navigation, answers } = session;
  const index = Math.max(0, questions.findIndex((question) => question.id === navigation.questionId));
  const question = questions[index];
  const options = (question?.options ?? []).map((option) => (typeof option === "string" ? { id: option, text: option } : option));

  return (
    <section ref={ref} aria-labelledby="input-practice-questions" className="flex flex-col gap-5 rounded-lg border-2 border-border p-5">
      <div className="flex flex-col gap-1">
        <h2 id="input-practice-questions" className="text-2xl font-extrabold">{t.mock.heading}</h2>
        <p className="text-base">{t.mock.note}</p>
      </div>

      {navigation.view === "question" && question ? (
        question.kind === "multi" ? (
          <MultipleResponseQuestion
            key={question.id}
            questionNumber={index + 1}
            questionCount={questions.length}
            stem={question.prompt}
            options={options}
            selectedOptionIds={selectedIds(answers[question.id])}
            onSelectionChange={(optionId, selected) => {
              const current = selectedIds(answers[question.id]);
              const next = selected ? [...current, optionId] : current.filter((id) => id !== optionId);
              onAnswer(question.id, options.map((option) => option.id).filter((id) => next.includes(id)));
            }}
          />
        ) : (
          <MultipleChoiceQuestion
            key={question.id}
            questionNumber={index + 1}
            questionCount={questions.length}
            stem={question.prompt}
            options={options}
            value={typeof answers[question.id] === "string" ? (answers[question.id] as string) : null}
            onValueChange={(optionId) => onAnswer(question.id, optionId)}
          />
        )
      ) : (
        <div className="flex flex-col gap-3">
          <h3 className="text-xl font-bold">{navigation.view === "review" ? t.mock.reviewHeading : t.mock.contentsHeading}</h3>
          <p>{t.mock.answeredCount(questions.filter((item) => answerState(answers[item.id])).length, questions.length)}</p>
          <ul className="flex flex-col gap-2">
            {questions.map((item, position) => {
              const answered = answerState(answers[item.id]);
              return (
                <li key={item.id} className="flex flex-wrap items-center gap-3">
                  <Button
                    variant="outline-strong"
                    size="exam"
                    onClick={() => onNavigate({ ...navigation, questionId: item.id, view: "question" })}
                  >
                    {t.mock.open(position + 1)}
                  </Button>
                  <span className="flex items-center gap-2">
                    {answered ? <CircleCheck aria-hidden className="size-5" /> : <CircleDashed aria-hidden className="size-5" />}
                    {answered ? t.mock.answered : t.mock.unanswered}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-3 border-t-2 border-border pt-4">
        <Button variant="outline-strong" size="exam" onClick={() => onStep("prev")} disabled={navigation.view === "contents"}>
          {practiceInput.controls.shortcutActions.prevQuestion}
        </Button>
        <Button variant="outline-strong" size="exam" onClick={() => onStep("next")} disabled={navigation.view === "review"}>
          {practiceInput.controls.shortcutActions.nextQuestion}
        </Button>
      </div>
    </section>
  );
}
