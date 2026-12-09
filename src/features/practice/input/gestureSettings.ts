import type { GestureConfig } from "@/api/gestureConfig";
import type { PlayerAction } from "./actions";

/**
 * Hand gestures in a practice attempt, ported from the desktop exam app
 * (`shared/domain/gestures.ts`, `lib/gesture/configuration.ts`, `gate.ts`,
 * `submitHold.ts`, `handPresence.ts`), so the university's one gesture
 * configuration behaves the same on the web as in an exam.
 */

/** Gestures the recognizer can produce, by the exam service's gesture code. */
export type RecognizedGesture = "OPEN_PALM" | "CLOSED_FIST" | "THUMB_UP" | "THUMB_DOWN" | "TWO_FINGERS" | "ONE_FINGER";

/** How gesture input behaves. Keyboard input is available whatever these say. */
export interface GestureSettings {
  /** False: gesture input is not offered. */
  enabled: boolean;
  /** Lowest recognizer confidence (0–1) that counts as the gesture. */
  minScore: number;
  holdMs: number;
  cooldownMs: number;
  /** The hand must leave a gesture before that gesture can act again. */
  requireRelease: boolean;
  bindings: Partial<Record<RecognizedGesture, PlayerAction>>;
}

/** BR-19: a closed fist held steadily for five seconds asks to submit. The fist is reserved for this. */
export const SUBMIT_HOLD_GESTURE: RecognizedGesture = "CLOSED_FIST";
export const SUBMIT_HOLD_MS = 5_000;

/** The built-in behaviour, used when the university's configuration cannot be read. */
export const DEFAULT_GESTURE_SETTINGS: GestureSettings = {
  enabled: true,
  minScore: 0.7,
  holdMs: 0,
  cooldownMs: 1200,
  requireRelease: false,
  bindings: { OPEN_PALM: "next", THUMB_DOWN: "prev", THUMB_UP: "confirm" },
};

const RECOGNIZED: readonly string[] = ["OPEN_PALM", "CLOSED_FIST", "THUMB_UP", "THUMB_DOWN", "TWO_FINGERS", "ONE_FINGER"];

/** Exam service action codes the player offers. */
const ACTIONS: Readonly<Record<string, PlayerAction>> = {
  NEXT_ITEM: "next",
  PREVIOUS_ITEM: "prev",
  TOGGLE_OPTION_A: "optionA",
  TOGGLE_OPTION_B: "optionB",
  TOGGLE_OPTION_C: "optionC",
  TOGGLE_OPTION_D: "optionD",
  READ_FOCUSED_CONTENT: "read",
};

/**
 * The settings a university's configuration gives the player. Disabled bindings,
 * the reserved fist and anything the player cannot honour do nothing. With no
 * usable binding, gesture input is not offered.
 */
export function gestureSettingsFrom(
  configuration: Pick<GestureConfig, "isEnabled" | "confidenceThreshold" | "holdDurationMs" | "cooldownMs" | "requireRelease"> & {
    bindings: readonly Pick<GestureConfig["bindings"][number], "gestureCode" | "actionCode" | "isEnabled">[];
  },
): GestureSettings {
  const bindings: GestureSettings["bindings"] = {};
  if (configuration.isEnabled) {
    for (const { gestureCode, actionCode, isEnabled } of configuration.bindings) {
      const action = ACTIONS[actionCode];
      if (isEnabled && action && RECOGNIZED.includes(gestureCode) && gestureCode !== SUBMIT_HOLD_GESTURE) {
        bindings[gestureCode as RecognizedGesture] = action;
      }
    }
  }
  return {
    enabled: configuration.isEnabled && Object.keys(bindings).length > 0,
    minScore: configuration.confidenceThreshold,
    holdMs: configuration.holdDurationMs,
    cooldownMs: configuration.cooldownMs,
    requireRelease: configuration.requireRelease,
    bindings,
  };
}

/**
 * Decides, frame by frame, when a recognised gesture acts: at or above the
 * threshold, held for the hold duration, at least the cooldown after the last
 * action and, when release is required, only after the hand has left the
 * gesture that last acted.
 */
export function createGestureGate(settings: GestureSettings) {
  let held: { gesture: string; since: number } | null = null;
  let lastActedAt = -Infinity;
  let latched: string | null = null;
  return (gesture: string | null, score: number, now: number): PlayerAction | null => {
    const seen = gesture !== null && score >= settings.minScore ? gesture : null;
    if (seen !== latched) latched = null;
    if (seen === null) {
      held = null;
      return null;
    }
    if (held?.gesture !== seen) held = { gesture: seen, since: now };
    const action = Object.hasOwn(settings.bindings, seen) ? settings.bindings[seen as RecognizedGesture] : undefined;
    if (!action || now - held.since < settings.holdMs || now - lastActedAt < settings.cooldownMs) return null;
    if (settings.requireRelease && latched === seen) return null;
    lastActedAt = now;
    latched = seen;
    held = { gesture: seen, since: now };
    return action;
  };
}

/** What a frame did to the submit hold: it began, it ended early, or it lasted the full time. */
export type SubmitHoldEvent = "start" | "cancel" | "complete";

/** A frame or two without the fist does not end the hold. */
export const SUBMIT_HOLD_GRACE_MS = 300;

/** BR-19, frame by frame: the fist held for `holdMs` completes once; the hand must open before another hold. */
export function createSubmitHold({ minScore, holdMs = SUBMIT_HOLD_MS, graceMs = SUBMIT_HOLD_GRACE_MS }: {
  minScore: number;
  holdMs?: number;
  graceMs?: number;
}) {
  let since: number | null = null;
  let lastSeen = -Infinity;
  let spent = false;
  return (gesture: string | null, score: number, now: number): SubmitHoldEvent | null => {
    const fist = gesture === SUBMIT_HOLD_GESTURE && score >= minScore;
    if (!fist) {
      if (now - lastSeen <= graceMs) return null;
      spent = false;
      if (since === null) return null;
      since = null;
      return "cancel";
    }
    lastSeen = now;
    if (spent) return null;
    if (since === null) {
      since = now;
      return "start";
    }
    if (now - since < holdMs) return null;
    since = null;
    spent = true;
    return "complete";
  };
}

export const DEFAULT_NO_HAND_TIMEOUT_MS = 5000;
export const DEFAULT_OCCLUDED_TIMEOUT_MS = 2000;

/** Fires once when the camera stays covered, or no hand is seen, for the timeout (MSG15: back to the keyboard). */
export function createHandPresenceTracker({
  noHandTimeoutMs = DEFAULT_NO_HAND_TIMEOUT_MS,
  occludedTimeoutMs = DEFAULT_OCCLUDED_TIMEOUT_MS,
}: { noHandTimeoutMs?: number; occludedTimeoutMs?: number } = {}) {
  let lastHandSeenAt: number | null = null;
  let occludedSince: number | null = null;
  let lost = false;
  return ({ handVisible, occluded, now }: { handVisible: boolean; occluded: boolean; now: number }): boolean => {
    if (lost) return false;
    if (lastHandSeenAt === null) lastHandSeenAt = now;
    if (occluded) {
      if (occludedSince === null) occludedSince = now;
      if (now - occludedSince >= occludedTimeoutMs) return (lost = true);
    } else {
      occludedSince = null;
    }
    if (handVisible) {
      lastHandSeenAt = now;
      return false;
    }
    if (now - lastHandSeenAt >= noHandTimeoutMs) return (lost = true);
    return false;
  };
}
