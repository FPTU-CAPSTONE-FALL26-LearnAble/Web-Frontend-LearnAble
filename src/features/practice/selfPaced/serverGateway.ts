import { ApiFailure } from "@/api/client";
import {
  getPracticeActivity,
  getPracticeActivityAttempt,
  getPracticeActivityAttemptResult,
  getPracticeActivityProgress,
  listPracticeActivities,
  listPracticeActivityAttempts,
  savePracticeActivityAnswer,
  startPracticeActivityAttempt,
  submitPracticeActivityAttempt,
  type PracticeActivity,
  type PracticeActivityAttempt,
} from "@/api/studentPracticeActivities";
import {
  PracticeFlowError,
  type AttemptStatus,
  type AttemptSummary,
  type PracticePaper,
  type SelfPacedPracticeGateway,
} from "./contract";

/** The real source: the Backend's practice activities and attempts. */

/** Nine, so every paper on a page has its own number key. */
const CATALOG_PAGE_SIZE = 9;
const HISTORY_PAGE_SIZE = 9;
/** The Backend's largest page; the subject filter is built from one such page. */
const SUBJECTS_PAGE_SIZE = 100;

const toPaper = (activity: PracticeActivity): PracticePaper => ({
  practiceId: activity.activityId,
  name: activity.name ?? "",
  subjectId: activity.subjectId,
  subjectCode: activity.subjectCode ?? null,
  questionCount: activity.questionCount,
  totalMarks: activity.maxScore,
  durationMinutes: activity.durationMinutes ?? null,
  activeAttemptId: activity.activeAttemptId ?? null,
  canStart: activity.canStart,
  startBlockingReason: activity.startBlockingReason ?? null,
});

const toStatus = (status: string | null | undefined): AttemptStatus =>
  status === "Submitted" || status === "Abandoned" ? status : "Active";

const status = (error: unknown) =>
  error instanceof ApiFailure && error.detail.kind === "server" ? error.detail.status : null;

/** Missing and refused are named; every other failure is passed on with the server's own message. */
function named(error: unknown): unknown {
  if (error instanceof ApiFailure && error.detail.kind === "not_found") return new PracticeFlowError("not-found");
  if (status(error) === 403) return new PracticeFlowError("forbidden");
  return error;
}

const read = async <T>(call: Promise<T>): Promise<T> => {
  try {
    return await call;
  } catch (error) {
    throw named(error);
  }
};

/**
 * A refused write to an attempt. The Backend answers 409 both for "attempt is
 * closed" and for a revision conflict, so the attempt is read again to tell
 * which: only one that is no longer Active is reported as closed.
 */
async function refusedWrite(attemptId: string, error: unknown): Promise<unknown> {
  if (status(error) !== 409) return named(error);
  try {
    const current = await getPracticeActivityAttempt(attemptId);
    if (toStatus(current.status) !== "Active") return new PracticeFlowError("attempt-closed");
  } catch {
    // The original refusal stands.
  }
  return error;
}

const toSummary = (
  attempt: Pick<PracticeActivityAttempt, "attemptId" | "attemptNumber" | "status" | "startedAt" | "submittedAt">,
  result: {
    gradingStatus?: string | null;
    totalScore?: number | null;
    maxScore: number;
    scoreOnTen?: number | null;
    passed?: boolean | null;
  },
): AttemptSummary => ({
  attemptId: attempt.attemptId,
  number: attempt.attemptNumber,
  status: toStatus(attempt.status),
  startedAt: attempt.startedAt,
  submittedAt: attempt.submittedAt ?? null,
  gradingStatus: result.gradingStatus ?? "NotGraded",
  totalScore: result.totalScore ?? null,
  maxScore: result.maxScore,
  scoreOnTen: result.scoreOnTen ?? null,
  passed: result.passed ?? null,
});

/** The activity's name for a screen that only has an attempt. Unreadable (e.g. unpublished since) reads as no name. */
const paperName = (activityId: string) =>
  getPracticeActivity(activityId).then(
    (activity) => activity.name ?? "",
    () => "",
  );

export const serverGateway: SelfPacedPracticeGateway = {
  source: "server",

  async listPapers({ search, subjectId, page }) {
    const data = await read(
      listPracticeActivities({
        page,
        pageSize: CATALOG_PAGE_SIZE,
        search: search || undefined,
        subjectId: subjectId || undefined,
      }),
    );
    return { items: data.items.map(toPaper), page: data.pageNumber, pageSize: data.pageSize, totalItems: data.totalCount };
  },

  // The Backend has no subject list for practice, so the filter offers the
  // subjects found among the student's activities (the first 100 by name).
  async listSubjects() {
    const data = await read(listPracticeActivities({ page: 1, pageSize: SUBJECTS_PAGE_SIZE }));
    const subjects = new Map(data.items.map((item) => [item.subjectId, item.subjectCode ?? ""]));
    return [...subjects.entries()]
      .filter(([, code]) => code)
      .map(([subjectId, code]) => ({ subjectId, code }))
      .sort((a, b) => a.code.localeCompare(b.code));
  },

  getPaper: async (practiceId) => toPaper(await read(getPracticeActivity(practiceId))),

  async getProgress(practiceId) {
    const data = await read(getPracticeActivityProgress(practiceId));
    return {
      totalAttempts: data.totalAttempts,
      submittedAttempts: data.submittedAttempts,
      abandonedAttempts: data.abandonedAttempts,
      latestAttemptId: data.latestAttemptId ?? null,
      latestScore: data.latestScore ?? null,
      bestAttemptId: data.bestAttemptId ?? null,
      bestScore: data.bestScore ?? null,
      maxScore: data.maxScore,
    };
  },

  async listAttempts(practiceId, page) {
    const data = await read(listPracticeActivityAttempts(practiceId, page, HISTORY_PAGE_SIZE));
    return {
      items: data.items.map((item) => toSummary(item, item.result)),
      page: data.pageNumber,
      pageSize: data.pageSize,
      totalItems: data.totalCount,
    };
  },

  async startAttempt(practiceId, operationId) {
    try {
      const attempt = await startPracticeActivityAttempt(practiceId, operationId);
      return { attemptId: attempt.attemptId };
    } catch (error) {
      if (status(error) === 409 && error instanceof ApiFailure && error.serverMessage?.includes("ACTIVE_ATTEMPT_EXISTS")) {
        // The refusal's body names the attempt, but the client keeps only its message: read it from the activity.
        const activity = await getPracticeActivity(practiceId).catch(() => null);
        throw new PracticeFlowError("active-attempt-exists", activity?.activeAttemptId ?? null);
      }
      throw named(error);
    }
  },

  async getAttempt(attemptId) {
    const attempt = await read(getPracticeActivityAttempt(attemptId));
    return {
      attemptId: attempt.attemptId,
      practiceId: attempt.sessionId,
      paperName: await paperName(attempt.sessionId),
      number: attempt.attemptNumber,
      status: toStatus(attempt.status),
      startedAt: attempt.startedAt,
      submittedAt: attempt.submittedAt ?? null,
      deadlineAt: attempt.deadlineAt ?? null,
      serverNow: attempt.serverNow,
      questions: attempt.questions,
      answers: attempt.answers,
      // Code runs are filed under the activity id on the practice-session path.
      codeRunSessionId: attempt.sessionId,
    };
  },

  async saveAnswer(attemptId, operation) {
    try {
      return await savePracticeActivityAnswer(attemptId, operation);
    } catch (error) {
      throw await refusedWrite(attemptId, error);
    }
  },

  async submitAttempt(attemptId, operationId, finalAnswers) {
    try {
      await submitPracticeActivityAttempt(attemptId, finalAnswers, operationId);
    } catch (error) {
      throw await refusedWrite(attemptId, error);
    }
  },

  // The result carries neither the attempt's number nor its programs; the attempt itself does.
  async getResult(attemptId) {
    const [result, attempt] = await read(
      Promise.all([getPracticeActivityAttemptResult(attemptId), getPracticeActivityAttempt(attemptId)]),
    );
    return {
      attempt: toSummary(attempt, result.result),
      practiceId: attempt.sessionId,
      paperName: await paperName(attempt.sessionId),
      review: result.review ?? null,
      programs: Object.fromEntries(
        attempt.answers.flatMap(({ attemptQuestionId, answer }) =>
          answer.kind === "Coding"
            ? [[attemptQuestionId, { sourceCode: answer.sourceCode ?? "", languageCode: answer.languageCode ?? "" }]]
            : [],
        ),
      ),
    };
  },
};
