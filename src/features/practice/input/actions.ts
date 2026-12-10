import { kindOf, nameOf } from "@/lib/a11y/actionFeedback";
import { announce } from "@/shared/a11y/announcer";
import type { Answers, PlayerNavigation, PlayerQuestion } from "@/shared/ui/patterns/exam/assessment-player-types";
import { practiceInput as t } from "./inputStrings";

/**
 * What a gesture or one of the student's shortcuts can do in the player, by the
 * desktop exam app's names (`shared/domain/gestures.ts`): move to the next or
 * previous question, select option A–D of the current question, read what has
 * focus, or (built-in gesture settings only) move to the next option.
 */
export type PlayerAction = "next" | "prev" | "confirm" | "optionA" | "optionB" | "optionC" | "optionD" | "read";

/** What an action can see and change in the player. */
export interface ActionTarget {
  questions: PlayerQuestion[];
  navigation: PlayerNavigation;
  navigate: (next: PlayerNavigation) => void;
  answers: Answers;
  change: (questionId: string, value: string | string[]) => void;
}

const OPTION_INDEX: Partial<Record<PlayerAction, number>> = { optionA: 0, optionB: 1, optionC: 2, optionD: 3 };
const letter = (index: number) => String.fromCharCode(65 + index);
const optionIds = (question: PlayerQuestion) =>
  (question.options ?? []).map((option) => (typeof option === "string" ? option : option.id));

/**
 * READ_FOCUSED_CONTENT: says what has focus through the live region, so a screen
 * reader or the page's own read aloud speaks it, without activating anything.
 * With nothing focused it reads the screen's heading.
 */
export function readFocusedContent(): void {
  const focused = document.activeElement;
  const target =
    focused instanceof HTMLElement && focused !== document.body
      ? focused
      : document.querySelector<HTMLElement>("main h1, h1");
  if (!target) return;
  const text = describeContent(target);
  if (text) announce(text);
}

/** What READ_FOCUSED_CONTENT says for `target`: its name, kind and state, such as "B. Radio button. Selected". */
export function describeContent(target: HTMLElement): string {
  const checked = target.getAttribute("aria-checked") ?? (target instanceof HTMLInputElement && (target.type === "radio" || target.type === "checkbox") ? String(target.checked) : null);
  const pressed = target.getAttribute("aria-pressed");
  const disabled = target.getAttribute("aria-disabled") === "true" || ("disabled" in target && target.disabled === true);
  return [
    nameOf(target),
    kindOf(target),
    checked === null ? "" : checked === "true" ? t.read.selected : t.read.notSelected,
    pressed === "true" ? t.read.pressed : pressed === "false" ? t.read.notPressed : "",
    disabled ? t.read.unavailable : "",
  ]
    .filter(Boolean)
    .join(". ");
}

/**
 * Carries out an editing action (everything except "read"). The caller decides
 * whether editing is allowed. Next and previous move through Contents, the
 * questions and Review. An option action selects that option of a single-choice
 * question and toggles it in a multiple-response one; an option the question
 * lacks does nothing, and so does any option action on an essay or coding question.
 */
export function applyPlayerAction(action: PlayerAction, target: ActionTarget): void {
  const { questions, navigation, navigate } = target;
  const currentIndex = Math.max(0, questions.findIndex((q) => q.id === navigation.questionId));
  const question = navigation.view === "question" ? questions[currentIndex] : undefined;
  const goTo = (index: number) => {
    if (questions[index]) navigate({ ...navigation, questionId: questions[index].id, view: "question" });
  };
  if (action === "next") {
    if (navigation.view === "contents") goTo(0);
    else if (navigation.view === "question" && currentIndex === questions.length - 1) navigate({ ...navigation, view: "review" });
    else if (navigation.view === "question") goTo(currentIndex + 1);
    return;
  }
  if (action === "prev") {
    if (navigation.view === "review") goTo(questions.length - 1);
    else if (navigation.view === "question" && currentIndex === 0) navigate({ ...navigation, view: "contents" });
    else if (navigation.view === "question") goTo(currentIndex - 1);
    return;
  }
  if (action === "read" || !question || (question.kind !== "single" && question.kind !== "multi")) return;
  const ids = optionIds(question);
  const current = target.answers[question.id];
  if (action === "confirm") {
    if (question.kind === "multi" || !ids.length) return;
    const index = (ids.indexOf(typeof current === "string" ? current : "") + 1) % ids.length;
    announce(t.answerSelected(letter(index)));
    target.change(question.id, ids[index]);
    return;
  }
  const index = OPTION_INDEX[action];
  if (index === undefined || !ids[index]) return;
  const id = ids[index];
  if (question.kind === "single") {
    announce(t.answerSelected(letter(index)));
    target.change(question.id, id);
    return;
  }
  const selected = Array.isArray(current) ? current : typeof current === "string" && current ? [current] : [];
  const next = selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id];
  // In displayed order, like the player's own checkboxes.
  const ordered = ids.filter((item) => next.includes(item));
  target.change(question.id, ordered);
  // One announcement: a second call would replace the first before it is heard.
  const change = next.includes(id) ? t.answerSelected(letter(index)) : t.answerDeselected(letter(index));
  announce(`${change}, ${t.selectedCount(ordered.length)}`);
}

const FOCUSABLE = [
  "a[href]", "button", "input:not([type=hidden])", "select", "textarea", "summary",
  "[tabindex]", "[contenteditable]:not([contenteditable=false])",
].join(",");

function tabbable(element: HTMLElement): boolean {
  if (element.tabIndex < 0 || element.matches(":disabled") || element.closest("[inert], [aria-hidden=true], [hidden]")) return false;
  return element.getClientRects().length > 0;
}

/**
 * Moves focus to the next (1) or previous (-1) control in Tab order, wrapping at
 * either end. Controls behind an open modal are hidden from assistive technology,
 * so focus stays inside the modal.
 */
export function moveFocus(direction: 1 | -1, root: ParentNode = document): HTMLElement | null {
  const controls = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(tabbable);
  if (!controls.length) return null;
  const current = document.activeElement instanceof HTMLElement ? controls.indexOf(document.activeElement) : -1;
  const next =
    current < 0
      ? direction === 1 ? controls[0] : controls[controls.length - 1]
      : controls[(current + direction + controls.length) % controls.length];
  next.focus();
  return next;
}
