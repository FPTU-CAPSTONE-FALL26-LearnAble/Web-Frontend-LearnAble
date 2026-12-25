import { HttpResponse, delay, http } from "msw";
import { mockUser } from "@/mocks/fixtures";

/**
 * Offline stand-in for face sign-in (`POST /auth/face/match` and
 * `POST /auth/face/confirm`), used only when `VITE_USE_MSW=true`. No picture
 * leaves the browser and none is looked at: the scenario decides the answer.
 *
 * Pick one in the browser console; it stays until changed:
 *   localStorage.setItem("learnable.mock.face", "no-match")
 *
 * `Purpose=Web` is what the backend has been asked for, not something it has:
 * today it only recognises students with an exam opening soon. A request
 * without it is refused here the same way.
 */
export const FACE_SCENARIOS = [
  "match",
  "no-match",
  "not-clear",
  /** Refused as too busy every time. */
  "rate-limited",
  /** Too busy three times, then a match. */
  "busy",
  "unavailable",
  /** Matches, but the ticket has run out by the time it is confirmed. */
  "expired-ticket",
  /** Answers after 2.5 seconds. */
  "slow",
] as const;
export type FaceScenario = (typeof FACE_SCENARIOS)[number];

export const FACE_SCENARIO_KEY = "learnable.mock.face";
const BUSY_REFUSALS = 3;
const TICKET_MS = 60_000;
const MAX_FRAME_BYTES = 300 * 1024;

const scenario = (): FaceScenario => {
  const chosen = localStorage.getItem(FACE_SCENARIO_KEY);
  return FACE_SCENARIOS.find((name) => name === chosen) ?? "match";
};

const ok = <T,>(data: T, message: string) =>
  HttpResponse.json({ success: true, message, data, errors: null });
const fail = (status: number, code: string, message: string) =>
  HttpResponse.json({ success: false, message, data: null, errors: [code] }, { status });
const unavailable = () => fail(503, "FACE_UNAVAILABLE", "Face sign-in is unavailable.");

/** 64 hexadecimal characters, as the backend makes them. */
const newTicket = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase();

/** `issueTokens` makes the same answer as the mock password sign-in. */
export function faceSignInHandlers(issueTokens: () => object) {
  /** Ticket to the time it runs out. */
  const tickets = new Map<string, number>();
  let busyLeft = BUSY_REFUSALS;

  return [
    http.post("*/auth/face/match", async ({ request }) => {
      const form = await request.formData();
      const now = scenario();
      await delay(now === "slow" ? 2500 : 400);
      if (now === "unavailable") return unavailable();
      if (now !== "busy") busyLeft = BUSY_REFUSALS;
      if (now === "rate-limited" || (now === "busy" && busyLeft-- > 0)) {
        return fail(429, "FACE_RATE_LIMITED", "Face sign-in rate limit reached. Please retry later.");
      }
      busyLeft = BUSY_REFUSALS;

      const frames = form.getAll("Frames");
      const usable = frames.every(
        (frame) => typeof frame !== "string" && frame.type === "image/jpeg" && frame.size > 0 && frame.size <= MAX_FRAME_BYTES,
      );
      if (now === "not-clear" || frames.length < 3 || frames.length > 5 || !usable) {
        return fail(422, "FACE_NOT_CLEAR", "Provide 3 to 5 JPEG frames, at most 300 KB each.");
      }
      if (now === "no-match" || form.get("Purpose") !== "Web") {
        return fail(401, "FACE_NO_MATCH", "Face sign-in failed. Try again or use password sign-in.");
      }

      const ticket = newTicket();
      const expiresAt = Date.now() + (now === "expired-ticket" ? -1000 : TICKET_MS);
      tickets.set(ticket, expiresAt);
      return ok(
        {
          ticket,
          expiresAt: new Date(expiresAt).toISOString(),
          displayName: mockUser.fullName,
          userCode: "SE1234",
          universityName: "FPT University",
        },
        "Face matched",
      );
    }),

    http.post("*/auth/face/confirm", async ({ request }) => {
      const { ticket = "" } = (await request.json()) as { ticket?: string };
      await delay(200);
      if (scenario() === "unavailable") return unavailable();
      const expiresAt = tickets.get(ticket);
      tickets.delete(ticket); // Works once, whatever the answer.
      if (expiresAt === undefined || expiresAt <= Date.now()) {
        return fail(401, "FACE_TICKET_INVALID", "The face sign-in ticket is invalid or has expired.");
      }
      return ok(issueTokens(), "Login successful");
    }),
  ];
}
