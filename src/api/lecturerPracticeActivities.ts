import { z } from "zod";
import { unwrapEnvelope } from "@/api/assessmentAttempt";

/**
 * Self-paced Practice, lecturer side (`LecturerPracticeActivities` in the
 * OpenAPI document; Backend commit cdf9852). An activity publishes one
 * Published Practice paper for students to attempt whenever they like.
 *
 *   GET   /lecturer/practice-activities                 this lecturer's activities (paged, Search, SubjectId)
 *   GET   /lecturer/practice-activities/{id}            one activity
 *   POST  /lecturer/practice-activities                 create a Draft activity from a Published Practice paper
 *   PATCH /lecturer/practice-activities/{id}            edit; refused while Published, and only the name
 *                                                       may change once a student has attempted it
 *   POST  /lecturer/practice-activities/{id}/publish    Draft or Unpublished -> Published
 *   POST  /lecturer/practice-activities/{id}/unpublish  Published -> Unpublished
 *   GET   /lecturer/practice-activities/{id}/attempts   every student's attempts (paged)
 *
 * Every write after create carries `expectedRevision`; a stale one answers 412.
 * Grading of an attempt lives in `practiceSessions.ts` (`getPracticeAttemptGrading`).
 */

const nullableString = z.string().nullable().optional();
const nullableNumber = z.number().nullable().optional();
const paged = <T extends z.ZodTypeAny>(item: T) =>
  z.object({
    items: z.array(item).nullable().optional().transform((items) => items ?? []),
    pageNumber: z.number(),
    pageSize: z.number(),
    totalCount: z.number(),
  });

/** Students of the lecturer's own curriculum, or every student of the university. */
export type PracticeAccessScope = "Curriculum" | "University";

/** `PracticeActivityResponseModel`. Status: Draft, Published or Unpublished. */
export const lecturerPracticeActivitySchema = z.object({
  activityId: z.string(),
  examPaperId: z.string(),
  subjectId: z.string(),
  subjectCode: nullableString,
  name: nullableString,
  status: nullableString,
  durationMinutes: nullableNumber,
  accessScope: nullableString,
  showAnswers: z.boolean(),
  questionCount: z.number(),
  maxScore: z.number(),
  revision: z.string(),
});
export type LecturerPracticeActivity = z.infer<typeof lecturerPracticeActivitySchema>;

/** `PracticeAttemptHistoryResponseModel` as the lecturer sees it: the result row names the student. */
const attemptSchema = z.object({
  attemptId: z.string(),
  attemptNumber: z.number(),
  status: nullableString,
  startedAt: z.string(),
  submittedAt: nullableString,
  result: z.object({
    studentId: z.string(),
    studentCode: nullableString,
    studentName: nullableString,
    gradingStatus: nullableString,
    totalScore: nullableNumber,
    maxScore: z.number(),
  }),
});
export type LecturerPracticeAttempt = z.infer<typeof attemptSchema>;

/** What the lecturer chooses. `durationMinutes` null means the activity is not timed. */
export interface PracticeActivityInput {
  name: string;
  durationMinutes: number | null;
  showAnswers: boolean;
  accessScope: PracticeAccessScope;
}

const query = (values: Record<string, string | number | undefined>) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  return params.toString();
};

export const listLecturerPracticeActivities = (input: { page: number; pageSize: number; search?: string }) =>
  unwrapEnvelope(
    `/lecturer/practice-activities?${query({ Page: input.page, PageSize: input.pageSize, Search: input.search?.trim() })}`,
    paged(lecturerPracticeActivitySchema),
  );

export const getLecturerPracticeActivity = (id: string) =>
  unwrapEnvelope(`/lecturer/practice-activities/${id}`, lecturerPracticeActivitySchema);

export const createLecturerPracticeActivity = (input: PracticeActivityInput & { examPaperId: string }) =>
  unwrapEnvelope("/lecturer/practice-activities", lecturerPracticeActivitySchema, { method: "POST", json: input });

export const updateLecturerPracticeActivity = (id: string, expectedRevision: string, input: PracticeActivityInput) =>
  unwrapEnvelope(`/lecturer/practice-activities/${id}`, lecturerPracticeActivitySchema, {
    method: "PATCH",
    json: { expectedRevision, ...input },
  });

export const setLecturerPracticeActivityPublished = (id: string, expectedRevision: string, published: boolean) =>
  unwrapEnvelope(`/lecturer/practice-activities/${id}/${published ? "publish" : "unpublish"}`, lecturerPracticeActivitySchema, {
    method: "POST",
    json: { expectedRevision },
  });

export const listLecturerPracticeActivityAttempts = (id: string, page: number, pageSize: number) =>
  unwrapEnvelope(
    `/lecturer/practice-activities/${id}/attempts?${query({ Page: page, PageSize: pageSize })}`,
    paged(attemptSchema),
  );
