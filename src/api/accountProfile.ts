import { z } from "zod";
import { ApiFailure, envelopeFailure, request } from "./client";
import { lecturerProfileSchema, universitySchema } from "./admin";

async function readOptional<T extends z.ZodTypeAny>(
  path: string,
  schema: T,
): Promise<z.output<T> | null> {
  try {
    const response = await request(
      path,
      z.object({
        success: z.boolean(),
        data: schema.nullable(),
        message: z.string().nullish(),
        errors: z.array(z.string()).nullish(),
      }),
    );
    if (!response.success || !response.data) throw envelopeFailure(response);
    return response.data;
  } catch (error) {
    if (error instanceof ApiFailure && error.detail.kind === "not_found")
      return null;
    throw error;
  }
}

/** Authenticated read endpoints; /Users is restricted to Staff/Admin. */
export const getAccountUniversity = (universityId: string) =>
  readOptional(
    `/Universities/${encodeURIComponent(universityId)}`,
    universitySchema,
  );
export const getOwnLecturerProfile = (userId: string) =>
  readOptional(
    `/LecturerProfiles/${encodeURIComponent(userId)}`,
    lecturerProfileSchema,
  );
