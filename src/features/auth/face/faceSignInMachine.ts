import type { FaceMatch } from "@/api/auth";

export const MAX_FACE_FAILURES = 3;

/**
 * How long the student may take to confirm, counted here from when the match arrives. The server's ticket lasts 60
 * seconds; its `expiresAt` is not compared with this computer's clock, which may be wrong by more than that.
 */
export const FACE_TICKET_USABLE_MS = 55_000;

export type FaceSignInPhase =
  | "idle"
  | "opening"
  | "framing"
  | "matching"
  | "confirming"
  | "signing-in"
  | "failed";

export type FaceFailureReason =
  | "not-clear"
  | "no-match"
  | "ticket-invalid"
  | "rate-limited"
  | "unavailable"
  /** The student, or the browser for them, refused the camera. */
  | "camera-blocked"
  | "camera-open"
  /** The face detector could not be downloaded or started. */
  | "not-loaded"
  | "network"
  | "server"
  | "framing-timeout";

export interface FaceSignInState {
  phase: FaceSignInPhase;
  runId: number;
  match: FaceMatch | null;
  failure: FaceFailureReason | null;
  failures: number;
  unavailable: boolean;
}

export type FaceSignInEvent =
  | { type: "START" }
  | { type: "CAMERA_OPENED"; runId: number }
  | { type: "FRAMES_CAPTURED"; runId: number }
  | { type: "MATCHED"; runId: number; match: FaceMatch }
  | { type: "CONFIRM_YES" }
  | { type: "CONFIRM_NO" }
  | { type: "TICKET_EXPIRED"; runId: number }
  | { type: "SIGN_IN_SUCCEEDED"; runId: number }
  | { type: "FAILED"; runId: number; reason: FaceFailureReason }
  | { type: "CANCEL" };

export const initialFaceSignInState: FaceSignInState = {
  phase: "idle",
  runId: 0,
  match: null,
  failure: null,
  failures: 0,
  unavailable: false,
};

/** Whether the student can press "Try again" after a failure. */
export function canRetryFaceSignIn(state: FaceSignInState): boolean {
  return state.failure !== null && !state.unavailable && state.failures < MAX_FACE_FAILURES;
}

/** Failures another try is unlikely to fix, so the password is the better next step. */
const PASSWORD_NEXT: readonly (FaceFailureReason | null)[] = ["framing-timeout", "camera-open"];
/** Failures that say nothing about the student's face, so they do not use up one of their tries. */
const NOT_COUNTED: readonly FaceFailureReason[] = ["rate-limited", "camera-blocked"];

/** Whether focus should jump straight to the password form on this failure. */
export function shouldFocusPasswordForm(state: FaceSignInState): boolean {
  if (state.phase !== "failed") return false;
  return !canRetryFaceSignIn(state) || PASSWORD_NEXT.includes(state.failure);
}

export function faceSignInReducer(
  state: FaceSignInState,
  event: FaceSignInEvent,
): FaceSignInState {
  switch (event.type) {
    case "START": {
      if (state.unavailable || state.phase === "signing-in") return state;
      if (state.failures >= MAX_FACE_FAILURES) return state;
      return {
        ...state,
        phase: "opening",
        runId: state.runId + 1,
        match: null,
        failure: null,
      };
    }

    case "CAMERA_OPENED": {
      if (event.runId !== state.runId || state.phase !== "opening") return state;
      return { ...state, phase: "framing" };
    }

    case "FRAMES_CAPTURED": {
      if (event.runId !== state.runId || (state.phase !== "opening" && state.phase !== "framing")) {
        return state;
      }
      return { ...state, phase: "matching" };
    }

    case "MATCHED": {
      if (event.runId !== state.runId || state.phase !== "matching") return state;
      return { ...state, phase: "confirming", match: event.match, failure: null };
    }

    case "CONFIRM_YES": {
      if (state.phase !== "confirming" || !state.match) return state;
      return { ...state, phase: "signing-in" };
    }

    case "CONFIRM_NO": {
      if (state.phase !== "confirming") return state;
      return {
        ...state,
        phase: "idle",
        runId: state.runId + 1,
        match: null,
        failure: null,
      };
    }

    case "TICKET_EXPIRED": {
      if (event.runId !== state.runId || state.phase !== "confirming") return state;
      return {
        ...state,
        phase: "failed",
        runId: state.runId + 1,
        match: null,
        failure: "ticket-invalid",
        failures: state.failures + 1,
      };
    }

    case "SIGN_IN_SUCCEEDED": {
      if (event.runId !== state.runId || state.phase !== "signing-in") return state;
      return {
        ...state,
        phase: "idle",
        match: null,
        failure: null,
        failures: 0,
      };
    }

    case "FAILED": {
      if (event.runId !== state.runId) return state;
      if (state.phase === "idle" || state.phase === "failed") return state;
      return {
        ...state,
        phase: "failed",
        runId: state.runId + 1,
        match: null,
        failure: event.reason,
        failures: NOT_COUNTED.includes(event.reason) ? state.failures : state.failures + 1,
        unavailable: state.unavailable || event.reason === "unavailable",
      };
    }

    case "CANCEL": {
      if (
        state.phase === "opening" ||
        state.phase === "framing" ||
        state.phase === "matching" ||
        state.phase === "confirming"
      ) {
        return {
          ...state,
          phase: "idle",
          runId: state.runId + 1,
          match: null,
          failure: null,
        };
      }
      return state;
    }

    default:
      return state;
  }
}
