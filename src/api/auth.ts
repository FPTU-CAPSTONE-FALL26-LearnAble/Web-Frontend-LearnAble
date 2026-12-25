import { z } from "zod";
import { ApiFailure, apiMessage, envelopeFailure, request } from "@/api/client";
import type { AuthTokens } from "@/lib/auth/tokenStore";

/** API-01 — POST /auth/login */

/**
 * `universityId` scopes tenant-owned writes. It is optional so a user persisted
 * before multi-tenancy still parses until the next login.
 */
export const userSchema = z.object({
  id: z.string(),
  /** The student's code (e.g. SE1234). Optional: older backends and persisted users do not carry it. */
  userCode: z.string().optional(),
  fullName: z.string(),
  email: z.string(),
  role: z.string(),
  universityId: z.string().optional(),
  isSuperAdmin: z.boolean().optional(),
});
export type User = z.infer<typeof userSchema>;

/**
 * A system administrator belongs to no university, so the Backend sends
 * `universityId: null` for them; other roles carry their university's id.
 */
const authTokensSchema = z.object({
  universityId: z.string().nullish(),
  isSuperAdmin: z.boolean().nullish(),
  accessToken: z.string().nullable(),
  refreshToken: z.string().nullable(),
  accessTokenExpiresAt: z.string(),
});

const authResponseSchema = z.object({
  success: z.boolean(),
  message: z.string().nullable(),
  data: authTokensSchema.nullable(),
  errors: z.array(z.string()).nullable(),
});

const currentUserResponseSchema = z.object({
  success: z.boolean(),
  message: z.string().nullable(),
  data: z
    .object({
      universityId: z.string().nullish(),
      isSuperAdmin: z.boolean().nullish(),
      userId: z.string(),
      userCode: z.string().nullish(),
      fullName: z.string().nullable(),
      email: z.string().nullable(),
      role: z.string().nullable(),
    })
    .nullable(),
  errors: z.array(z.string()).nullable(),
});

/** The tokens in a sign-in answer, however the person signed in. */
function tokensFrom(response: z.infer<typeof authResponseSchema>): AuthTokens {
  if (
    !response.success ||
    !response.data?.accessToken ||
    !response.data.refreshToken
  ) {
    throw new ApiFailure({ kind: "unauthorized" }, apiMessage(response));
  }
  return {
    accessToken: response.data.accessToken,
    refreshToken: response.data.refreshToken,
    accessTokenExpiresAt: response.data.accessTokenExpiresAt,
  };
}

export async function login(body: {
  identifier: string;
  password: string;
}): Promise<AuthTokens> {
  return tokensFrom(await request("/auth/login", authResponseSchema, { method: "POST", json: body }));
}

const faceMatchSchema = z.object({
  ticket: z.string().min(1),
  displayName: z.string().trim().min(1),
  universityName: z.string().trim().min(1),
  /** Backends up to a81d4dc do not send it. */
  userCode: z.string().trim().nullish(),
});
/** Who the backend thinks is in the pictures. The ticket signs them in once, within a minute. */
export type FaceMatch = z.infer<typeof faceMatchSchema>;

const faceMatchResponseSchema = z.object({ success: z.boolean(), data: faceMatchSchema.nullable() });

/**
 * POST /auth/face/match — 3 to 5 JPEG pictures of one face. `Purpose=Web` asks
 * the backend to search every student, not only those with an exam opening
 * soon; that is still a request to the backend team, not something it does.
 */
export async function matchFace(frames: readonly Blob[], signal?: AbortSignal): Promise<FaceMatch> {
  const body = new FormData();
  frames.forEach((frame, index) => body.append("Frames", frame, `${index + 1}.jpg`));
  body.append("Purpose", "Web");
  const response = await request("/auth/face/match", faceMatchResponseSchema, { method: "POST", body, signal });
  if (!response.success || !response.data) throw envelopeFailure(response);
  return response.data;
}

/** POST /auth/face/confirm — the student said the match is them; answers like a password sign-in. */
export async function confirmFace(ticket: string): Promise<AuthTokens> {
  return tokensFrom(await request("/auth/face/confirm", authResponseSchema, { method: "POST", json: { ticket } }));
}

export async function getCurrentUser(): Promise<User> {
  const response = await request("/auth/me", currentUserResponseSchema);
  if (!response.success || !response.data) {
    throw new ApiFailure({ kind: "unauthorized" }, apiMessage(response));
  }
  return {
    id: response.data.userId,
    userCode: response.data.userCode?.trim() || undefined,
    fullName: response.data.fullName ?? "LearnAble user",
    email: response.data.email ?? "",
    role: response.data.role ?? "User",
    universityId: response.data.universityId ?? undefined,
    isSuperAdmin: response.data.isSuperAdmin ?? undefined,
  };
}

/**
 * POST /auth/change-password — the signed-in user, in any role, replaces their
 * own password. The Backend documents only "200 OK", so the body is read
 * loosely: an envelope that reports `success: false` is still a refusal.
 */
export async function changePassword(body: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  const response = await request("/auth/change-password", z.unknown(), {
    method: "POST",
    json: body,
  });
  if (
    typeof response === "object" &&
    response !== null &&
    (response as { success?: unknown }).success === false
  ) {
    throw envelopeFailure(response);
  }
}
