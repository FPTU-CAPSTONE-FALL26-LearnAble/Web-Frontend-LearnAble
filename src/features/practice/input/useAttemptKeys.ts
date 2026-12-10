import { useEffect, useMemo, useRef } from "react";
import { applyPlayerAction, moveFocus, readFocusedContent, type ActionTarget, type PlayerAction } from "./actions";
import { matchShortcut, userShortcutBindings, type ShortcutAction, type UserShortcut } from "./userShortcuts";

/** Shortcuts that answer or move between questions do what the matching gesture does. */
const AS_ACTION: Partial<Record<ShortcutAction, PlayerAction>> = {
  nextQuestion: "next",
  prevQuestion: "prev",
  optionA: "optionA",
  optionB: "optionB",
  optionC: "optionC",
  optionD: "optionD",
};

/** Activating these with a shortcut is what Enter or Space would do on them. */
export const ACTIVATABLE =
  "button, a[href], summary, input[type=checkbox], input[type=radio], [role=button], [role=link], [role=checkbox], [role=radio], [role=switch], [role=tab], [role=menuitem], [role=option]";

/**
 * The student's own keyboard shortcuts during a practice attempt (desktop:
 * `useAttemptShortcuts`). A matching key press is taken from the page before
 * anything else sees it, so the student's choice wins over the player's built-in
 * keys. Answering and moving between questions act only while `blocked` is
 * false; reading and moving or activating focus always work, as Tab and Enter
 * do. A held key acts once.
 */
export function useAttemptShortcuts({ shortcuts, enabled, blocked, target }: {
  shortcuts: readonly UserShortcut[];
  /** False once the attempt is closed. */
  enabled: boolean;
  blocked: boolean;
  target: ActionTarget;
}) {
  const bindings = useMemo(() => userShortcutBindings(shortcuts), [shortcuts]);
  const latest = useRef({ blocked, target });
  latest.current = { blocked, target };

  useEffect(() => {
    if (!enabled || !bindings.length) return;
    const onKeyDown = (event: KeyboardEvent) => {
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
      if (!event.repeat) perform(binding.action, latest.current);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [enabled, bindings]);
}

function perform(action: ShortcutAction, { blocked, target }: { blocked: boolean; target: ActionTarget }) {
  const mapped = AS_ACTION[action];
  if (mapped) {
    if (!blocked) applyPlayerAction(mapped, target);
    return;
  }
  switch (action) {
    case "read":
      readFocusedContent();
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
    case "toggleAudio":
      // Practice questions have no recorded audio on the web yet.
      return;
  }
}

/** One fixed key during the attempt, acting once per press and taken before the page sees it. */
function useFixedKey({ enabled, matches, onPress, yieldsTo }: {
  enabled: boolean;
  matches: (event: KeyboardEvent) => boolean;
  onPress: () => void;
  yieldsTo?: (event: KeyboardEvent) => boolean;
}) {
  const latest = useRef({ matches, onPress, yieldsTo });
  latest.current = { matches, onPress, yieldsTo };
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const { matches: match, onPress: press, yieldsTo: yields } = latest.current;
      if (!match(event) || yields?.(event)) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) press();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [enabled]);
}

const noModifier = (event: KeyboardEvent) => !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey;

/** F1: one press opens Options on Keyboard and gestures, the next closes it. Students cannot bind F-keys. */
export const isControlsKey = (event: KeyboardEvent) => event.code === "F1" && noModifier(event);

/** Alt+G by physical key, whatever the layout. Not Alt+Shift (switches the input language) or AltGr. */
export const isGestureKey = (event: Pick<KeyboardEvent, "code" | "altKey" | "ctrlKey" | "shiftKey" | "metaKey"> & { getModifierState?: (key: string) => boolean }) =>
  event.code === "KeyG" && event.altKey && !event.ctrlKey && !event.shiftKey && !event.metaKey && !event.getModifierState?.("AltGraph");

/** Ctrl+Shift+Enter: the first press opens the submit confirmation, the second confirms it. */
export const isSubmitKey = (event: KeyboardEvent) =>
  event.code === "Enter" && event.ctrlKey && event.shiftKey && !event.altKey && !event.metaKey;

export const useControlsKey = (options: { enabled: boolean; onPress: () => void }) =>
  useFixedKey({ ...options, matches: isControlsKey });
export const useGestureKey = (options: { enabled: boolean; onPress: () => void; yieldsTo?: (event: KeyboardEvent) => boolean }) =>
  useFixedKey({ ...options, matches: isGestureKey });
export const useSubmitKey = (options: { enabled: boolean; onPress: () => void }) =>
  useFixedKey({ ...options, matches: isSubmitKey });
