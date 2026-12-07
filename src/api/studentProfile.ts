import { z } from "zod";
import { envelopeFailure, request } from "@/api/client";

/**
 * What a student can read about themself:
 *
 *   GET /auth/me                     → name, student code, contact details, university, account status
 *   GET /StudentProfiles/{userId}    → major, curriculum, intake year, enrollment status
 *   GET /Majors/{id}                 → the major's name
 *   GET /Curriculums/{id}            → the curriculum's name
 *
 * Every field is optional: a missing one is shown as "Not provided" rather
 * than breaking the page.
 */

function envelope<T extends z.ZodTypeAny>(schema: T) {
  return z.object({
    success: z.boolean(),
    message: z.string().nullish(),
    data: schema.nullish(),
    errors: z.array(z.string()).nullish(),
  });
}

async function unwrap<T extends z.ZodTypeAny>(path: string, schema: T): Promise<z.infer<T>> {
  const response = await request(path, envelope(schema));
  if (!response.success || response.data == null) throw envelopeFailure(response);
  return response.data;
}

const id = encodeURIComponent;
const text = z.string().nullish();

const accountSchema = z.object({
  userId: z.string(),
  fullName: text,
  email: text,
  phone: text,
  userCode: text,
  dateOfBirth: text,
  gender: text,
  status: text,
  googleLinked: z.boolean().nullish(),
  university: z.object({ name: text, code: text, shortName: text }).nullish(),
});
export type StudentAccount = z.infer<typeof accountSchema>;

const profileSchema = z.object({
  majorId: text,
  curriculumId: text,
  intakeYear: z.number().nullish(),
  enrollmentStatus: text,
  hasPhoto: z.boolean().nullish(),
});
export type StudentProfile = z.infer<typeof profileSchema>;

const majorSchema = z.object({ majorName: text, majorCode: text });
const curriculumSchema = z.object({ curriculumName: text, curriculumCode: text });

export const getMyAccount = () => unwrap("/auth/me", accountSchema);

export const getStudentProfile = (userId: string) => unwrap(`/StudentProfiles/${id(userId)}`, profileSchema);

export const getMajorName = (majorId: string) => unwrap(`/Majors/${id(majorId)}`, majorSchema);

export const getCurriculumName = (curriculumId: string) =>
  unwrap(`/Curriculums/${id(curriculumId)}`, curriculumSchema);
