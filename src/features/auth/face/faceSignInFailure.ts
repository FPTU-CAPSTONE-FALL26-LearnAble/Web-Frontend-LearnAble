import { ApiFailure } from "@/api/client";
import type { FaceFailureReason } from "./faceSignInMachine";

const REASON_BY_CODE: Readonly<Record<string, FaceFailureReason>> = {
  FACE_NOT_CLEAR: "not-clear",
  FACE_NO_MATCH: "no-match",
  FACE_TICKET_INVALID: "ticket-invalid",
  FACE_RATE_LIMITED: "rate-limited",
  FACE_UNAVAILABLE: "unavailable",
};

/** Why a match or confirm request failed, read from the backend's code rather than its wording. */
export function faceFailureFrom(error: unknown): FaceFailureReason {
  if (!(error instanceof ApiFailure)) return "server";
  for (const code of error.errors) if (Object.hasOwn(REASON_BY_CODE, code)) return REASON_BY_CODE[code];
  if (error.detail.kind === "network") return "network";
  // A backend from before face sign-in has no such address.
  if (error.detail.kind === "not_found") return "unavailable";
  return "server";
}

/** Face sign-in is shown only where the build turns it on and the browser can open a camera. */
export const faceSignInOffered = (): boolean =>
  import.meta.env.VITE_FACE_SIGN_IN === "true" && typeof navigator.mediaDevices?.getUserMedia === "function";
