import type { PlayerControls } from "@/shared/ui/patterns/exam/AssessmentPlayerControlsHelp";
import type { GestureSettings, RecognizedGesture } from "./gestureSettings";
import { practiceInput } from "./inputStrings";
import type { InputMode } from "./useGestureInput";
import { sameChord, userShortcutBindings, type KeyChord, type UserShortcut } from "./userShortcuts";

const chord = (code: string, mods: Partial<Omit<KeyChord, "code">> = {}): KeyChord => ({
  ctrl: false, alt: false, shift: false, meta: false, ...mods, code,
});

/** Alt+G, listed only where gesture input is offered. */
export const GESTURE_KEY_CHORD = chord("KeyG", { alt: true });

/** "Ctrl+Shift+KeyN" as the keys the student holds: ["Ctrl", "Shift", "N"]. */
export function keyNames(value: KeyChord): string[] {
  const t = practiceInput.controls;
  const keys: string[] = [];
  if (value.ctrl) keys.push(t.modifiers.ctrl);
  if (value.alt) keys.push(t.modifiers.alt);
  if (value.shift) keys.push(t.modifiers.shift);
  if (value.meta) keys.push(t.modifiers.meta);
  keys.push(t.keys[value.code] ?? value.code.replace(/^(Key|Digit)/, ""));
  return keys;
}

/**
 * What Options → Keyboard and gestures lists for this attempt (desktop:
 * `playerControls`): the student's own shortcuts, then the player's fixed keys
 * they did not take, and the gestures in force. Built from the same settings the
 * hooks apply, so it never lists a control that does nothing.
 */
export function playerControls({ shortcuts, gestures, gestureMode }: {
  shortcuts: readonly UserShortcut[];
  gestures: GestureSettings;
  gestureMode: InputMode;
}): PlayerControls {
  const t = practiceInput.controls;
  const own = userShortcutBindings(shortcuts);
  const fixed = [
    { chord: chord("Enter", { ctrl: true, shift: true }), label: t.submit },
    { chord: chord("F1"), label: t.showList },
    ...(gestures.enabled ? [{ chord: GESTURE_KEY_CHORD, label: t.toggleGestures }] : []),
  ];
  const keyboard = [
    ...own.map((binding) => ({ action: t.shortcutActions[binding.action], keys: keyNames(binding.chord) })),
    ...fixed
      .filter((item) => !own.some((binding) => sameChord(binding.chord, item.chord)))
      .map((item) => ({ action: item.label, keys: keyNames(item.chord) })),
  ];
  const bound = (Object.entries(gestures.bindings) as [RecognizedGesture, keyof typeof t.gestureActions | undefined][])
    .filter((entry): entry is [RecognizedGesture, keyof typeof t.gestureActions] => entry[1] !== undefined);
  const offered = gestures.enabled && bound.length > 0;
  return {
    keyboard,
    gestures: offered
      ? [
          ...bound.map(([gesture, action]) => ({ action: t.gestureActions[action], gesture: t.gestures[gesture] })),
          { action: t.submitHold.action, gesture: t.submitHold.gesture },
        ]
      : null,
    notes: offered && gestureMode === "keyboard" ? [t.gesturesSwitchedOff] : [],
  };
}
