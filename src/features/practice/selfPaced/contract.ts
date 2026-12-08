import type { AnswerOperation, QuestionGrade, StoredAnswer, StudentQuestion } from "@/api/assessmentAttempt";

/**
 * What the self-paced Practice screens need, whichever source serves it.
 *
 * The real source is `serverGateway.ts`, over the Backend's practice
 * activities and attempts (`src/api/studentPracticeActivities.ts`).
 * `demoGateway.ts` is an in-memory stand-in for tests and for explicit demo
 * mode; it follows the same rules as the Backend.
 *
 * A fact the Backend does not send is `null` here and is left out on screen,
 * never guessed.
 */

/** One published practice activity as the catalogue shows it. */
export type PracticePaper = {
  /** The Backend's `activityId`. */
  practiceId: string;
  name: string;
  subjectId: string;
  subjectCode: string | null;
  questionCount: number;
  totalMarks: number;
  /** Minutes one attempt may take; `null` when attempts are not timed. */
  durationMinutes: number | null;
  /** The student's attempt still in progress, if any. At most one. */
  activeAttemptId: string | null;
  /** Whether the server lets this student start a new attempt now. */
  canStart: boolean;
  /** Why not, in the server's code: ACTIVE_ATTEMPT_EXISTS, NOT_PUBLISHED, ACCESS_NOT_ALLOWED. */
  startBlockingReason: string | null;
};

export type Page<T> = { items: T[]; page: number; pageSize: number; totalItems: number };

export type CatalogFilters = { search: string; subjectId: string; page: number };

export type PracticeSubject = { subjectId: string; code: string };

/**
 * The student's attempts at one activity, counted by the server. It sends
 * both the latest and the best score and names neither as the official one.
 */
export type PracticeProgress = {
  totalAttempts: number;
  submittedAttempts: number;
  abandonedAttempts: number;
  latestAttemptId: string | null;
  latestScore: number | null;
  bestAttemptId: string | null;
  bestScore: number | null;
  maxScore: number;
};

export type AttemptStatus = "Active" | "Submitted" | "Abandoned";

/** The Backend's `gradingStatus`: NotGraded, CodingPending, NeedsManual, Complete. */
export type GradingStatus = string;

/** One attempt in the history. Scores are `null` until grading is complete. */
export type AttemptSummary = {
  attemptId: string;
  /** 1 for the first attempt at this activity, counted by the server. */
  number: number;
  status: AttemptStatus;
  startedAt: string;
  submittedAt: string | null;
  gradingStatus: GradingStatus;
  totalScore: number | null;
  maxScore: number;
  scoreOnTen: number | null;
  passed: boolean | null;
};

/** What the player needs: the questions and answers frozen for this attempt. */
export type AttemptSnapshot = {
  attemptId: string;
  practiceId: string;
  /** Empty when the activity can no longer be read. */
  paperName: string;
  number: number;
  status: AttemptStatus;
  startedAt: string;
  submittedAt: string | null;
  /** The server's deadline for this attempt; `null` when it has none. Never made up on the client. */
  deadlineAt: string | null;
  serverNow: string;
  questions: StudentQuestion[];
  answers: StoredAnswer[];
  /** The id the code-run API files this attempt under; `null` when code cannot be run. */
  codeRunSessionId: string | null;
};

export type AttemptProgram = { sourceCode: string; languageCode: string };

export type AttemptResult = {
  attempt: AttemptSummary;
  practiceId: string;
  paperName: string;
  /**
   * The question-by-question review, only when the server sent it: grading is
   * complete and the activity shows answers. `null` otherwise, and nothing is
   * filled in from anywhere else.
   */
  review: QuestionGrade[] | null;
  /** The programs saved in this attempt, by attempt question id. */
  programs: Record<string, AttemptProgram>;
};

export type PracticeFlowErrorKind =
  /** No such activity or attempt for this student. The Backend also answers this for one that belongs to someone else. */
  | "not-found"
  /** The server refused this account. */
  | "forbidden"
  /** A new attempt was refused because one is still in progress. */
  | "active-attempt-exists"
  /** A write reached an attempt that is no longer in progress. */
  | "attempt-closed";

/**
 * A failure the screens treat specially. Anything else (network, server
 * error, a refusal with the server's own message) is passed on as it came.
 */
export class PracticeFlowError extends Error {
  constructor(
    public readonly kind: PracticeFlowErrorKind,
    /** With `active-attempt-exists`: the attempt to continue. */
    public readonly activeAttemptId: string | null = null,
  ) {
    super(`practice:${kind}`);
    this.name = "PracticeFlowError";
  }
}

export const flowErrorKind = (error: unknown): PracticeFlowErrorKind | "failed" =>
  error instanceof PracticeFlowError ? error.kind : "failed";

export interface SelfPacedPracticeGateway {
  /** `demo` data is labelled as such on every screen it reaches. */
  readonly source: "demo" | "server";
  listPapers(filters: CatalogFilters): Promise<Page<PracticePaper>>;
  /** The subjects of the activities this student can see, for the filter. */
  listSubjects(): Promise<PracticeSubject[]>;
  getPaper(practiceId: string): Promise<PracticePaper>;
  getProgress(practiceId: string): Promise<PracticeProgress>;
  listAttempts(practiceId: string, page: number): Promise<Page<AttemptSummary>>;
  /**
   * Creates a new attempt. `operationId` is the idempotency key: the same key
   * returns the same attempt, so a retry after a lost response creates
   * nothing new. Fails with `active-attempt-exists` when one is in progress.
   */
  startAttempt(practiceId: string, operationId: string): Promise<{ attemptId: string }>;
  getAttempt(attemptId: string): Promise<AttemptSnapshot>;
  saveAnswer(attemptId: string, operation: AnswerOperation): Promise<{ acceptedRevision: number }>;
  submitAttempt(attemptId: string, operationId: string, finalAnswers: AnswerOperation[]): Promise<void>;
  getResult(attemptId: string): Promise<AttemptResult>;
}
