import { useEffect, useMemo, useRef } from "react";
import { kindOf, nameOf } from "@/lib/a11y/actionFeedback";
import { announce } from "@/shared/a11y/announcer";
import {
  keyNames,
  matchShortcut,
  userShortcutBindings,
  type SavedShortcut,
  type ShortcutAction,
} from "@/shared/a11y/userShortcuts";
import { vi } from "@/shared/strings/vi";
import type { PlayerControls } from "@/shared/ui/patterns/exam/AssessmentPlayerOptions";
import type {
  Answer,
  Answers,
  PlayerNavigation,
  PlayerQuestion,
} from "@/shared/ui/patterns/exam/assessment-player-types";

/** The practice screen as a shortcut sees and changes it. */
export interface ShortcutTarget {
  questions: PlayerQuestion[];
  navigation: PlayerNavigation;
  navigate: (next: PlayerNavigation) => void;
  answers: Answers;
  answer: (questionId: string, value: Answer) => void;
}

const OPTION_INDEX: Partial<Record<ShortcutAction, number>> = { optionA: 0, optionB: 1, optionC: 2, optionD: 3 };
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Activating these with a shortcut is what Enter or Space would do on them. */
const ACTIVATABLE =
  "button, a[href], summary, input[type=checkbox], input[type=radio], [role=button], [role=link], [role=checkbox], [role=radio], [role=switch], [role=tab], [role=menuitem], [role=option]";

const FOCUSABLE = [
  "a[href]", "button", "input:not([type=hidden])", "select", "textarea", "summary",
  "[tabindex]", "[contenteditable]:not([contenteditable=false])",
].join(",");

const DIALOG = "[role=dialog], [role=alertdialog]";

/** Any open dialog pauses answering and moving between questions, as the ones the host knows about do. */
const modalOpen = () => Boolean(document.querySelector(DIALOG));

/**
 * Moves focus to the next (1) or previous (-1) control in Tab order, wrapping
 * at either end. Inside an open modal, focus stays in the modal.
 */
export function moveFocus(direction: 1 | -1): HTMLElement | null {
  const root: ParentNode = document.querySelector(DIALOG) ?? document;
  const controls = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (element) =>
      element.tabIndex >= 0 &&
      !element.matches(":disabled") &&
      !element.closest("[inert], [aria-hidden=true], [hidden]") &&
      element.getClientRects().length > 0,
  );
  if (!controls.length) return null;
  const current = document.activeElement instanceof HTMLElement ? controls.indexOf(document.activeElement) : -1;
  const next =
    current < 0
      ? direction === 1 ? controls[0] : controls[controls.length - 1]
      : controls[(current + direction + controls.length) % controls.length];
  next.focus();
  return next;
}

/** Says what has focus, without activating it; with nothing focused, the screen's heading. */
function readFocused() {
  const focused = document.activeElement;
  const element =
    focused instanceof HTMLElement && focused !== document.body
      ? focused
      : document.querySelector<HTMLElement>("main h2, main h1, h1");
  if (!element) return;
  const name = nameOf(element);
  const kind = kindOf(element);
  const text = vi.app.feedback.focused(name, kind);
  if (text) announce(text);
}

/** Pauses the recording on screen, or plays it when none is playing. */
function toggleAudio() {
  const recordings = [...document.querySelectorAll<HTMLAudioElement>("main audio")];
  const playing = recordings.find((audio) => !audio.paused);
  if (playing) playing.pause();
  else void recordings[0]?.play().catch(() => undefined);
}

/** Next and previous move through Contents, the questions and Review, as the pager does. */
function move(direction: 1 | -1, { questions, navigation, navigate }: ShortcutTarget) {
  const index = Math.max(0, questions.findIndex((question) => question.id === navigation.questionId));
  const goTo = (at: number) => {
    if (questions[at]) navigate({ ...navigation, questionId: questions[at].id, view: "question" });
  };
  if (direction === 1) {
    if (navigation.view === "contents") goTo(0);
    else if (navigation.view === "question" && index === questions.length - 1) navigate({ ...navigation, view: "review" });
    else if (navigation.view === "question") goTo(index + 1);
  } else {
    if (navigation.view === "review") goTo(questions.length - 1);
    else if (navigation.view === "question" && index === 0) navigate({ ...navigation, view: "contents" });
    else if (navigation.view === "question") goTo(index - 1);
  }
}

/**
 * Selects the n-th displayed option of a single-choice question, or toggles it
 * in a multiple-response one. Questions answered by typing ignore it, as does
 * an option the question lacks.
 */
function chooseOption(position: number, { questions, navigation, answers, answer }: ShortcutTarget) {
  if (navigation.view !== "question") return;
  const question = questions.find((item) => item.id === navigation.questionId);
  if (!question || (question.kind !== "single" && question.kind !== "multi")) return;
  const options = (question.options ?? []).map((option) =>
    typeof option === "string" ? { id: option, text: option, disabled: false } : option,
  );
  const option = options[position];
  if (!option || option.disabled) return;
  const letter = LETTERS[position];
  if (question.kind === "single") {
    announce(vi.announce.answerSelected(letter));
    answer(question.id, option.id);
    return;
  }
  const current = answers[question.id];
  const selected = Array.isArray(current) ? current : current ? [current] : [];
  const next = selected.includes(option.id) ? selected.filter((id) => id !== option.id) : [...selected, option.id];
  // In displayed order, like the player's own checkboxes.
  answer(question.id, options.map((item) => item.id).filter((id) => next.includes(id)));
  announce(next.includes(option.id) ? vi.announce.answerSelected(letter) : vi.announce.answerDeselected(letter));
}

function perform(action: ShortcutAction, target: ShortcutTarget, locked: boolean) {
  const editing = !locked && !modalOpen();
  const option = OPTION_INDEX[action];
  if (option !== undefined) {
    if (editing) chooseOption(option, target);
    return;
  }
  switch (action) {
    case "nextQuestion":
      if (editing) move(1, target);
      return;
    case "prevQuestion":
      if (editing) move(-1, target);
      return;
    case "read":
      readFocused();
      return;
    case "toggleAudio":
      toggleAudio();
      return;
    case "nextItem":
      moveFocus(1);
      return;
    case "prevItem":
      moveFocus(-1);
      return;
    case "activate": {
      const focused = document.activeElement;
      // Submitting is never one key press: the submit button opens its confirmation.
      if (focused instanceof HTMLElement && focused.matches(ACTIVATABLE) && !focused.matches(":disabled")) focused.click();
      return;
    }
  }
}

/**
 * The student's own keyboard shortcuts (FR-52) in a practice attempt, the same
 * ones the desktop exam app applies. A matching key press is taken before the
 * page sees it. Answering and moving between questions pause while `locked`
 * (submitting, time up) or a modal is open; reading, audio and moving or
 * activating focus always work, as Tab and Enter do. A held key acts once.
 *
 * F1 (never a student's key: F-keys cannot be bound) opens or closes the list
 * of these controls.
 */
export function usePracticeShortcuts({
  shortcuts,
  target,
  locked,
  onControlsKey,
}: {
  shortcuts: readonly SavedShortcut[];
  target: ShortcutTarget;
  /** Answering and moving between questions pause: submitting, time up, or a dialog of the host open. */
  locked: boolean;
  onControlsKey: () => void;
}): PlayerControls {
  const bindings = useMemo(() => userShortcutBindings(shortcuts), [shortcuts]);
  // The listener stays attached; it always reads the latest state.
  const latest = useRef({ target, locked, onControlsKey });
  latest.current = { target, locked, onControlsKey };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // `key` as well: some keyboards and test tools report no code for F1.
      if ((event.code === "F1" || event.key === "F1") && !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey) {
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) latest.current.onControlsKey();
        return;
      }
      const binding = matchShortcut(bindings, {
        code: event.code,
        ctrlKey: event.ctrlKey,
        altKey: event.altKey,
        shiftKey: event.shiftKey,
        metaKey: event.metaKey,
        target: event.target,
        altGraph: event.getModifierState?.("AltGraph"),
      });
      if (!binding) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) perform(binding.action, latest.current.target, latest.current.locked);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [bindings]);

  return useMemo(() => {
    const strings = vi.exam.player;
    return {
      keyboard: [
        ...bindings.map(({ chord, action }) => ({ action: strings.shortcutActions[action], keys: keyNames(chord) })),
        { action: strings.controlsShowList, keys: ["F1"] },
      ],
      // Hand gestures are a desktop exam feature; practice on the web has none.
      gestures: null,
    };
  }, [bindings]);
}
