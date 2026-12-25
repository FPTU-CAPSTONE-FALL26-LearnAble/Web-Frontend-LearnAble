// @vitest-environment node
// jsdom has its own File, which Node's fetch cannot read back out of a form.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { FACE_SCENARIO_KEY, faceSignInHandlers, type FaceScenario } from "./faceSignIn";

const API = "http://localhost/api/v1/auth/face";
const tokens = { accessToken: "a", refreshToken: "r", accessTokenExpiresAt: "2026-12-25T00:00:00Z" };
const server = setupServer(http.get("*/unused", () => HttpResponse.json({})));

let chosen: string | null = null;

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
beforeEach(() => {
  vi.stubGlobal("localStorage", { getItem: (key: string) => (key === FACE_SCENARIO_KEY ? chosen : null) });
  server.use(...faceSignInHandlers(() => tokens));
});
afterEach(() => {
  server.resetHandlers();
  vi.unstubAllGlobals();
  chosen = null;
});
afterAll(() => server.close());

const choose = (scenario: FaceScenario) => {
  chosen = scenario;
};

async function match({ frames = 5, type = "image/jpeg", size = 10, purpose = "Web" as string | null } = {}) {
  const body = new FormData();
  for (let i = 0; i < frames; i++) body.append("Frames", new Blob([new Uint8Array(size)], { type }), `${i}.jpg`);
  if (purpose !== null) body.append("Purpose", purpose);
  const res = await fetch(`${API}/match`, { method: "POST", body });
  return { status: res.status, body: await res.json() };
}
async function confirm(ticket: string) {
  const res = await fetch(`${API}/confirm`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ticket }),
  });
  return { status: res.status, body: await res.json() };
}

describe("mock face sign-in", () => {
  it("matches by default, and its ticket signs in once", async () => {
    const found = await match();
    expect(found.status).toBe(200);
    expect(found.body.data).toMatchObject({ displayName: expect.any(String), userCode: "SE1234", universityName: "FPT University" });
    expect(found.body.data.ticket).toMatch(/^[0-9A-F]{64}$/);

    const signedIn = await confirm(found.body.data.ticket);
    expect(signedIn).toMatchObject({ status: 200, body: { success: true, data: tokens } });
    expect(await confirm(found.body.data.ticket)).toMatchObject({ status: 401, body: { errors: ["FACE_TICKET_INVALID"] } });
  });

  it.each([
    ["no-match", 401, "FACE_NO_MATCH"],
    ["not-clear", 422, "FACE_NOT_CLEAR"],
    ["rate-limited", 429, "FACE_RATE_LIMITED"],
    ["unavailable", 503, "FACE_UNAVAILABLE"],
  ] as const)("answers %s with %i %s", async (scenario, status, code) => {
    choose(scenario);
    expect(await match()).toMatchObject({ status, body: { success: false, data: null, errors: [code] } });
  });

  it("is busy three times, then matches", async () => {
    choose("busy");
    const statuses = [];
    for (let i = 0; i < 4; i++) statuses.push((await match()).status);
    expect(statuses).toEqual([429, 429, 429, 200]);
  });

  it("refuses a ticket that has run out", async () => {
    choose("expired-ticket");
    const found = await match();
    expect(found.status).toBe(200);
    expect(await confirm(found.body.data.ticket)).toMatchObject({ status: 401, body: { errors: ["FACE_TICKET_INVALID"] } });
  });

  it.each([
    ["two frames", { frames: 2 }],
    ["six frames", { frames: 6 }],
    ["a PNG", { type: "image/png" }],
    ["a frame over 300 KB", { size: 300 * 1024 + 1 }],
  ])("refuses %s, as the backend does", async (_, request) => {
    expect(await match(request)).toMatchObject({ status: 422, body: { errors: ["FACE_NOT_CLEAR"] } });
  });

  it("recognises nobody when the request does not say it is for the web", async () => {
    expect(await match({ purpose: null })).toMatchObject({ status: 401, body: { errors: ["FACE_NO_MATCH"] } });
  });
});
