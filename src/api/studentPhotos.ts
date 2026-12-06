import { z } from "zod";
import { ApiFailure, envelopeFailure, request } from "@/api/client";

const photoSchema = z.object({
  url: z.string().nullish(),
  expiresAt: z.string().nullish(),
  revision: z.string().nullish(),
});
const envelope = z.object({
  success: z.boolean(),
  message: z.string().nullish(),
  data: photoSchema.nullish(),
  errors: z.array(z.string()).nullish(),
}).nullable(); // A 204 No Content reply parses as null.
export type StudentPhoto = z.infer<typeof photoSchema>;

/** Student ID photos accepted by the upload control. */
export const studentPhotoTypes = ["image/jpeg", "image/png", "image/webp"] as const;

const path = (studentId: string) => `/students/${encodeURIComponent(studentId)}/photo`;

async function unwrap(studentId: string, init?: RequestInit, query = "") {
  const result = await request(`${path(studentId)}${query}`, envelope, init);
  if (result && !result.success) throw envelopeFailure(result);
  return result?.data ?? null;
}

/** The student's current photo, or `null` when none has been uploaded. */
export async function getStudentPhoto(studentId: string): Promise<StudentPhoto | null> {
  try {
    const photo = await unwrap(studentId);
    return photo?.url ? photo : null;
  } catch (error) {
    if (error instanceof ApiFailure && error.detail.kind === "not_found") return null;
    throw error;
  }
}

/** Uploads or replaces the photo; `expectedRevision` guards against overwriting a newer one. */
export function uploadStudentPhoto(studentId: string, file: File, expectedRevision?: string | null) {
  const body = new FormData();
  body.set("File", file);
  if (expectedRevision) body.set("ExpectedRevision", expectedRevision);
  return unwrap(studentId, { method: "PUT", body });
}

export async function removeStudentPhoto(studentId: string, expectedRevision?: string | null) {
  const query = expectedRevision ? `?expectedRevision=${encodeURIComponent(expectedRevision)}` : "";
  await unwrap(studentId, { method: "DELETE" }, query);
}
