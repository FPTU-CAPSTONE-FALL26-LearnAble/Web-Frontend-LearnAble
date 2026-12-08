import type { AnswerOperation } from "@/api/assessmentAttempt";
import { PracticeFlowError } from "./contract";
import { createDemoGateway } from "./demoGateway";

const PAPER = "demo-pro192-oop";
const pick = (questionId: string, optionId: string, operationId = "op-" + questionId): AnswerOperation => ({
  operationId,
  attemptQuestionId: questionId,
  baseRevision: 0,
  revision: 1,
  answer: { kind: "Single", selectedOptionIds: [optionId] },
});

describe("demo gateway (in-memory stand-in that follows the Backend's rules)", () => {
  it("returns the same attempt for a repeated start with the same operation id", async () => {
    const gateway = createDemoGateway();
    const first = await gateway.startAttempt(PAPER, "start-1");
    const again = await gateway.startAttempt(PAPER, "start-1");
    expect(again.attemptId).toBe(first.attemptId);
    expect((await gateway.listAttempts(PAPER, 1)).totalItems).toBe(1);
  });

  it("refuses a second attempt while one is in progress, naming the one to continue", async () => {
    const gateway = createDemoGateway();
    const { attemptId } = await gateway.startAttempt(PAPER, "start-1");
    const refused = await gateway.startAttempt(PAPER, "start-2").catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(PracticeFlowError);
    expect(refused).toMatchObject({ kind: "active-attempt-exists", activeAttemptId: attemptId });
  });

  it("numbers attempts and keeps each one's answers and score apart", async () => {
    const gateway = createDemoGateway();
    const one = await gateway.startAttempt(PAPER, "start-1");
    await gateway.saveAnswer(one.attemptId, pick("oop-1", "oop-1-o1"));
    await gateway.submitAttempt(one.attemptId, "submit-1", []);
    const two = await gateway.startAttempt(PAPER, "start-2");
    await gateway.submitAttempt(two.attemptId, "submit-2", [pick("oop-1", "oop-1-o2")]);

    const first = await gateway.getResult(one.attemptId);
    const second = await gateway.getResult(two.attemptId);
    expect([first.attempt.number, second.attempt.number]).toEqual([1, 2]);
    expect([first.attempt.totalScore, second.attempt.totalScore]).toEqual([1, 0]);
    expect(first.review?.[0].selectedOptionIds).toEqual(["oop-1-o1"]);
    expect(second.review?.[0].selectedOptionIds).toEqual(["oop-1-o2"]);
    expect(await gateway.getProgress(PAPER)).toMatchObject({
      totalAttempts: 2,
      submittedAttempts: 2,
      latestAttemptId: two.attemptId,
      latestScore: 0,
      bestAttemptId: one.attemptId,
      bestScore: 1,
      maxScore: 4,
    });
  });

  it("refuses to save into a submitted attempt", async () => {
    const gateway = createDemoGateway();
    const { attemptId } = await gateway.startAttempt(PAPER, "start-1");
    await gateway.submitAttempt(attemptId, "submit-1", []);
    await expect(gateway.saveAnswer(attemptId, pick("oop-1", "oop-1-o1"))).rejects.toMatchObject({
      kind: "attempt-closed",
    });
  });

  it("gives a deadline only to a timed paper, and submits an attempt past it", async () => {
    let clock = Date.parse("2026-12-07T08:00:00Z");
    const gateway = createDemoGateway({ now: () => clock });
    const untimed = await gateway.startAttempt(PAPER, "start-1");
    expect((await gateway.getAttempt(untimed.attemptId)).deadlineAt).toBeNull();

    const timed = await gateway.startAttempt("demo-mad101-sets", "start-2");
    expect((await gateway.getAttempt(timed.attemptId)).deadlineAt).toBe("2026-12-07T08:15:00.000Z");
    clock += 16 * 60_000;
    expect((await gateway.getAttempt(timed.attemptId)).status).toBe("Submitted");
    // The untimed attempt is still open: nothing closes it but the student.
    expect((await gateway.getAttempt(untimed.attemptId)).status).toBe("Active");
  });

  it("withholds the score until grading is complete and the review unless the activity shows answers", async () => {
    const gateway = createDemoGateway();
    const hidden = await gateway.startAttempt("demo-mad101-sets", "a");
    await gateway.submitAttempt(hidden.attemptId, "s", []);
    const graded = await gateway.getResult(hidden.attemptId);
    expect(graded.review).toBeNull();
    expect(graded.attempt).toMatchObject({ gradingStatus: "Complete", totalScore: 0 });

    const essay = await gateway.startAttempt("demo-pro192-inheritance", "b");
    await gateway.submitAttempt(essay.attemptId, "s", []);
    const pending = await gateway.getResult(essay.attemptId);
    expect(pending.review).toBeNull();
    expect(pending.attempt).toMatchObject({ gradingStatus: "NeedsManual", totalScore: null, scoreOnTen: null, passed: null });
  });
});
