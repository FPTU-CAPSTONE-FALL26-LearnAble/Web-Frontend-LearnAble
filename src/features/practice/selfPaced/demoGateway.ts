import type { AnswerOperation, AnswerPayload, QuestionGrade, StudentQuestion } from "@/api/assessmentAttempt";
import {
  PracticeFlowError,
  type AttemptSnapshot,
  type AttemptSummary,
  type PracticePaper,
  type SelfPacedPracticeGateway,
} from "./contract";

/**
 * DEMO DATA, not the Backend.
 *
 * An in-memory stand-in for `SelfPacedPracticeGateway`, used by the tests and
 * by explicit demo mode (`VITE_PRACTICE_SELF_PACED=demo`). It follows the
 * Backend's rules for practice activities: it issues attempt ids, numbers
 * attempts, refuses a second attempt while one is in progress, honours the
 * start operation id, withholds scores until grading is complete and the
 * review unless the activity shows answers. Every screen fed by it carries a
 * "demo data" notice.
 *
 * Attempts are kept per student in `sessionStorage`, only so a reload of the
 * demo does not lose them. Nothing here is a record of a real attempt.
 */

type DemoOption = { id: string; content: string; correct: boolean };
type DemoQuestion = {
  id: string;
  type: "Single" | "Multiple" | "Essay";
  content: string;
  maxScore: number;
  options: DemoOption[];
};
type DemoPaper = {
  practiceId: string;
  name: string;
  subjectCode: string;
  subjectName: string;
  durationMinutes: number | null;
  passScore: number;
  /** Whether a graded result shows the review with correct answers. */
  showAnswers: boolean;
  questions: DemoQuestion[];
};
type DemoAnswer = { answer: AnswerPayload; revision: number; operationId: string; savedAt: string };
type DemoAttempt = {
  attemptId: string;
  practiceId: string;
  number: number;
  startOperationId: string;
  startedAt: string;
  deadlineAt: string | null;
  submittedAt: string | null;
  answers: Record<string, DemoAnswer>;
};

const single = (id: string, content: string, options: string[], correct: number): DemoQuestion => ({
  id,
  type: "Single",
  content,
  maxScore: 1,
  options: options.map((text, index) => ({ id: `${id}-o${index + 1}`, content: text, correct: index === correct })),
});
const multiple = (id: string, content: string, options: [string, boolean][]): DemoQuestion => ({
  id,
  type: "Multiple",
  content,
  maxScore: 2,
  options: options.map(([text, correct], index) => ({ id: `${id}-o${index + 1}`, content: text, correct })),
});
const essay = (id: string, content: string): DemoQuestion => ({ id, type: "Essay", content, maxScore: 4, options: [] });

const paper = (
  practiceId: string,
  subjectCode: string,
  subjectName: string,
  title: string,
  questions: DemoQuestion[],
  extra: Partial<Pick<DemoPaper, "durationMinutes" | "showAnswers">> = {},
): DemoPaper => ({
  practiceId,
  name: `${subjectCode} · ${title}`,
  subjectCode,
  subjectName,
  durationMinutes: null,
  passScore: Math.ceil(questions.reduce((sum, question) => sum + question.maxScore, 0) / 2),
  showAnswers: true,
  questions,
  ...extra,
});

export const DEMO_PAPERS: DemoPaper[] = [
  paper("demo-pro192-oop", "PRO192", "Object-Oriented Programming", "Object-oriented basics", [
    single("oop-1", "Which keyword creates an object in Java?", ["new", "class", "this", "static"], 0),
    single("oop-2", "Which keyword stops a class from being extended?", ["static", "final", "private", "abstract"], 1),
    multiple("oop-3", "Which of these are access modifiers in Java?", [
      ["public", true],
      ["private", true],
      ["friend", false],
      ["protected", true],
    ]),
  ]),
  paper("demo-pro192-inheritance", "PRO192", "Object-Oriented Programming", "Inheritance and interfaces", [
    single("inh-1", "How many classes can a Java class extend directly?", ["One", "Two", "Any number", "None"], 0),
    essay("inh-2", "Explain, with an example, when you would choose an interface over an abstract class."),
  ]),
  paper(
    "demo-mad101-sets",
    "MAD101",
    "Discrete Mathematics",
    "Sets and relations",
    [
      single("set-1", "How many subsets does a set with 3 elements have?", ["3", "6", "8", "9"], 2),
      single("set-2", "Which relation on integers is symmetric?", ["x < y", "x = y", "x ≤ y", "x divides y"], 1),
    ],
    { durationMinutes: 15, showAnswers: false },
  ),
  paper("demo-mad101-logic", "MAD101", "Discrete Mathematics", "Logic warm-up", [
    single("log-1", "What is the negation of “p and q”?", ["not p and not q", "not p or not q", "p or q", "p"], 1),
  ]),
  paper("demo-csd201-stacks", "CSD201", "Data Structures and Algorithms", "Stacks and queues", [
    single("stk-1", "Which structure is last in, first out?", ["Queue", "Stack", "Heap", "Graph"], 1),
    single("stk-2", "Which operation removes the front of a queue?", ["push", "pop", "dequeue", "peek"], 2),
  ]),
  paper("demo-csd201-bigo", "CSD201", "Data Structures and Algorithms", "Big-O quick check", [
    single("big-1", "What is the worst-case time of binary search?", ["O(1)", "O(log n)", "O(n)", "O(n log n)"], 1),
  ]),
  paper("demo-dbi202-keys", "DBI202", "Database Systems", "Keys and normal forms", [
    single("key-1", "Which key uniquely identifies a row?", ["Foreign key", "Primary key", "Index", "View"], 1),
    multiple("key-2", "Which are normal forms?", [
      ["1NF", true],
      ["3NF", true],
      ["5XF", false],
    ]),
  ]),
  paper("demo-swe201-requirements", "SWE201", "Software Engineering", "Requirements basics", [
    single("req-1", "Which is a non-functional requirement?", ["Log in", "Export a report", "Respond within 2 s", "Add a user"], 2),
  ]),
];

const PAGE_SIZE = 6;
const ATTEMPTS_PAGE_SIZE = 5;

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id));

const score = (question: DemoQuestion, answer: AnswerPayload | undefined): number | null => {
  if (question.type === "Essay") return null;
  const chosen = answer?.selectedOptionIds ?? [];
  const correct = question.options.filter((option) => option.correct).map((option) => option.id);
  return sameSet(chosen, correct) ? question.maxScore : 0;
};

export type DemoGatewayOptions = {
  /** Where attempts are kept between reloads; `null` keeps them in memory only. */
  storage?: Pick<Storage, "getItem" | "setItem"> | null;
  storageKey?: string;
  now?: () => number;
  newId?: () => string;
};

export function createDemoGateway(options: DemoGatewayOptions = {}): SelfPacedPracticeGateway {
  const now = options.now ?? (() => Date.now());
  const newId = options.newId ?? (() => crypto.randomUUID());
  const storage = options.storage ?? null;
  const storageKey = options.storageKey ?? "learnable.practice.demo";

  let attempts: DemoAttempt[] = [];
  try {
    const stored = storage?.getItem(storageKey);
    if (stored) attempts = JSON.parse(stored) as DemoAttempt[];
  } catch {
    attempts = [];
  }
  const persist = () => {
    try {
      storage?.setItem(storageKey, JSON.stringify(attempts));
    } catch {
      // The demo then lasts until the page is reloaded.
    }
  };

  const iso = () => new Date(now()).toISOString();
  const paperOf = (practiceId: string) => {
    const found = DEMO_PAPERS.find((item) => item.practiceId === practiceId);
    if (!found) throw new PracticeFlowError("not-found");
    return found;
  };
  /** An attempt past its deadline is submitted as the server would, with what was saved. */
  const settle = () => {
    let changed = false;
    for (const attempt of attempts) {
      if (!attempt.submittedAt && attempt.deadlineAt && Date.parse(attempt.deadlineAt) <= now()) {
        attempt.submittedAt = attempt.deadlineAt;
        changed = true;
      }
    }
    if (changed) persist();
  };
  const attemptOf = (attemptId: string) => {
    settle();
    const found = attempts.find((item) => item.attemptId === attemptId);
    if (!found) throw new PracticeFlowError("not-found");
    return found;
  };
  const ofPaper = (practiceId: string) => attempts.filter((item) => item.practiceId === practiceId);

  const summary = (attempt: DemoAttempt): AttemptSummary => {
    const source = paperOf(attempt.practiceId);
    const submitted = attempt.submittedAt !== null;
    const scores = source.questions.map((question) => score(question, attempt.answers[question.id]?.answer));
    const complete = submitted && scores.every((value) => value !== null);
    // As the Backend does: no partial score while grading is pending.
    const visible = complete;
    const maxScore = source.questions.reduce((sum, question) => sum + question.maxScore, 0);
    const total = scores.reduce<number>((sum, value) => sum + (value ?? 0), 0);
    return {
      attemptId: attempt.attemptId,
      number: attempt.number,
      status: submitted ? "Submitted" : "Active",
      startedAt: attempt.startedAt,
      submittedAt: attempt.submittedAt,
      gradingStatus: !submitted ? "NotGraded" : complete ? "Complete" : "NeedsManual",
      totalScore: visible ? total : null,
      maxScore,
      scoreOnTen: visible && maxScore > 0 ? Math.round((total / maxScore) * 1000) / 100 : null,
      passed: visible ? total >= source.passScore : null,
    };
  };

  const toPaper = (source: DemoPaper): PracticePaper => {
    const own = ofPaper(source.practiceId);
    const active = own.find((attempt) => !attempt.submittedAt) ?? null;
    return {
      practiceId: source.practiceId,
      name: source.name,
      subjectId: source.subjectCode,
      subjectCode: source.subjectCode,
      questionCount: source.questions.length,
      totalMarks: source.questions.reduce((sum, question) => sum + question.maxScore, 0),
      durationMinutes: source.durationMinutes,
      activeAttemptId: active?.attemptId ?? null,
      canStart: active === null,
      startBlockingReason: active ? "ACTIVE_ATTEMPT_EXISTS" : null,
    };
  };

  const toQuestions = (source: DemoPaper): StudentQuestion[] =>
    source.questions.map((question, index) => ({
      attemptQuestionId: question.id,
      questionType: question.type,
      position: index + 1,
      content: question.content,
      maxWords: null,
      audio: null,
      options: question.options.map((option, position) => ({
        optionId: option.id,
        position: position + 1,
        label: String.fromCharCode(65 + position),
        content: option.content,
        audio: null,
      })),
      images: [],
      answerFormat: null,
    }));

  const apply = (attempt: DemoAttempt, operation: AnswerOperation) => {
    const current = attempt.answers[operation.attemptQuestionId];
    // The same operation sent twice is accepted once.
    if (current?.operationId === operation.operationId) return current.revision;
    if ((current?.revision ?? 0) !== operation.baseRevision) throw new Error("demo: answer revision conflict");
    attempt.answers[operation.attemptQuestionId] = {
      answer: operation.answer,
      revision: operation.revision,
      operationId: operation.operationId,
      savedAt: iso(),
    };
    return operation.revision;
  };

  return {
    source: "demo",

    async listPapers({ search, subjectId, page }) {
      settle();
      const term = search.trim().toLowerCase();
      const matching = DEMO_PAPERS.filter(
        (item) =>
          (!subjectId || item.subjectCode === subjectId) &&
          (!term || item.name.toLowerCase().includes(term) || item.subjectCode.toLowerCase().includes(term)),
      );
      return {
        items: matching.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(toPaper),
        page,
        pageSize: PAGE_SIZE,
        totalItems: matching.length,
      };
    },

    async listSubjects() {
      return [...new Set(DEMO_PAPERS.map((item) => item.subjectCode))]
        .sort()
        .map((code) => ({ subjectId: code, code }));
    },

    async getPaper(practiceId) {
      settle();
      return toPaper(paperOf(practiceId));
    },

    async getProgress(practiceId) {
      const source = paperOf(practiceId);
      settle();
      const rows = ofPaper(practiceId)
        .sort((x, y) => y.number - x.number)
        .map(summary);
      const scored = rows.filter((row) => row.totalScore !== null);
      const best = [...scored].sort((x, y) => (y.totalScore ?? 0) - (x.totalScore ?? 0))[0];
      return {
        totalAttempts: rows.length,
        submittedAttempts: rows.filter((row) => row.status === "Submitted").length,
        abandonedAttempts: 0,
        latestAttemptId: rows[0]?.attemptId ?? null,
        latestScore: rows[0]?.totalScore ?? null,
        bestAttemptId: best?.attemptId ?? null,
        bestScore: best?.totalScore ?? null,
        maxScore: source.questions.reduce((sum, question) => sum + question.maxScore, 0),
      };
    },

    async listAttempts(practiceId, page) {
      paperOf(practiceId);
      settle();
      // Newest first, as a history reads.
      const own = ofPaper(practiceId).sort((a, b) => b.number - a.number);
      return {
        items: own.slice((page - 1) * ATTEMPTS_PAGE_SIZE, page * ATTEMPTS_PAGE_SIZE).map(summary),
        page,
        pageSize: ATTEMPTS_PAGE_SIZE,
        totalItems: own.length,
      };
    },

    async startAttempt(practiceId, operationId) {
      const source = paperOf(practiceId);
      settle();
      const own = ofPaper(practiceId);
      const repeated = own.find((attempt) => attempt.startOperationId === operationId);
      if (repeated) return { attemptId: repeated.attemptId };
      const active = own.find((attempt) => !attempt.submittedAt);
      if (active) throw new PracticeFlowError("active-attempt-exists", active.attemptId);
      const startedAt = now();
      const attempt: DemoAttempt = {
        attemptId: newId(),
        practiceId,
        number: own.length + 1,
        startOperationId: operationId,
        startedAt: new Date(startedAt).toISOString(),
        deadlineAt:
          source.durationMinutes === null
            ? null
            : new Date(startedAt + source.durationMinutes * 60_000).toISOString(),
        submittedAt: null,
        answers: {},
      };
      attempts.push(attempt);
      persist();
      return { attemptId: attempt.attemptId };
    },

    async getAttempt(attemptId): Promise<AttemptSnapshot> {
      const attempt = attemptOf(attemptId);
      const source = paperOf(attempt.practiceId);
      return {
        attemptId,
        practiceId: attempt.practiceId,
        paperName: source.name,
        number: attempt.number,
        status: attempt.submittedAt ? "Submitted" : "Active",
        startedAt: attempt.startedAt,
        submittedAt: attempt.submittedAt,
        deadlineAt: attempt.deadlineAt,
        serverNow: iso(),
        questions: toQuestions(source),
        answers: Object.entries(attempt.answers).map(([attemptQuestionId, stored]) => ({
          attemptQuestionId,
          answer: stored.answer,
          revision: stored.revision,
          lastOperationId: stored.operationId,
          serverSavedAt: stored.savedAt,
        })),
        // The demo has no code runner.
        codeRunSessionId: null,
      };
    },

    async saveAnswer(attemptId, operation) {
      const attempt = attemptOf(attemptId);
      if (attempt.submittedAt) throw new PracticeFlowError("attempt-closed");
      const acceptedRevision = apply(attempt, operation);
      persist();
      return { acceptedRevision };
    },

    async submitAttempt(attemptId, _operationId, finalAnswers) {
      const attempt = attemptOf(attemptId);
      // Submitting twice is the same submit.
      if (attempt.submittedAt) return;
      for (const operation of finalAnswers) apply(attempt, operation);
      attempt.submittedAt = iso();
      persist();
    },

    async getResult(attemptId) {
      const attempt = attemptOf(attemptId);
      const source = paperOf(attempt.practiceId);
      const row = summary(attempt);
      const review: QuestionGrade[] | null =
        row.gradingStatus === "Complete" && source.showAnswers
          ? source.questions.map((question, index) => {
              const answer = attempt.answers[question.id]?.answer;
              return {
                attemptQuestionId: question.id,
                position: index + 1,
                questionType: question.type,
                content: question.content,
                answerText: answer?.text ?? null,
                referenceAnswer: null,
                maxScore: question.maxScore,
                score: score(question, answer),
                feedback: null,
                options: question.options.map((option, position) => ({
                  optionId: option.id,
                  position: position + 1,
                  content: option.content,
                  isCorrect: option.correct,
                })),
                selectedOptionIds: answer?.selectedOptionIds ?? [],
              };
            })
          : null;
      return { attempt: row, practiceId: attempt.practiceId, paperName: source.name, review, programs: {} };
    },
  };
}
