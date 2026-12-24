import { z } from "zod";
import { ApiFailure, envelopeFailure, request } from "@/api/client";

/**
 * Account photos. A Student's ID photo lives at `/students/{studentId}/photo`;
 * every other account's photo at `/users/{userId}/photo`. Both take the same
 * multipart body and answer with the same photo shape.
 */

const photoSchema = z.object({
  url: z.string().nullish(),
  expiresAt: z.string().nullish(),
  revision: z.string().nullish(),
  /** Whether face sign-in can use the photo: "Ok", "NoFace", "MultipleFaces", "TooSmall", or null when not checked. */
  faceCheck: z.string().nullish(),
});
const envelope = z.object({
  success: z.boolean(),
  message: z.string().nullish(),
  data: photoSchema.nullish(),
  errors: z.array(z.string()).nullish(),
}).nullable(); // A 204 No Content reply parses as null.
export type AccountPhoto = z.infer<typeof photoSchema>;

/** The account whose photo is read or changed. */
export type PhotoOwner = { userId: string; role?: string | null };

/** Photos accepted by the upload control. */
export const accountPhotoTypes = ["image/jpeg", "image/png", "image/webp"] as const;

export const photoPath = ({ userId, role }: PhotoOwner) =>
  role === "Student"
    ? `/students/${encodeURIComponent(userId)}/photo`
    : `/users/${encodeURIComponent(userId)}/photo`;

async function unwrap(owner: PhotoOwner, init?: RequestInit, query = "") {
  const result = await request(`${photoPath(owner)}${query}`, envelope, init);
  if (result && !result.success) throw envelopeFailure(result);
  return result?.data ?? null;
}

/** The account's current photo, or `null` when none has been uploaded. */
export async function getAccountPhoto(owner: PhotoOwner): Promise<AccountPhoto | null> {
  try {
    const photo = await unwrap(owner);
    return photo?.url ? photo : null;
  } catch (error) {
    if (error instanceof ApiFailure && error.detail.kind === "not_found") return null;
    throw error;
  }
}

/** Uploads or replaces the photo; `expectedRevision` guards against overwriting a newer one. */
export function uploadAccountPhoto(owner: PhotoOwner, file: File, expectedRevision?: string | null) {
  const body = new FormData();
  body.set("File", file);
  if (expectedRevision) body.set("ExpectedRevision", expectedRevision);
  return unwrap(owner, { method: "PUT", body });
}

export async function removeAccountPhoto(owner: PhotoOwner, expectedRevision?: string | null) {
  const query = expectedRevision ? `?expectedRevision=${encodeURIComponent(expectedRevision)}` : "";
  await unwrap(owner, { method: "DELETE" }, query);
}
