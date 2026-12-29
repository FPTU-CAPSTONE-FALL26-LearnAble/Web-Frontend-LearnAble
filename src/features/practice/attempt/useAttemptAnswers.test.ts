import { act, renderHook } from "@testing-library/react";
import type { AnswerOperation, StoredAnswer, StudentQuestion } from "@/api/assessmentAttempt";
import { formatRemaining, useAttemptAnswers } from "./useAttemptAnswers";
import { clearPracticeAnswerDrafts, practiceDraftKey } from "@/lib/practiceAnswerDrafts";

const question = (attemptQuestionId: string, questionType: StudentQuestion["questionType"]): StudentQuestion => ({
  attemptQuestionId,
  questionType,
  position: 1,
  content: "Stem",
  maxWords: null,
  audio: null,
  options: [],
  images: [],
  answerFormat: null,
});
const questions = [question("single", "Single"), question("essay", "Essay"), question("code", "Coding")];
const STARTER = "int main(void) {\n  return 0;\n}\n";
const cQuestion: StudentQuestion = {
  ...question("c", "Coding"),
  coding: {
    languageCode: "c-gcc-9.2.0",
    starterCode: STARTER,
    starterCodes: { "c-gcc-9.2.0": STARTER, "c-clang-7.0.1": STARTER },
    inputDescription: "",
    outputDescription: "",
    constraints: "",
    cpuSeconds: 2,
    wallSeconds: 5,
    memoryKb: 131072,
    examples: [{ input: "1\n", expectedOutput: "1\n" }],
  },
};
const accepted = (operation: AnswerOperation) => ({
  attemptId: "a",
  attemptQuestionId: operation.attemptQuestionId,
  operationId: operation.operationId,
  acceptedRevision: operation.revision,
  serverSavedAt: "",
  serverNow: "",
  deadlineAt: "",
  status: "Active",
});

describe("useAttemptAnswers", () => {
  it("retains acknowledged answers as evidence and stops deferred writes after terminal mismatch", async () => {
    vi.useFakeTimers();
    const key = practiceDraftKey("evidence-student", "evidence-attempt")!;
    const save = vi.fn(async (operation: AnswerOperation) => accepted(operation));
    const stored: StoredAnswer[] = [{ attemptQuestionId: "single", answer: { kind: "Single", selectedOptionIds: ["a"] }, revision: 1, lastOperationId: "saved", serverSavedAt: "" }];
    const { result, unmount } = renderHook(() => useAttemptAnswers({ questions, stored, save, draftKey: key }));
    act(() => result.current.change("essay", "Evidence before deadline"));
    act(() => result.current.retainTerminalDraft());
    await act(async () => { vi.advanceTimersByTime(2000); window.dispatchEvent(new Event("online")); });
    expect(save).not.toHaveBeenCalled();
    const evidence = JSON.parse(sessionStorage.getItem(key)!);
    expect(evidence).toEqual(expect.arrayContaining([
      expect.objectContaining({ questionId: "single", value: "a" }),
      expect.objectContaining({ questionId: "essay", value: "Evidence before deadline" }),
    ]));
    unmount();
    expect(sessionStorage.getItem(key)).toContain("Evidence before deadline");
    clearPracticeAnswerDrafts();
    expect(sessionStorage.getItem(key)).toBeNull();
  });
  afterEach(() => vi.useRealTimers());

  it("saves a choice at once, on top of the stored revision", async () => {
    const save = vi.fn(async (operation: AnswerOperation) => accepted(operation));
    const stored = [
      {
        attemptQuestionId: "single",
        answer: { kind: "Single" as const, selectedOptionIds: ["a"] },
        revision: 4,
        lastOperationId: "old",
        serverSavedAt: "",
      },
    ];
    const { result } = renderHook(() => useAttemptAnswers({ questions, stored, save }));
    expect(result.current.answers).toEqual({ single: "a" });

    await act(async () => result.current.change("single", "b"));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        attemptQuestionId: "single",
        baseRevision: 4,
        revision: 5,
        answer: { kind: "Single", selectedOptionIds: ["b"] },
      }),
    );
    expect(result.current.saveState).toBe("saved");

    // The next change builds on the revision the Backend accepted.
    await act(async () => result.current.change("single", "c"));
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ baseRevision: 5, revision: 6 }));
  });

  it("saves typing once the student pauses, as one request", async () => {
    vi.useFakeTimers();
    const save = vi.fn(async (operation: AnswerOperation) => accepted(operation));
    const { result } = renderHook(() => useAttemptAnswers({ questions, stored: [], save }));
    act(() => {
      result.current.change("essay", "A");
      result.current.change("essay", "A class");
    });
    expect(save).not.toHaveBeenCalled();
    expect(result.current.saveState).toBe("saving");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(800);
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0][0].answer).toEqual({ kind: "Essay", text: "A class" });
  });

  it("keeps a failed answer pending and hands it to the submit", async () => {
    const save = vi.fn().mockRejectedValue(new TypeError("offline"));
    const { result } = renderHook(() => useAttemptAnswers({ questions, stored: [], save }));
    await act(async () => result.current.change("single", "a"));
    expect(result.current.saveFailed).toBe(true);
    expect(result.current.saveState).toBe("error");
    expect(result.current.answers.single).toBe("a");

    let final: AnswerOperation[] = [];
    await act(async () => {
      final = await result.current.finalAnswers();
    });
    expect(final).toEqual([
      expect.objectContaining({ attemptQuestionId: "single", baseRevision: 0, revision: 1 }),
    ]);
  });

  describe("unhappy-case answer recovery", () => {
    const draftKey = practiceDraftKey("student-a", "attempt-a");
    const storedFrom = (operation: AnswerOperation): StoredAnswer => ({
      attemptQuestionId: operation.attemptQuestionId, answer: operation.answer, revision: operation.revision,
      lastOperationId: operation.operationId, serverSavedAt: "2026-12-23T10:00:00Z",
    });
    beforeEach(() => sessionStorage.clear());
    afterEach(() => sessionStorage.clear());

    it("restores an unsent essay after reload even before the debounce", async () => {
      vi.useFakeTimers();
      const save = vi.fn(async (op: AnswerOperation) => accepted(op));
      const first = renderHook(() => useAttemptAnswers({ questions, stored: [], save, draftKey }));
      act(() => first.result.current.change("essay", "My draft"));
      expect(save).not.toHaveBeenCalled();
      first.unmount();
      const reopened = renderHook(() => useAttemptAnswers({ questions, stored: [], save, draftKey }));
      expect(reopened.result.current.answers.essay).toBe("My draft");
      await act(async () => { await vi.advanceTimersByTimeAsync(800); });
      expect(save).toHaveBeenCalledWith(expect.objectContaining({ answer: { kind: "Essay", text: "My draft" } }));
      expect(sessionStorage.getItem(draftKey!)).toBeNull();
    });

    it("retries a lost ACK verbatim before sending the newer edit with the next revision", async () => {
      let server: AnswerOperation | undefined;
      const save = vi.fn(async (op: AnswerOperation) => {
        if (server?.operationId === op.operationId) return accepted(server);
        if (op.baseRevision !== (server?.revision ?? 0)) throw new Error("revision conflict");
        const first = !server; server = op;
        if (first) throw new TypeError("response lost after commit");
        return accepted(op);
      });
      const { result } = renderHook(() => useAttemptAnswers({ questions, stored: [], save, draftKey }));
      await act(async () => result.current.change("single", "a"));
      expect(result.current.saveFailed).toBe(true);
      await act(async () => result.current.change("single", "b"));
      expect(save.mock.calls[1][0]).toEqual(save.mock.calls[0][0]);
      expect(save.mock.calls[2][0]).toMatchObject({ baseRevision: 1, revision: 2, answer: { selectedOptionIds: ["b"] } });
      expect(result.current.saveFailed).toBe(false);
      expect(await result.current.finalAnswers()).toEqual([]);
    });

    it("keeps the same pending operation for final-submit retries and restores another tab's committed acknowledgment safely", async () => {
      const save = vi.fn().mockRejectedValue(new TypeError("lost ACK"));
      const first = renderHook(() => useAttemptAnswers({ questions, stored: [], save, draftKey }));
      await act(async () => first.result.current.change("single", "a"));
      const op = save.mock.calls[0][0] as AnswerOperation;
      expect(await first.result.current.finalAnswers()).toEqual([op]);
      expect(await first.result.current.finalAnswers()).toEqual([op]);
      first.unmount();
      const reopened = renderHook(() => useAttemptAnswers({ questions, stored: [storedFrom(op)], save, draftKey }));
      expect(reopened.result.current.answers.single).toBe("a");
      expect(await reopened.result.current.finalAnswers()).toEqual([]);
      expect(save).toHaveBeenCalledTimes(1);
      expect(sessionStorage.getItem(draftKey!)).toBeNull();
    });

    it("keeps a failed draft isolated by student and attempt, and purges it on session change", async () => {
      const save = vi.fn().mockRejectedValue(new TypeError("offline"));
      const first = renderHook(() => useAttemptAnswers({ questions, stored: [], save, draftKey }));
      await act(async () => first.result.current.change("single", "a"));
      const original = save.mock.calls[0][0];
      first.unmount();
      const other = renderHook(() => useAttemptAnswers({ questions, stored: [], save, draftKey: practiceDraftKey("student-b", "attempt-a") }));
      expect(other.result.current.answers.single).toBeUndefined();
      other.unmount();
      const reopened = renderHook(() => useAttemptAnswers({ questions, stored: [], save, draftKey }));
      expect(reopened.result.current.answers.single).toBe("a");
      await act(async () => reopened.result.current.retry());
      expect(save.mock.calls.at(-1)?.[0]).toEqual(original);
      clearPracticeAnswerDrafts();
      expect(sessionStorage.getItem(draftKey!)).toBeNull();
      await act(async () => reopened.result.current.change("single", "b"));
      expect(sessionStorage.getItem(draftKey!)).toBeNull();
    });

    it("preserves a conflicting local draft across reload and requires an explicit choice before rebasing", async () => {
      const offline = vi.fn().mockRejectedValue(new TypeError("offline"));
      const first = renderHook(() => useAttemptAnswers({ questions, stored: [], save: offline, draftKey }));
      await act(async () => first.result.current.change("single", "a"));
      first.unmount();
      const server = { attemptQuestionId: "single", answer: { kind: "Single" as const, selectedOptionIds: ["b"] }, revision: 1, lastOperationId: "another-tab", serverSavedAt: "" };
      const save = vi.fn(async (op: AnswerOperation) => accepted(op));
      let reopened = renderHook(() => useAttemptAnswers({ questions, stored: [server], save, readStored: async () => [server], draftKey }));
      expect(reopened.result.current.answers.single).toBe("a");
      expect(reopened.result.current.hasConflict).toBe(true);
      await expect(reopened.result.current.finalAnswers()).rejects.toThrow(/changed on the server/);
      expect(save).not.toHaveBeenCalled();
      reopened.unmount();
      reopened = renderHook(() => useAttemptAnswers({ questions, stored: [server], save, readStored: async () => [server], draftKey }));
      expect(reopened.result.current.hasConflict).toBe(true);
      await act(async () => reopened.result.current.resolveConflict(true));
      expect(save).toHaveBeenCalledWith(expect.objectContaining({ baseRevision: 1, revision: 2, answer: { selectedOptionIds: ["a"], kind: "Single" } }));
      expect(reopened.result.current.hasConflict).toBe(false);
      expect(await reopened.result.current.finalAnswers()).toEqual([]);
    });

    it("settles a lost operation even if a reload snapshot still matches the student's reverted answer", async () => {
      const before: StoredAnswer = { attemptQuestionId: "single", answer: { kind: "Single", selectedOptionIds: ["a"] }, revision: 1, lastOperationId: "old", serverSavedAt: "" };
      const offline = vi.fn().mockRejectedValue(new TypeError("offline"));
      const first = renderHook(() => useAttemptAnswers({ questions, stored: [before], save: offline, draftKey }));
      await act(async () => first.result.current.change("single", "b"));
      await act(async () => first.result.current.change("single", "a"));
      const unknown = offline.mock.calls[0][0];
      first.unmount();
      const save = vi.fn(async (op: AnswerOperation) => accepted(op));
      const reopened = renderHook(() => useAttemptAnswers({ questions, stored: [before], save, draftKey }));
      expect(reopened.result.current.answers.single).toBe("a");
      await act(async () => reopened.result.current.retry());
      expect(save.mock.calls[0][0]).toEqual(unknown);
      expect(save.mock.calls[1][0]).toMatchObject({ baseRevision: 2, revision: 3, answer: { selectedOptionIds: ["a"] } });
      expect(await reopened.result.current.finalAnswers()).toEqual([]);
    });

    it("does not submit an older unknown operation in place of a newer local edit", async () => {
      const save = vi.fn().mockRejectedValue(new TypeError("offline"));
      const { result } = renderHook(() => useAttemptAnswers({ questions, stored: [], save, draftKey }));
      await act(async () => result.current.change("single", "a"));
      await act(async () => result.current.change("single", "b"));
      await expect(result.current.finalAnswers()).rejects.toThrow(/could not be confirmed/);
      expect(save.mock.calls.every(call => JSON.stringify(call[0]) === JSON.stringify(save.mock.calls[0][0]))).toBe(true);
      expect(result.current.answers.single).toBe("b");
    });
  });

  it("never answers a coding question the web editor cannot edit", async () => {
    const save = vi.fn(async (operation: AnswerOperation) => accepted(operation));
    const python = { ...cQuestion, attemptQuestionId: "py", coding: { ...cQuestion.coding!, languageCode: "python3" } };
    const { result } = renderHook(() => useAttemptAnswers({ questions: [python], stored: [], save }));
    await act(async () => result.current.change("py", "print(1)"));
    expect(save).not.toHaveBeenCalled();
    expect(result.current.answers.py).toBeUndefined();
  });

  describe("a C coding question", () => {
    const program = (attemptQuestionId: string, sourceCode: string, revision = 3) => ({
      attemptQuestionId,
      answer: { kind: "Coding" as const, sourceCode, languageCode: "c-clang-7.0.1" },
      revision,
      lastOperationId: "old",
      serverSavedAt: "",
    });

    it("saves the program as soon as the workspace reports it, in the question's runtime", async () => {
      const save = vi.fn(async (operation: AnswerOperation) => accepted(operation));
      const { result } = renderHook(() => useAttemptAnswers({ questions: [cQuestion], stored: [], save }));
      await act(async () => result.current.change("c", "int main(void) { return 1; }"));
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({
          baseRevision: 0,
          revision: 1,
          answer: { kind: "Coding", sourceCode: "int main(void) { return 1; }", languageCode: "c-gcc-9.2.0" },
        }),
      );
      expect(result.current.answers.c).toBe("int main(void) { return 1; }");
    });

    it("keeps a stored program in the runtime it was saved in", async () => {
      const save = vi.fn(async (operation: AnswerOperation) => accepted(operation));
      const { result } = renderHook(() =>
        useAttemptAnswers({ questions: [cQuestion], stored: [program("c", "int x;")], save }),
      );
      expect(result.current.answers.c).toBe("int x;");
      await act(async () => result.current.change("c", "int y;"));
      expect(save.mock.calls[0][0]).toMatchObject({
        baseRevision: 3,
        answer: { sourceCode: "int y;", languageCode: "c-clang-7.0.1" },
      });
    });

    it("clears a saved program when the code goes back to the starter", async () => {
      const save = vi.fn(async (operation: AnswerOperation) => accepted(operation));
      const { result } = renderHook(() =>
        useAttemptAnswers({ questions: [cQuestion], stored: [program("c", "int x;")], save }),
      );
      await act(async () => result.current.change("c", undefined));
      expect(save.mock.calls[0][0].answer).toEqual({ kind: "Coding", sourceCode: "", languageCode: "c-clang-7.0.1" });
      expect(result.current.answers.c).toBeUndefined();
    });

    it("sends nothing when there is no program to clear, now or on submit", async () => {
      const save = vi.fn(async (operation: AnswerOperation) => accepted(operation));
      const { result } = renderHook(() => useAttemptAnswers({ questions: [cQuestion], stored: [], save }));
      await act(async () => result.current.change("c", undefined));
      expect(save).not.toHaveBeenCalled();
      expect(result.current.saveState).toBe("saved");
      await expect(result.current.finalAnswers()).resolves.toEqual([]);
    });

    it("gives a run the revision the Backend accepted, after saving a waiting change", async () => {
      let release: () => void = () => {};
      const save = vi.fn(
        (operation: AnswerOperation) =>
          new Promise<ReturnType<typeof accepted>>((resolve) => {
            release = () => resolve(accepted(operation));
          }),
      );
      const { result } = renderHook(() =>
        useAttemptAnswers({ questions: [cQuestion], stored: [program("c", "int x;", 7)], save }),
      );
      act(() => result.current.change("c", "int y;"));
      let revision: number | null = null;
      const asked = result.current.savedRevision("c", "int y;").then((value) => {
        revision = value;
      });
      await act(async () => {
        await vi.waitFor(() => expect(save).toHaveBeenCalledOnce());
        // The run is still waiting for the save.
        expect(revision).toBeNull();
        release();
        await asked;
      });
      expect(revision).toBe(8);
      // The program the run asked for was already saved: it is not sent twice.
      expect(save).toHaveBeenCalledOnce();
    });

    it("saves untouched starter code for a run, as the desktop does, and only once", async () => {
      const save = vi.fn(async (operation: AnswerOperation) => accepted(operation));
      const { result } = renderHook(() => useAttemptAnswers({ questions: [cQuestion], stored: [], save }));
      let revision: number | null = null;
      await act(async () => {
        revision = await result.current.savedRevision("c", STARTER);
      });
      expect(revision).toBe(1);
      expect(save.mock.calls[0][0]).toMatchObject({
        baseRevision: 0,
        revision: 1,
        answer: { kind: "Coding", sourceCode: STARTER, languageCode: "c-gcc-9.2.0" },
      });
      // Starter code still reads as no answer on screen.
      expect(result.current.answers.c).toBeUndefined();
      await act(async () => {
        revision = await result.current.savedRevision("c", STARTER);
      });
      expect(revision).toBe(1);
      expect(save).toHaveBeenCalledOnce();
    });

    it("drops a waiting clear once the run has saved the starter, so submit does not undo it", async () => {
      const save = vi
        .fn<(operation: AnswerOperation) => Promise<ReturnType<typeof accepted>>>()
        .mockRejectedValueOnce(new TypeError("offline"))
        .mockImplementation(async (operation) => accepted(operation));
      const { result } = renderHook(() =>
        useAttemptAnswers({ questions: [cQuestion], stored: [program("c", "int x;")], save }),
      );
      // Back to the starter: the clear fails and waits to be sent again.
      await act(async () => result.current.change("c", undefined));
      expect(result.current.saveFailed).toBe(true);
      await act(async () => {
        await result.current.savedRevision("c", STARTER);
      });
      expect(save.mock.calls.at(-1)?.[0].answer).toMatchObject({ sourceCode: STARTER });
      expect(result.current.saveFailed).toBe(false);
      await expect(result.current.finalAnswers()).resolves.toEqual([]);
    });

    it("runs nothing from an empty editor and reports a failed save", async () => {
      const failing = vi.fn().mockRejectedValue(new TypeError("offline"));
      const { result } = renderHook(() => useAttemptAnswers({ questions: [cQuestion], stored: [], save: failing }));
      await expect(result.current.savedRevision("c", "  \n")).resolves.toBeNull();
      expect(failing).not.toHaveBeenCalled();
      await act(async () => {
        await expect(result.current.savedRevision("c", "int x;")).rejects.toThrow("code-run:save-failed");
      });
      expect(result.current.saveFailed).toBe(true);
    });
  });

  it("formats the remaining time", () => {
    expect(formatRemaining(65)).toBe("01:05");
    expect(formatRemaining(3725)).toBe("1:02:05");
  });
});
