import { z } from "zod";
import { ApiFailure, envelopeFailure, request } from "@/api/client";
import { pageSchema } from "@/api/catalog";

export const codingSubmissionSchema = z.object({
  submissionId: z.string(), sequence: z.number().int(), isRun: z.boolean(),
  languageCode: z.string(), status: z.string(), score: z.number().nullable(),
  errorCode: z.string().nullable(), createdAt: z.string(), answerRevision: z.number(),
});
export const codingQuestionReviewSchema = z.object({
  questionId: z.string(), position: z.number().int(), content: z.string(), maxScore: z.number(),
  recordedScore: z.number().nullable(), gradedSubmission: codingSubmissionSchema.nullable(),
});
export const codingReviewSchema = z.object({ attemptId: z.string(), questions: z.array(codingQuestionReviewSchema) });
const detailSchema = z.object({ submission: codingSubmissionSchema, sourceCode: z.string(), usedForGrading: z.boolean() });
export type CodingQuestionReview = z.infer<typeof codingQuestionReviewSchema>;
export type CodingReview = z.infer<typeof codingReviewSchema>;
export type CodingSubmission = z.infer<typeof codingSubmissionSchema>;
const envelope = <T extends z.ZodTypeAny>(schema: T) => z.object({ success: z.boolean(), data: schema.nullable(), message: z.string().nullish(), errors: z.array(z.string()).nullish() });
const path = (attemptId: string) => `/exam-attempts/${encodeURIComponent(attemptId)}/coding-review`;

export async function getAttemptCodingReview(attemptId: string): Promise<CodingReview | null> {
  try {
    const reply = await request(path(attemptId), envelope(codingReviewSchema), { cache: "no-store" });
    if (!reply.success || !reply.data) throw envelopeFailure(reply);
    if (reply.data.attemptId !== attemptId) throw new ApiFailure({ kind: "parse" });
    return reply.data;
  } catch (error) {
    if (error instanceof ApiFailure && (error.detail.kind === "not_found" || error.detail.kind === "server" && error.detail.status === 501)) return null;
    throw error;
  }
}
export async function getCodingSubmissionHistory(attemptId: string, questionId: string, page = 1) {
  const reply = await request(`${path(attemptId)}/questions/${encodeURIComponent(questionId)}/submissions?page=${page}&pageSize=20`, envelope(pageSchema(codingSubmissionSchema)), { cache: "no-store" });
  if (!reply.success || !reply.data) throw envelopeFailure(reply);
  return reply.data;
}
export async function getCodingSubmission(attemptId: string, questionId: string, submissionId: string) {
  const reply = await request(`${path(attemptId)}/questions/${encodeURIComponent(questionId)}/submissions/${encodeURIComponent(submissionId)}`, envelope(detailSchema), { cache: "no-store" });
  if (!reply.success || !reply.data) throw envelopeFailure(reply);
  if (reply.data.submission.submissionId !== submissionId) throw new ApiFailure({ kind: "parse" });
  return reply.data;
}
const pendingStatuses = new Set(["Pending", "Dispatching", "Running"]);
export function isCodingReviewPending(review: CodingReview | null | undefined) {
  return review?.questions.some((question) => pendingStatuses.has(question.gradedSubmission?.status ?? "")) ?? false;
}
