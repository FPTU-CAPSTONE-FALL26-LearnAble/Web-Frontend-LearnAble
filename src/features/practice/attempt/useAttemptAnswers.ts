import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import {
  answerPayloadSchema,
  newOperationId,
  type AnswerOperation,
  type AnswerPayload,
  type SaveAnswerResult,
  type StoredAnswer,
  type StudentQuestion,
} from "@/api/assessmentAttempt";
import { practiceDraftEpoch } from "@/lib/practiceAnswerDrafts";
import type { SaveState } from "@/shared/ui/patterns/exam/SaveStatus";
import type { Answer, Answers } from "@/shared/ui/patterns/exam/assessment-player-types";
import { isSupportedCoding, storedLanguages, toAnswerPayload, toPlayerAnswers } from "./playerMapping";
import { recoveryCopy } from "./recoveryCopy";

const TYPING_PAUSE_MS = 800;
const nothingToClear = (operation: AnswerOperation, programs: Record<string, string>) =>
  operation.answer.kind === "Coding" && !operation.answer.sourceCode && !programs[operation.attemptQuestionId];
const storedPrograms = (stored: StoredAnswer[]) => Object.fromEntries(stored.flatMap(({ attemptQuestionId, answer }) =>
  answer.kind === "Coding" ? [[attemptQuestionId, answer.sourceCode ?? ""]] : []));

/** The operation is immutable until the server confirms it. The desired answer may keep changing. */
const operationSchema = z.object({ operationId: z.string().min(1), attemptQuestionId: z.string(), baseRevision: z.number().int().nonnegative(), revision: z.number().int().positive(), answer: answerPayloadSchema })
  .refine(op => op.revision === op.baseRevision + 1);
const draftSchema = z.array(z.object({
  questionId: z.string(), value: z.union([z.string(), z.array(z.string()), z.null()]), dirty: z.boolean(),
  baseRevision: z.number().int().nonnegative(), operation: operationSchema.optional(), run: z.boolean().optional(), conflicted: z.boolean().optional(),
}));
type Draft = z.infer<typeof draftSchema>[number];
type Outstanding = { operation: AnswerOperation; run: boolean };

function sameAnswer(a: AnswerPayload, b: AnswerPayload) {
  return a.kind === b.kind && (a.text ?? "") === (b.text ?? "") && (a.sourceCode ?? "") === (b.sourceCode ?? "") &&
    (a.languageCode ?? "") === (b.languageCode ?? "") &&
    JSON.stringify([...(a.selectedOptionIds ?? [])].sort()) === JSON.stringify([...(b.selectedOptionIds ?? [])].sort());
}
/** The terminal receipt is authoritative, even if the submit request returned 200. */
function matchesAnswer(question: StudentQuestion, value: Answer, stored: StoredAnswer[], language?: string) {
  const saved = stored.find(a => a.attemptQuestionId === question.attemptQuestionId);
  const actual = saved?.answer.kind === "Coding"
    ? toAnswerPayload(question, saved.answer.sourceCode ?? undefined, saved.answer.languageCode ?? language)
    : saved?.answer ?? toAnswerPayload(question, undefined, language);
  const desired = toAnswerPayload(question, value, language ?? saved?.answer.languageCode ?? undefined);
  return sameAnswer(actual, desired);
}

/** On reload after the server closed the attempt, check local drafts before deleting them. */
export function hasUnconfirmedTerminalDraft(questions: StudentQuestion[], stored: StoredAnswer[], key: string | null) {
  if (!key) return false;
  let raw: string | null;
  try { raw = sessionStorage.getItem(key); } catch { return false; }
  if (!raw) return false;
  try {
    const parsed = draftSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return true;
    return parsed.data.some(draft => {
      const question = questions.find(q => q.attemptQuestionId === draft.questionId);
      if (!question || (question.questionType === "Coding" && !isSupportedCoding(question))) return true;
      return !matchesAnswer(question, draft.value ?? undefined, stored, draft.operation?.answer.languageCode ?? undefined);
    });
  } catch { return true; }
}

const acknowledges = (saved: StoredAnswer | undefined, op: AnswerOperation) =>
  saved?.lastOperationId === op.operationId && saved.revision === op.revision && sameAnswer(saved.answer, op.answer);

function restore(questions: StudentQuestion[], stored: StoredAnswer[], key?: string | null) {
  const answers = toPlayerAnswers(stored);
  const pending = new Set<string>();
  const outstanding = new Map<string, Outstanding>();
  const conflicts = new Set<string>();
  const revisions = Object.fromEntries(stored.map(a => [a.attemptQuestionId, a.revision]));
  try {
    const drafts = key ? draftSchema.safeParse(JSON.parse(sessionStorage.getItem(key) ?? "[]")) : null;
    if (drafts?.success) for (const d of drafts.data) {
      const question = questions.find(q => q.attemptQuestionId === d.questionId);
      if (!question || (question.questionType === "Coding" && !isSupportedCoding(question))) continue;
      if (d.operation && (d.operation.attemptQuestionId !== d.questionId || d.operation.answer.kind !== question.questionType)) continue;
      const server = stored.find(a => a.attemptQuestionId === d.questionId);
      const revision = server?.revision ?? 0;
      const accepted = d.operation ? acknowledges(server, d.operation) : false;
      const desired = toAnswerPayload(question, d.value ?? undefined, server?.answer.languageCode ?? undefined);
      const matchesServer = Boolean(server && sameAnswer(server.answer, desired));
      // When the snapshot is still at the operation's base revision it may have raced the old request.
      // Even if the student has reverted to the stored answer, the unresolved operation must be settled first.
      const unresolved = d.operation && !accepted && (revision === d.operation.baseRevision || !matchesServer);
      if (d.dirty && (!matchesServer || unresolved)) {
        answers[d.questionId] = d.value ?? undefined;
        pending.add(d.questionId);
      }
      if (d.operation && unresolved) outstanding.set(d.questionId, { operation: d.operation, run: Boolean(d.run) });
      // A different writer advanced this question. Keep the draft but never overwrite silently.
      if ((pending.has(d.questionId) || outstanding.has(d.questionId)) && !accepted && (d.conflicted || revision !== d.baseRevision)) conflicts.add(d.questionId);
    }
  } catch { /* A missing/corrupt tab cache cannot replace the server snapshot. */ }
  return { answers, pending, outstanding, conflicts, revisions };
}

/** Answer outbox, scoped to one student/attempt. Failed operations are retried verbatim. */
export function useAttemptAnswers({ questions, stored, save, draftKey, readStored }: {
  questions: StudentQuestion[];
  stored: StoredAnswer[];
  save: (operation: AnswerOperation) => Promise<Pick<SaveAnswerResult, "acceptedRevision">>;
  draftKey?: string | null;
  readStored?: () => Promise<StoredAnswer[]>;
}) {
  const [initial] = useState(() => restore(questions, stored, draftKey));
  const [answers, setAnswers] = useState<Answers>(initial.answers);
  const [saveState, setSaveState] = useState<SaveState>(initial.pending.size || initial.outstanding.size ? "error" : "saved");
  const [saveFailed, setSaveFailed] = useState(Boolean(initial.pending.size || initial.outstanding.size));
  const [hasConflict, setHasConflict] = useState(Boolean(initial.conflicts.size));
  const [draftDurable, setDraftDurable] = useState(Boolean(draftKey));
  const byId = useMemo(() => new Map(questions.map(q => [q.attemptQuestionId, q])), [questions]);
  const latest = useRef(initial.answers);
  const revisions = useRef<Record<string, number>>(initial.revisions);
  const languages = useRef<Record<string, string>>(storedLanguages(stored));
  const programs = useRef<Record<string, string>>(storedPrograms(stored));
  const pending = useRef(initial.pending);
  const outstanding = useRef(initial.outstanding);
  const conflicts = useRef(initial.conflicts);
  const failed = useRef(new Set([...initial.pending, ...initial.outstanding.keys()]));
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const chains = useRef(new Map<string, Promise<void>>());
  const inFlight = useRef(0);
  const active = useRef(true);
  const finished = useRef(false);
  const epoch = useRef(practiceDraftEpoch());
  const saveRef = useRef(save);
  const readRef = useRef(readStored);
  useEffect(() => { saveRef.current = save; readRef.current = readStored; }, [save, readStored]);

  const persist = useCallback(() => {
    if (!active.current || finished.current || practiceDraftEpoch() !== epoch.current) return;
    if (!draftKey) return;
    const entries: Draft[] = [...new Set([...pending.current, ...outstanding.current.keys()])].map(questionId => {
      const op = outstanding.current.get(questionId);
      return { questionId, value: latest.current[questionId] ?? null, dirty: pending.current.has(questionId),
        baseRevision: op?.operation.baseRevision ?? revisions.current[questionId] ?? 0, operation: op?.operation, run: op?.run, conflicted: conflicts.current.has(questionId) };
    });
    try {
      if (entries.length) sessionStorage.setItem(draftKey, JSON.stringify(entries)); else sessionStorage.removeItem(draftKey);
      setDraftDurable(true);
    } catch { setDraftDurable(false); }
  }, [draftKey]);

  const refreshStatus = useCallback(() => {
    if (!active.current || finished.current) return;
    const hasFailure = failed.current.size > 0 || conflicts.current.size > 0;
    setSaveFailed(hasFailure);
    setHasConflict(conflicts.current.size > 0);
    const offline = typeof navigator !== "undefined" && !navigator.onLine;
    setSaveState(hasFailure ? (offline ? "offline" : "error") : inFlight.current || pending.current.size || outstanding.current.size ? "saving" : "saved");
  }, []);

  const desiredFor = useCallback((id: string) => {
    const q = byId.get(id);
    return q ? toAnswerPayload(q, latest.current[id], languages.current[id]) : null;
  }, [byId]);

  const operationFor = useCallback((id: string): AnswerOperation | null => {
    const answer = desiredFor(id);
    if (!answer) return null;
    const baseRevision = revisions.current[id] ?? 0;
    return { operationId: newOperationId(), attemptQuestionId: id, baseRevision, revision: baseRevision + 1, answer };
  }, [desiredFor]);

  const accept = useCallback((id: string, op: Outstanding, revision: number) => {
    revisions.current[id] = revision;
    if (op.operation.answer.kind === "Coding") {
      programs.current[id] = op.operation.answer.sourceCode ?? "";
      if (op.operation.answer.languageCode) languages.current[id] = op.operation.answer.languageCode;
    }
    outstanding.current.delete(id);
    failed.current.delete(id);
    conflicts.current.delete(id);
    const desired = desiredFor(id);
    if (desired && (sameAnswer(desired, op.operation.answer) || (op.run && (latest.current[id] === undefined || latest.current[id] === op.operation.answer.sourceCode)))) pending.current.delete(id);
    persist();
  }, [desiredFor, persist]);

  /** Record the exact payload before the request. Never mint a new ID for an unknown outcome. */
  const send = useCallback(async (id: string, op: Outstanding): Promise<boolean> => {
    if (!active.current || finished.current || practiceDraftEpoch() !== epoch.current || conflicts.current.has(id)) return false;
    outstanding.current.set(id, op);
    persist();
    inFlight.current += 1;
    refreshStatus();
    try {
      const result = await saveRef.current(op.operation);
      if (result.acceptedRevision !== op.operation.revision) throw new Error("Unexpected answer revision");
      accept(id, op, result.acceptedRevision);
      return true;
    } catch {
      // The response may have been lost after commit. A read can prove acknowledgement, not grant permission to overwrite another tab.
      try {
        const snapshot = await readRef.current?.();
        const server = snapshot?.find(a => a.attemptQuestionId === id);
        if (acknowledges(server, op.operation)) {
          accept(id, op, server!.revision);
          return true;
        }
        if (snapshot && (server?.revision ?? 0) !== op.operation.baseRevision) conflicts.current.add(id);
      } catch { /* Offline: preserve the operation unchanged for retry. */ }
      failed.current.add(id);
      return false;
    } finally {
      inFlight.current -= 1;
      persist();
      refreshStatus();
    }
  }, [accept, persist, refreshStatus]);

  const queue = useCallback(<T,>(id: string, work: () => Promise<T>) => {
    const next = (chains.current.get(id) ?? Promise.resolve()).then(work);
    chains.current.set(id, next.then(() => undefined, () => undefined));
    return next;
  }, []);

  const flush = useCallback((id: string) => {
    timers.current.delete(id);
    return queue(id, async () => {
      if (!active.current || finished.current || practiceDraftEpoch() !== epoch.current || conflicts.current.has(id)) return false;
      const previous = outstanding.current.get(id);
      if (previous && !(await send(id, previous))) return false;
      if (!pending.current.has(id)) return true;
      const op = operationFor(id);
      if (!op) return false;
      if (nothingToClear(op, programs.current)) {
        pending.current.delete(id); failed.current.delete(id); persist(); refreshStatus(); return true;
      }
      return send(id, { operation: op, run: false });
    });
  }, [operationFor, persist, queue, refreshStatus, send]);

  const retry = useCallback(async () => {
    const ids = new Set([...pending.current, ...outstanding.current.keys()]);
    for (const id of ids) clearTimeout(timers.current.get(id));
    await Promise.all([...ids].map(flush));
  }, [flush]);

  const retryRef = useRef(retry);
  useEffect(() => { retryRef.current = retry; }, [retry]);
  useEffect(() => {
    active.current = true;
    persist();
    if (pending.current.size || outstanding.current.size) void retryRef.current();
    const online = () => { void retryRef.current(); };
    window.addEventListener("online", online);
    const scheduled = timers.current;
    return () => { active.current = false; scheduled.forEach(clearTimeout); window.removeEventListener("online", online); };
  }, [persist]);

  const change = useCallback((id: string, value: Answer) => {
    const q = byId.get(id);
    if (!q || finished.current || practiceDraftEpoch() !== epoch.current || (q.questionType === "Coding" && !isSupportedCoding(q))) return;
    latest.current = { ...latest.current, [id]: value };
    setAnswers(latest.current);
    pending.current.add(id);
    persist(); // Synchronous, before debounce or a navigation/reload.
    refreshStatus();
    clearTimeout(timers.current.get(id));
    if (q.questionType === "Essay") timers.current.set(id, setTimeout(() => void flush(id), TYPING_PAUSE_MS));
    else void flush(id);
  }, [byId, flush, persist, refreshStatus]);

  /** An explicit choice, never an automatic rebase on a different writer's revision. */
  const resolveConflict = useCallback(async (keepLocal: boolean) => {
    if (!readRef.current) return;
    await Promise.all(chains.current.values());
    let current: StoredAnswer[];
    try { current = await readRef.current(); } catch { return; }
    if (!active.current || finished.current || practiceDraftEpoch() !== epoch.current) return;
    for (const id of [...conflicts.current]) {
      const saved = current.find(a => a.attemptQuestionId === id);
      revisions.current[id] = saved?.revision ?? 0;
      if (saved?.answer.kind === "Coding") {
        programs.current[id] = saved.answer.sourceCode ?? "";
        if (saved.answer.languageCode) languages.current[id] = saved.answer.languageCode;
      } else delete programs.current[id];
      outstanding.current.delete(id);
      conflicts.current.delete(id);
      failed.current.delete(id);
      if (keepLocal) pending.current.add(id);
      else {
        pending.current.delete(id);
        latest.current = { ...latest.current, [id]: saved ? toPlayerAnswers([saved])[id] : undefined };
      }
    }
    setAnswers(latest.current); persist(); refreshStatus();
    if (keepLocal) await retry();
  }, [persist, refreshStatus, retry]);

  const finalAnswers = useCallback(async (): Promise<AnswerOperation[]> => {
    timers.current.forEach(clearTimeout); timers.current.clear();
    await Promise.all(chains.current.values());
    if (finished.current || practiceDraftEpoch() !== epoch.current) throw new Error(recoveryCopy.pendingSubmit);
    if (conflicts.current.size) throw new Error(recoveryCopy.conflict);
    const result: AnswerOperation[] = [];
    for (const id of new Set([...pending.current, ...outstanding.current.keys()])) {
      const previous = outstanding.current.get(id);
      if (previous) {
        const desired = desiredFor(id);
        // The server deduplicates this exact operation within the final submission too.
        if (!previous.run && desired && sameAnswer(desired, previous.operation.answer)) {
          result.push(previous.operation); continue;
        }
        // Two different revisions for one question cannot be sent in a single final answer batch.
        if (!(await send(id, previous))) throw new Error(recoveryCopy.pendingSubmit);
      }
      if (!pending.current.has(id)) continue;
      const op = operationFor(id);
      if (!op || nothingToClear(op, programs.current)) continue;
      outstanding.current.set(id, { operation: op, run: false });
      result.push(op);
    }
    persist();
    return result;
  }, [desiredFor, operationFor, persist, send]);

  const savedRevision = useCallback(async (id: string, code: string): Promise<number | null> => {
    clearTimeout(timers.current.get(id));
    if (!code.trim()) return null;
    if (!(await flush(id))) throw new Error("code-run:save-failed");
    const question = byId.get(id);
    if (!question?.coding) return null;
    return queue(id, async () => {
      const revision = revisions.current[id];
      if (programs.current[id] === code && revision !== undefined) return revision;
      const baseRevision = revision ?? 0;
      const operation: AnswerOperation = { operationId: newOperationId(), attemptQuestionId: id, baseRevision, revision: baseRevision + 1,
        answer: { kind: "Coding", sourceCode: code, languageCode: languages.current[id] ?? question.coding?.languageCode ?? "" } };
      if (!(await send(id, { operation, run: true }))) throw new Error("code-run:save-failed");
      return revisions.current[id];
    });
  }, [byId, flush, queue, send]);

  const matchesStored = useCallback((receipt: StoredAnswer[]) => questions.every(q =>
    (q.questionType === "Coding" && !isSupportedCoding(q)) ||
    matchesAnswer(q, latest.current[q.attemptQuestionId], receipt, languages.current[q.attemptQuestionId])
  ), [questions]);

  const retainTerminalDraft = useCallback(() => {
    // Snapshot every displayed answer, including ones previously acknowledged
    // but missing from the terminal receipt. This is evidence, not a retry queue.
    if (draftKey && practiceDraftEpoch() === epoch.current) {
      try {
        const evidence: Draft[] = questions.map(q => ({ questionId: q.attemptQuestionId,
          value: latest.current[q.attemptQuestionId] ?? null, dirty: true,
          baseRevision: revisions.current[q.attemptQuestionId] ?? 0,
          operation: outstanding.current.get(q.attemptQuestionId)?.operation,
        }));
        sessionStorage.setItem(draftKey, JSON.stringify(evidence));
        setDraftDurable(true);
      } catch { setDraftDurable(false); }
    }
    finished.current = true;
    timers.current.forEach(clearTimeout); timers.current.clear();
  }, [draftKey, questions]);

  const clearDraft = useCallback(() => {
    finished.current = true;
    pending.current.clear(); outstanding.current.clear(); conflicts.current.clear();
    timers.current.forEach(clearTimeout); timers.current.clear();
    try { if (draftKey) sessionStorage.removeItem(draftKey); } catch { /* unavailable */ }
  }, [draftKey]);

  return { answers, change, saveState, saveFailed, finalAnswers, savedRevision, retry, hasConflict, resolveConflict, draftDurable, clearDraft, retainTerminalDraft, matchesStored };
}

/**
 * Time left until `deadlineAt` by the Backend's clock: the offset between
 * `serverNow` and this device is measured once, so a wrong device clock does
 * not change the deadline. `null` when the attempt has no deadline: there is
 * then no countdown, and none is invented.
 */
export function useRemainingSeconds(deadlineAt: string | null, serverNow: string) {
  const offset = useMemo(() => Date.parse(serverNow) - Date.now(), [serverNow]);
  const remaining = useCallback(
    () =>
      deadlineAt === null ? null : Math.max(0, Math.floor((Date.parse(deadlineAt) - (Date.now() + offset)) / 1000)),
    [deadlineAt, offset],
  );
  const [seconds, setSeconds] = useState(remaining);
  useEffect(() => {
    setSeconds(remaining());
    if (deadlineAt === null) return;
    const timer = setInterval(() => setSeconds(remaining()), 1000);
    return () => clearInterval(timer);
  }, [remaining, deadlineAt]);
  return seconds;
}

export function formatRemaining(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}
