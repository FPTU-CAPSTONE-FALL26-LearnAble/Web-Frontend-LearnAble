import { z } from "zod";
import {
  newOperationId,
  questionGradeSchema,
  storedAnswerSchema,
  studentQuestionSchema,
  unwrapEnvelope,
  type AnswerOperation,
} from "@/api/assessmentAttempt";

/**
 * Self-paced Practice: a published practice activity a student may attempt at
 * any time and as often as they like (`StudentPracticeActivities` and
 * `StudentPracticeAttempts` in the OpenAPI document; Backend commit cdf9852).
 * Each attempt has its own id, answers and result.
 *
 *   GET  /me/practice-activities                       activities this student may practise (paged, Search, SubjectId)
 *   GET  /me/practice-activities/{id}                  one activity, with canStart and activeAttemptId
 *   POST /me/practice-activities/{id}/attempts         start a new attempt; `operationId` is the idempotency key.
 *                                                      409 + ACTIVE_ATTEMPT_EXISTS while one is in progress
 *   GET  /me/practice-activities/{id}/attempts         this student's attempts, newest first (paged)
 *   GET  /me/practice-activities/{id}/progress         attempt counts, latest and best score
 *   GET  /me/practice-attempts/{id}                    one attempt: questions, saved answers, deadline if timed
 *   PUT  /me/practice-attempts/{id}/answers            save one answer
 *   POST /me/practice-attempts/{id}/submit             submit, with every final answer
 *   GET  /me/practice-attempts/{id}/result             score, and the review when the activity shows answers
 *
 * Code runs use the scheduled-session path with the activity id as the
 * session id (`studentCoding.ts`); the Backend accepts both there.
 * `POST /me/practice-attempts/{id}/abandon` exists and is not used yet.
 */

const nullableString = z.string().nullable().optional();
const nullableNumber = z.number().nullable().optional();
const list = <T extends z.ZodTypeAny>(schema: T) =>
  z.array(schema).nullable().optional().transform((items) => items ?? []);

const paged = <T extends z.ZodTypeAny>(item: T) =>
  z.object({
    items: list(item),
    pageNumber: z.number(),
    pageSize: z.number(),
    totalCount: z.number(),
  });

/**
 * `PracticeActivityResponseModel`. `startBlockingReason` is
 * ACTIVE_ATTEMPT_EXISTS, NOT_PUBLISHED or ACCESS_NOT_ALLOWED when `canStart`
 * is false. The subject's name is not sent, only its code.
 */
export const practiceActivitySchema = z.object({
  activityId: z.string(),
  subjectId: z.string(),
  subjectCode: nullableString,
  name: nullableString,
  status: nullableString,
  durationMinutes: nullableNumber,
  showAnswers: z.boolean().optional(),
  questionCount: z.number(),
  maxScore: z.number(),
  canStart: z.boolean(),
  startBlockingReason: nullableString,
  activeAttemptId: nullableString,
});
export type PracticeActivity = z.infer<typeof practiceActivitySchema>;

/** `PracticeAttemptResponseModel`. `sessionId` is the activity id. Status: Active, Submitted, Abandoned. */
export const practiceActivityAttemptSchema = z.object({
  attemptId: z.string(),
  sessionId: z.string(),
  status: nullableString,
  attemptNumber: z.number(),
  startedAt: z.string(),
  /** Absent when the activity is not timed. */
  deadlineAt: nullableString,
  submittedAt: nullableString,
  serverNow: z.string(),
  questions: list(studentQuestionSchema),
  answers: list(storedAnswerSchema),
});
export type PracticeActivityAttempt = z.infer<typeof practiceActivityAttemptSchema>;

/** `PracticeResultRowResponseModel`: every score is null until `gradingStatus` is Complete. */
const resultRowSchema = z.object({
  gradingStatus: nullableString,
  totalScore: nullableNumber,
  maxScore: z.number(),
  scoreOnTen: nullableNumber,
  passed: z.boolean().nullable().optional(),
});

/** `PracticeAttemptHistoryResponseModel`. */
export const practiceAttemptHistorySchema = z.object({
  attemptId: z.string(),
  attemptNumber: z.number(),
  status: nullableString,
  startedAt: z.string(),
  submittedAt: nullableString,
  result: resultRowSchema,
});

/** `PracticeProgressResponseModel`. */
export const practiceProgressSchema = z.object({
  totalAttempts: z.number(),
  submittedAttempts: z.number(),
  abandonedAttempts: z.number(),
  latestAttemptId: nullableString,
  latestScore: nullableNumber,
  bestAttemptId: nullableString,
  bestScore: nullableNumber,
  maxScore: z.number(),
});

/** `PracticeStudentResultResponseModel`: `review` is sent only once grading is complete and the activity shows answers. */
export const practiceAttemptResultSchema = z.object({
  result: resultRowSchema,
  review: z.array(questionGradeSchema).nullable().optional(),
});

const savedSchema = z.object({ acceptedRevision: z.number() });

const activities = "/me/practice-activities";
const activity = (id: string) => `${activities}/${encodeURIComponent(id)}`;
const attempt = (id: string) => `/me/practice-attempts/${encodeURIComponent(id)}`;

export function listPracticeActivities(query: { page: number; pageSize: number; search?: string; subjectId?: string }) {
  const params = new URLSearchParams({ Page: String(query.page), PageSize: String(query.pageSize) });
  if (query.search) params.set("Search", query.search);
  if (query.subjectId) params.set("SubjectId", query.subjectId);
  return unwrapEnvelope(`${activities}?${params}`, paged(practiceActivitySchema));
}

export const getPracticeActivity = (id: string) => unwrapEnvelope(activity(id), practiceActivitySchema);

export const getPracticeActivityProgress = (id: string) =>
  unwrapEnvelope(`${activity(id)}/progress`, practiceProgressSchema);

export const listPracticeActivityAttempts = (id: string, page: number, pageSize: number) =>
  unwrapEnvelope(
    `${activity(id)}/attempts?${new URLSearchParams({ Page: String(page), PageSize: String(pageSize) })}`,
    paged(practiceAttemptHistorySchema),
  );

/** Starts a new attempt. The same `operationId` returns the same attempt. */
export const startPracticeActivityAttempt = (id: string, operationId: string) =>
  unwrapEnvelope(`${activity(id)}/attempts`, practiceActivityAttemptSchema, { method: "POST", json: { operationId } });

export const getPracticeActivityAttempt = (attemptId: string) =>
  unwrapEnvelope(attempt(attemptId), practiceActivityAttemptSchema);

export const savePracticeActivityAnswer = (attemptId: string, operation: AnswerOperation) =>
  unwrapEnvelope(`${attempt(attemptId)}/answers`, savedSchema, { method: "PUT", json: operation });

export const submitPracticeActivityAttempt = (
  attemptId: string,
  finalAnswers: AnswerOperation[],
  operationId: string = newOperationId(),
) =>
  unwrapEnvelope(`${attempt(attemptId)}/submit`, practiceActivityAttemptSchema, {
    method: "POST",
    json: { operationId, finalAnswers },
  });

export const getPracticeActivityAttemptResult = (attemptId: string) =>
  unwrapEnvelope(`${attempt(attemptId)}/result`, practiceAttemptResultSchema);
