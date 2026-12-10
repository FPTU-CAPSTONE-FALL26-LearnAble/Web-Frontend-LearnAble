import type { PlayerAction } from "@/features/practice/input/actions";
import { SUBMIT_HOLD_GESTURE, type GestureSettings, type RecognizedGesture } from "@/features/practice/input/gestureSettings";
import { practiceInput } from "@/features/practice/input/inputStrings";
import { keyNames } from "@/features/practice/input/playerControls";
import {
  sameChord,
  userShortcutBindings,
  type KeyChord,
  type ShortcutAction,
  type UserShortcut,
} from "@/features/practice/input/userShortcuts";

/**
 * What the Input practice page lets a student try: the actions a practice
 * attempt honours, by the same names (`input/actions.ts`, `input/userShortcuts.ts`)
 * so nothing here is invented. "Pause or play the recording" is left out because
 * practice questions have no recordings yet; the player ignores it too.
 */
export type PracticeAction = PlayerAction |"nextItem" | "prevItem" | "activate" | "submit";

/** In the order the page lists them: moving, answering, reading, focus, then submitting. */
export const PRACTICE_ACTIONS: readonly PracticeAction[] = [
  "next", "prev",
  "optionA", "optionB", "optionC", "optionD", "confirm",
  "read",
  "nextItem", "prevItem", "activate",
  "submit",
];

/** A student's shortcut and the practice action it carries out. */
export const FROM_SHORTCUT: Readonly<Partial<Record<ShortcutAction, PracticeAction>>> = {
  nextQuestion: "next",
  prevQuestion: "prev",
  optionA: "optionA",
  optionB: "optionB",
  optionC: "optionC",
  optionD: "optionD",
  read: "read",
  nextItem: "nextItem",
  prevItem: "prevItem",
  activate: "activate",
};

/** The player's fixed submit key (`isSubmitKey`): Ctrl+Shift+Enter. */
export const SUBMIT_CHORD: KeyChord = { ctrl: true, alt: false, shift: true, meta: false, code: "Enter" };

/** The action's name, as the player's own list of controls words it. */
export function actionLabel(action: PracticeAction): string {
  const t = practiceInput.controls;
  switch (action) {
    case "next":
      return t.shortcutActions.nextQuestion;
    case "prev":
      return t.shortcutActions.prevQuestion;
    case "confirm":
      return t.gestureActions.confirm;
    case "submit":
      return t.submit;
    default:
      return t.shortcutActions[action];
  }
}

/** One row of the page's list: what the action is called and every way in. */
export interface ActionControl {
  action: PracticeAction;
  label: string;
  /** The keys the student holds, such as ["Ctrl", "Right arrow"]; null when no key does it. */
  keys: string[] | null;
  /** Gestures that do it straight away. */
  gestures: RecognizedGesture[];
  /** True for submit while gestures are offered: the closed fist, held for five seconds. */
  holdGesture: boolean;
}

/**
 * Every practice action with the keys and gestures that do it in an attempt:
 * the student's own shortcuts, the player's fixed submit key unless a shortcut
 * took it, and the gestures in force.
 */
export function inputControls({ shortcuts, gestures }: {
  shortcuts: readonly UserShortcut[];
  gestures: GestureSettings;
}): ActionControl[] {
  const own = userShortcutBindings(shortcuts);
  const submitTaken = own.some((binding) => sameChord(binding.chord, SUBMIT_CHORD));
  const bound = gestures.enabled
    ? (Object.entries(gestures.bindings) as [RecognizedGesture, PlayerAction | undefined][])
    : [];
  return PRACTICE_ACTIONS.map((action) => {
    const shortcut = own.find((binding) => FROM_SHORTCUT[binding.action] === action);
    const chord = shortcut?.chord ?? (action === "submit" && !submitTaken ? SUBMIT_CHORD : null);
    return {
      action,
      label: actionLabel(action),
      keys: chord ? keyNames(chord) : null,
      gestures: bound.filter(([, bindingAction]) => bindingAction === action).map(([gesture]) => gesture),
      holdGesture: action === "submit" && gestures.enabled,
    };
  });
}

/** The gestures a student can simulate, each with the action it does, in the order the list shows them. */
export function simulatedGestures(gestures: GestureSettings): { gesture: RecognizedGesture; action: PracticeAction; hold: boolean }[] {
  if (!gestures.enabled) return [];
  const rows = inputControls({ shortcuts: [], gestures });
  return [
    ...rows.flatMap((row) => row.gestures.map((gesture) => ({ gesture, action: row.action, hold: false }))),
    { gesture: SUBMIT_HOLD_GESTURE, action: "submit" as const, hold: true },
  ];
}
