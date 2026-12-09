import { z } from "zod";
import { examScenarioSchema } from "@/api/assessmentAttempt";
import { ApiFailure, request } from "@/api/client";
import { pageSchema } from "@/api/catalog";
import { fetchAllPages } from "@/api/pagination";

const envelope = <T extends z.ZodTypeAny>(schema: T) => z.object({
  success: z.boolean(),
  message: z.string().nullable().optional(),
  data: schema.nullable(),
  errors: z.array(z.string()).nullable().optional(),
});
const emptySuccessSchema = z.union([z.null(), envelope(z.unknown())]);
async function unwrap<T extends z.ZodTypeAny>(path: string, schema: T, init?: RequestInit & { json?: unknown }) {
  const response = await request(path, envelope(schema), init);
  if (!response.success || response.data == null) throw new ApiFailure({ kind: "server", status: 200, message: response.message ?? undefined, errors: response.errors ?? undefined });
  return response.data;
}
const compact = (id: string) => id.replaceAll("-", "");
const resultETag = (resourceId: string, revision: string) => `"${compact(resourceId)}-${compact(revision)}"`;
const revisionHeaders = (resourceId: string, revision: string) => ({ "If-Match": resultETag(resourceId, revision) });

export const gradebookItemSchema = z.object({
  enrollmentId: z.string(), studentId: z.string(),
  userCode: z.string().nullish().transform((value) => value ?? "Not available"),
  fullName: z.string().nullish().transform((value) => value ?? "Unknown student"),
  attemptId: z.string().nullable(), attemptStatus: z.string().nullable(), autoScore: z.number().nullable(),
  manualScore: z.number().nullable(), totalScore: z.number().nullable(), maxScore: z.number().nullable(),
  gradingStatus: z.string().nullable(), lecturerId: z.string().nullable(), reviewedAt: z.string().nullable(), reviewedBy: z.string().nullable(),
  requiresMarkingConfirmation: z.boolean().default(false), markingCompletedAt: z.string().nullable().optional(), markingCompletedBy: z.string().nullable().optional(),
  attendanceStatus: z.string().nullable().optional(), participationStatus: z.string().nullable().optional(),
  participationLabel: z.string().nullable().optional(), integrityStatus: z.string().nullable().optional(),
});
export const gradebookSchema = z.object({
  scheduleId: z.string(), revision: z.string(), registered: z.number(), absent: z.number(), active: z.number(),
  submitted: z.number(), ungraded: z.number(), needsManual: z.number(), results: pageSchema(gradebookItemSchema),
  unreviewed: z.number(), canRelease: z.boolean(), blockingReasons: z.array(z.string()).nullish().transform((value) => value ?? []), releasedAt: z.string().nullable(), releasedBy: z.string().nullable(),
  unconfirmedMarking: z.number().default(0),
  pendingIntegrityReviews: z.number().default(0), invalidated: z.number().default(0),
  canApproveAndRelease: z.boolean().optional(),
  approveAndReleaseBlockingReasons: z.array(z.string()).nullish(),
});
export type ExamGradebook = z.infer<typeof gradebookSchema>;

const gradingOptionSchema = z.object({ optionId: z.string(), position: z.number(), content: z.string(), isCorrect: z.boolean() });
export const questionGradeSchema = z.object({
  attemptQuestionId: z.string(), position: z.number(), questionType: z.string(),
  content: z.string().nullish().transform((value) => value ?? "Question content unavailable"), answerText: z.string().nullable(),
  referenceAnswer: z.string().nullable(), gradingCriteria: z.string().nullable(), maxScore: z.number(), score: z.number().nullable(),
  gradingMethod: z.string(), gradedBy: z.string().nullable(), gradedAt: z.string().nullable(), feedback: z.string().nullable(),
  options: z.array(gradingOptionSchema).nullish().transform((value) => value ?? []),
  selectedOptionIds: z.array(z.string()).nullish().transform((value) => value ?? []),
  images: z.array(z.unknown()).nullish().transform((value) => value ?? []), answerFormat: z.string().nullable().optional(),
});
export const gradingDetailSchema = z.object({
  attemptId: z.string(), scheduleId: z.string(), studentId: z.string(), studentName: z.string(), attemptStatus: z.string(), gradingStatus: z.string(),
  autoScore: z.number().nullable(), manualScore: z.number().nullable(), totalScore: z.number().nullable(), maxScore: z.number(), revision: z.string(),
  questions: z.array(questionGradeSchema), reviewedAt: z.string().nullable(), reviewedBy: z.string().nullable(), reviewNote: z.string().nullable(),
  requiresMarkingConfirmation: z.boolean().default(false), markingCompletedAt: z.string().nullable().optional(), markingCompletedBy: z.string().nullable().optional(),
  scenario: examScenarioSchema.nullable().optional(),
});
export type ExamGradingDetail = z.infer<typeof gradingDetailSchema>;

export const gradingAssignmentSchema = z.object({
  attemptId: z.string(), revision: z.string(), lecturerId: z.string().nullable(), assignedBy: z.string().nullable(), assignedAt: z.string().nullable(), assignmentNote: z.string().nullable(),
  gradingStatus: z.string().nullable().optional(), markingCompletedAt: z.string().nullable().optional(), markingCompletedBy: z.string().nullable().optional(),
});
export const graderCandidateSchema = z.object({ lecturerId: z.string(), userCode: z.string(), fullName: z.string(), departmentId: z.string().nullable(), avatarUrl: z.string().nullish() });

export const getExamGradebook = (scheduleId: string, page = 1, pageSize = 100) =>
  unwrap(`/examschedules/${scheduleId}/results?Page=${page}&PageSize=${pageSize}`, gradebookSchema);
export const autoGradeExamSchedule = (scheduleId: string, revision: string) =>
  unwrap(`/examschedules/${scheduleId}/results/auto-grade`, z.object({ scheduleId: z.string(), revision: z.string(), graded: z.number(), unchanged: z.number(), finalizedExpired: z.number() }), { method: "POST", headers: revisionHeaders(scheduleId, revision) });
export const releaseExamResults = (scheduleId: string, revision: string) =>
  unwrap(`/examschedules/${scheduleId}/results/release`, z.object({ scheduleId: z.string(), revision: z.string(), releasedAt: z.string(), releasedBy: z.string(), submittedResults: z.number() }), { method: "POST", headers: revisionHeaders(scheduleId, revision) });
export const getGraderCandidates = (scheduleId: string, search = "") =>
  fetchAllPages((page, pageSize) => unwrap(`/examschedules/${scheduleId}/grading-candidates?Page=${page}&PageSize=${pageSize}${search ? `&search=${encodeURIComponent(search)}` : ""}`, pageSchema(graderCandidateSchema)));
export const getScheduleGradingAssignments = (scheduleId: string) =>
  fetchAllPages((page, pageSize) => unwrap(`/examschedules/${scheduleId}/grading-assignments?Page=${page}&PageSize=${pageSize}`, pageSchema(gradingAssignmentSchema)));
export const assignScheduleGrader = (scheduleId: string, revision: string, input: { lecturerId: string; overwriteExisting: boolean; note?: string | null }) =>
  unwrap(`/examschedules/${scheduleId}/grading-assignments`, z.object({ scheduleId: z.string(), revision: z.string(), lecturerId: z.string(), eligibleAttempts: z.number(), assignedCount: z.number(), reassignedCount: z.number(), unchangedCount: z.number(), reviewResetCount: z.number() }), { method: "PUT", headers: revisionHeaders(scheduleId, revision), json: input });
/**
 * Gives one attempt to one grader. The attempt must be the revision the caller last read, so two
 * examiners cannot silently overwrite each other. An attempt already marked complete is refused.
 */
export async function assignAttemptGrader(attemptId: string, revision: string, input: { lecturerId: string; note?: string | null }) {
  const response = await request(`/exam-attempts/${attemptId}/grading-assignment`, emptySuccessSchema, { method: "PUT", headers: revisionHeaders(attemptId, revision), json: input });
  if (response && !response.success) throw new ApiFailure({ kind: "server", status: 200, message: response.message ?? undefined, errors: response.errors ?? undefined });
}
export const getAttemptGrading = (attemptId: string) => unwrap(`/exam-attempts/${attemptId}/grading`, gradingDetailSchema);
export async function reviewAttemptResult(attemptId: string, revision: string, input: { reviewed?: boolean; note?: string | null }) {
  const response = await request(`/exam-attempts/${attemptId}/grading/review`, emptySuccessSchema, { method: "PUT", headers: revisionHeaders(attemptId, revision), json: input });
  if (response && !response.success) throw new ApiFailure({ kind: "server", status: 200, message: response.message ?? undefined, errors: response.errors ?? undefined });
}
export const getLecturerGradingAssignments = () =>
  fetchAllPages((page, pageSize) => unwrap(`/lecturer/grading-assignments?Page=${page}&PageSize=${pageSize}`, pageSchema(gradingAssignmentSchema)));
export const getLecturerAttemptGrading = (attemptId: string) => unwrap(`/lecturer/exam-attempts/${attemptId}/grading`, gradingDetailSchema);
export const gradeEssayQuestion = async (attemptId: string, questionId: string, revision: string, input: { score?: number | null; feedback?: string | null }) => {
  const response = await request(`/lecturer/exam-attempts/${attemptId}/grading/questions/${questionId}`, emptySuccessSchema, { method: "PUT", headers: revisionHeaders(attemptId, revision), json: input });
  if (response && !response.success) throw new ApiFailure({ kind: "server", status: 200, message: response.message ?? undefined, errors: response.errors ?? undefined });
};
export const updateMarkingCompletion = async (attemptId: string, revision: string, completed: boolean, note?: string | null) => {
  const response = await request(`/lecturer/exam-attempts/${attemptId}/grading/completion`, emptySuccessSchema, { method: "PUT", headers: revisionHeaders(attemptId, revision), json: { completed, note: note?.trim() || null } });
  if (response && !response.success) throw new ApiFailure({ kind: "server", status: 200, message: response.message ?? undefined, errors: response.errors ?? undefined });
};
