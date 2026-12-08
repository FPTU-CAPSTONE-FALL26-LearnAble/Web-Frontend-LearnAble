import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { ApiFailure } from "@/api/client";
import { PracticeFlowError } from "./contract";
import { serverGateway } from "./serverGateway";

/**
 * The gateway against the Backend's real paths and response models
 * (`/me/practice-activities`, `/me/practice-attempts`; Backend commit cdf9852).
 */

const ACTIVITY = "11111111-1111-4111-8111-111111111111";
const ATTEMPT = "22222222-2222-4222-8222-222222222222";
const SUBJECT = "33333333-3333-4333-8333-333333333333";
const QUESTION = "44444444-4444-4444-8444-444444444444";

const ok = (data: unknown, status = 200) =>
  HttpResponse.json({ success: true, message: null, data, errors: null }, { status });
const fail = (status: number, message: string, errors: string[] | null = null, data: unknown = null) =>
  HttpResponse.json({ success: false, message, data, errors }, { status });

const activity = (extra: Record<string, unknown> = {}) => ({
  activityId: ACTIVITY,
  examPaperId: "p-1",
  subjectId: SUBJECT,
  subjectCode: "PRO192",
  name: "OOP basics",
  status: "Published",
  durationMinutes: null,
  accessScope: "Curriculum",
  showAnswers: true,
  questionCount: 3,
  maxScore: 4,
  revision: "r-1",
  canStart: true,
  startBlockingReason: null,
  activeAttemptId: null,
  ...extra,
});
const attempt = (extra: Record<string, unknown> = {}) => ({
  attemptId: ATTEMPT,
  sessionId: ACTIVITY,
  status: "Active",
  startedAt: "2026-12-08T01:00:00Z",
  deadlineAt: null,
  submittedAt: null,
  submissionReason: null,
  serverNow: "2026-12-08T01:00:05Z",
  questions: [],
  answers: [],
  scenario: null,
  attemptNumber: 2,
  revision: "r-2",
  ...extra,
});
const row = (extra: Record<string, unknown> = {}) => ({
  attemptId: ATTEMPT,
  participation: "Submitted",
  gradingStatus: "Complete",
  autoScore: 3,
  manualScore: 0,
  totalScore: 3,
  maxScore: 4,
  scoreOnTen: 7.5,
  passed: true,
  ...extra,
});
const page = (items: unknown[], totalCount = items.length) => ({
  items,
  pageNumber: 1,
  pageSize: 10,
  totalCount,
  totalPages: 1,
  hasPreviousPage: false,
  hasNextPage: false,
});

const api = (path: string) => `*/api/v1${path}`;
const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("server gateway (real practice-activity API)", () => {
  it("asks the server to search, filter by subject and page the catalogue", async () => {
    let query = new URLSearchParams();
    server.use(
      http.get(api("/me/practice-activities"), ({ request }) => {
        query = new URL(request.url).searchParams;
        return ok(page([activity({ activeAttemptId: ATTEMPT, canStart: false, startBlockingReason: "ACTIVE_ATTEMPT_EXISTS" })], 12));
      }),
    );
    const result = await serverGateway.listPapers({ search: "oop", subjectId: SUBJECT, page: 2 });
    expect(Object.fromEntries(query)).toEqual({ Page: "2", PageSize: "9", Search: "oop", SubjectId: SUBJECT });
    expect(result.totalItems).toBe(12);
    expect(result.items[0]).toEqual({
      practiceId: ACTIVITY,
      name: "OOP basics",
      subjectId: SUBJECT,
      subjectCode: "PRO192",
      questionCount: 3,
      totalMarks: 4,
      durationMinutes: null,
      activeAttemptId: ATTEMPT,
      canStart: false,
      startBlockingReason: "ACTIVE_ATTEMPT_EXISTS",
    });
  });

  it("builds the subject filter from the student's own activities", async () => {
    server.use(
      http.get(api("/me/practice-activities"), () =>
        ok(page([activity(), activity({ activityId: "a-2" }), activity({ activityId: "a-3", subjectId: "s-2", subjectCode: "MAD101" })])),
      ),
    );
    expect(await serverGateway.listSubjects()).toEqual([
      { subjectId: "s-2", code: "MAD101" },
      { subjectId: SUBJECT, code: "PRO192" },
    ]);
  });

  it("starts an attempt with the operation id as idempotency key and returns the server's attempt id", async () => {
    let body: unknown;
    server.use(
      http.post(api(`/me/practice-activities/${ACTIVITY}/attempts`), async ({ request }) => {
        body = await request.json();
        return ok(attempt(), 201);
      }),
    );
    expect(await serverGateway.startAttempt(ACTIVITY, "op-1")).toEqual({ attemptId: ATTEMPT });
    expect(body).toEqual({ operationId: "op-1" });
  });

  it("reports the attempt in progress when the server refuses a new one with 409", async () => {
    server.use(
      http.post(api(`/me/practice-activities/${ACTIVITY}/attempts`), () =>
        fail(409, "An active attempt already exists.", ["ACTIVE_ATTEMPT_EXISTS"], { activeAttemptId: ATTEMPT }),
      ),
      http.get(api(`/me/practice-activities/${ACTIVITY}`), () => ok(activity({ activeAttemptId: ATTEMPT, canStart: false }))),
    );
    const refused = await serverGateway.startAttempt(ACTIVITY, "op-1").catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(PracticeFlowError);
    expect(refused).toMatchObject({ kind: "active-attempt-exists", activeAttemptId: ATTEMPT });
  });

  it("passes on any other refused start with the server's own message", async () => {
    server.use(
      http.post(api(`/me/practice-activities/${ACTIVITY}/attempts`), () =>
        fail(409, "Activity is unpublished or not available to this student."),
      ),
    );
    const refused = await serverGateway.startAttempt(ACTIVITY, "op-1").catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(ApiFailure);
    expect((refused as ApiFailure).serverMessage).toBe("Activity is unpublished or not available to this student.");
  });

  it("reads an attempt by its own id, with no deadline when the activity is untimed", async () => {
    server.use(
      http.get(api(`/me/practice-attempts/${ATTEMPT}`), () => ok(attempt())),
      http.get(api(`/me/practice-activities/${ACTIVITY}`), () => ok(activity())),
    );
    expect(await serverGateway.getAttempt(ATTEMPT)).toMatchObject({
      attemptId: ATTEMPT,
      practiceId: ACTIVITY,
      paperName: "OOP basics",
      number: 2,
      status: "Active",
      deadlineAt: null,
      serverNow: "2026-12-08T01:00:05Z",
      codeRunSessionId: ACTIVITY,
    });
  });

  it("names a missing attempt, which is also what the server answers for someone else's", async () => {
    server.use(http.get(api(`/me/practice-attempts/${ATTEMPT}`), () => fail(404, "Attempt not found.")));
    await expect(serverGateway.getAttempt(ATTEMPT)).rejects.toMatchObject({ kind: "not-found" });
  });

  it("saves and submits to the attempt's own address", async () => {
    const seen: { url: string; body: unknown }[] = [];
    server.use(
      http.put(api(`/me/practice-attempts/${ATTEMPT}/answers`), async ({ request }) => {
        seen.push({ url: new URL(request.url).pathname, body: await request.json() });
        return ok({ attemptId: ATTEMPT, questionId: QUESTION, operationId: "op-a", acceptedRevision: 1, serverSavedAt: "x", serverNow: "x", deadlineAt: null, revision: "r-3" });
      }),
      http.post(api(`/me/practice-attempts/${ATTEMPT}/submit`), async ({ request }) => {
        seen.push({ url: new URL(request.url).pathname, body: await request.json() });
        return ok(attempt({ status: "Submitted", submittedAt: "2026-12-08T01:10:00Z" }));
      }),
    );
    const operation = {
      operationId: "op-a",
      attemptQuestionId: QUESTION,
      baseRevision: 0,
      revision: 1,
      answer: { kind: "Single" as const, selectedOptionIds: ["o-1"] },
    };
    expect(await serverGateway.saveAnswer(ATTEMPT, operation)).toEqual({ acceptedRevision: 1 });
    await serverGateway.submitAttempt(ATTEMPT, "op-submit", [operation]);
    expect(seen[0]).toEqual({ url: `/api/v1/me/practice-attempts/${ATTEMPT}/answers`, body: operation });
    expect(seen[1]).toEqual({
      url: `/api/v1/me/practice-attempts/${ATTEMPT}/submit`,
      body: { operationId: "op-submit", finalAnswers: [operation] },
    });
  });

  it("tells a save into a closed attempt from a revision conflict, both of which the server answers with 409", async () => {
    const operation = {
      operationId: "op-a",
      attemptQuestionId: QUESTION,
      baseRevision: 0,
      revision: 1,
      answer: { kind: "Single" as const, selectedOptionIds: ["o-1"] },
    };
    let status = "Submitted";
    server.use(
      http.put(api(`/me/practice-attempts/${ATTEMPT}/answers`), () =>
        fail(409, status === "Active" ? "Answer revision conflict." : "Attempt is closed."),
      ),
      http.get(api(`/me/practice-attempts/${ATTEMPT}`), () => ok(attempt({ status }))),
    );
    await expect(serverGateway.saveAnswer(ATTEMPT, operation)).rejects.toMatchObject({ kind: "attempt-closed" });
    status = "Active";
    const conflict = await serverGateway.saveAnswer(ATTEMPT, operation).catch((error: unknown) => error);
    expect(conflict).toBeInstanceOf(ApiFailure);
  });

  it("reads the result of exactly this attempt, with its number and the programs saved in it", async () => {
    server.use(
      http.get(api(`/me/practice-attempts/${ATTEMPT}/result`), () => ok({ result: row(), review: null, scenario: null })),
      http.get(api(`/me/practice-attempts/${ATTEMPT}`), () =>
        ok(
          attempt({
            status: "Submitted",
            submittedAt: "2026-12-08T01:10:00Z",
            answers: [
              {
                attemptQuestionId: QUESTION,
                answer: { kind: "Coding", sourceCode: "int main(void){}", languageCode: "c-gcc-9.2.0" },
                revision: 2,
                lastOperationId: "op",
                serverSavedAt: "2026-12-08T01:05:00Z",
              },
            ],
          }),
        ),
      ),
      http.get(api(`/me/practice-activities/${ACTIVITY}`), () => ok(activity())),
    );
    expect(await serverGateway.getResult(ATTEMPT)).toEqual({
      attempt: {
        attemptId: ATTEMPT,
        number: 2,
        status: "Submitted",
        startedAt: "2026-12-08T01:00:00Z",
        submittedAt: "2026-12-08T01:10:00Z",
        gradingStatus: "Complete",
        totalScore: 3,
        maxScore: 4,
        scoreOnTen: 7.5,
        passed: true,
      },
      practiceId: ACTIVITY,
      paperName: "OOP basics",
      // The server withheld the review; none is made up.
      review: null,
      programs: { [QUESTION]: { sourceCode: "int main(void){}", languageCode: "c-gcc-9.2.0" } },
    });
  });

  it("keeps a pending grade as no score, not zero", async () => {
    server.use(
      http.get(api(`/me/practice-attempts/${ATTEMPT}/result`), () =>
        ok({ result: row({ gradingStatus: "NeedsManual", autoScore: null, manualScore: null, totalScore: null, scoreOnTen: null, passed: null }), review: null }),
      ),
      http.get(api(`/me/practice-attempts/${ATTEMPT}`), () => ok(attempt({ status: "Submitted" }))),
      http.get(api(`/me/practice-activities/${ACTIVITY}`), () => fail(404, "Activity not found.")),
    );
    const result = await serverGateway.getResult(ATTEMPT);
    expect(result.attempt).toMatchObject({ gradingStatus: "NeedsManual", totalScore: null, scoreOnTen: null, passed: null });
    // The activity can no longer be read (unpublished, say): the result still opens, without a name.
    expect(result.paperName).toBe("");
  });

  it("reads the history and the progress of one activity", async () => {
    let query = new URLSearchParams();
    server.use(
      http.get(api(`/me/practice-activities/${ACTIVITY}/attempts`), ({ request }) => {
        query = new URL(request.url).searchParams;
        return ok(
          page([
            { attemptId: "a-2", attemptNumber: 2, status: "Abandoned", startedAt: "2026-12-08T02:00:00Z", deadlineAt: null, submittedAt: "2026-12-08T02:01:00Z", revision: "r", result: row({ gradingStatus: "NotGraded", totalScore: null, scoreOnTen: null, passed: null }) },
            { attemptId: "a-1", attemptNumber: 1, status: "Submitted", startedAt: "2026-12-08T01:00:00Z", deadlineAt: null, submittedAt: "2026-12-08T01:10:00Z", revision: "r", result: row() },
          ]),
        );
      }),
      http.get(api(`/me/practice-activities/${ACTIVITY}/progress`), () =>
        ok({ totalAttempts: 2, submittedAttempts: 1, abandonedAttempts: 1, latestAttemptId: "a-2", latestScore: null, bestAttemptId: "a-1", bestScore: 3, maxScore: 4 }),
      ),
    );
    const history = await serverGateway.listAttempts(ACTIVITY, 1);
    expect(Object.fromEntries(query)).toEqual({ Page: "1", PageSize: "9" });
    expect(history.items.map((item) => [item.number, item.status, item.totalScore])).toEqual([
      [2, "Abandoned", null],
      [1, "Submitted", 3],
    ]);
    expect(await serverGateway.getProgress(ACTIVITY)).toMatchObject({ submittedAttempts: 1, abandonedAttempts: 1, bestScore: 3 });
  });
});
