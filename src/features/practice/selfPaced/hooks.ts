import { useCallback, useRef, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { newOperationId } from "@/api/assessmentAttempt";
import { ApiFailure } from "@/api/client";
import { PracticeFlowError, type AttemptResult, type CatalogFilters } from "./contract";
import { practicePaths, selfPacedKeys, useSelfPacedScope } from "./scope";

/** Failures are explained on the page with a way to try again, so no global toast and no silent retry. */
const onPage = { retry: false, meta: { silent: true } } as const;

export function usePracticeCatalog(filters: CatalogFilters) {
  const { studentId, gateway } = useSelfPacedScope();
  return useQuery({
    queryKey: selfPacedKeys.catalog(studentId, filters),
    queryFn: () => gateway!.listPapers(filters),
    enabled: gateway !== null,
    // Changing a filter or the page keeps the last list on screen until the next one arrives.
    placeholderData: keepPreviousData,
    ...onPage,
  });
}

export function usePracticePaper(practiceId: string) {
  const { studentId, gateway } = useSelfPacedScope();
  return useQuery({
    queryKey: selfPacedKeys.paper(studentId, practiceId),
    queryFn: () => gateway!.getPaper(practiceId),
    enabled: gateway !== null && practiceId !== "",
    ...onPage,
  });
}

/** The subjects to filter the catalogue by. A failure only leaves the filter without subjects. */
export function usePracticeSubjects() {
  const { studentId, gateway } = useSelfPacedScope();
  return useQuery({
    queryKey: selfPacedKeys.subjects(studentId),
    queryFn: () => gateway!.listSubjects(),
    enabled: gateway !== null,
    staleTime: 5 * 60_000,
    ...onPage,
  });
}

/** Attempt counts and scores of one activity, by the server's count. */
export function usePracticeProgress(practiceId: string) {
  const { studentId, gateway } = useSelfPacedScope();
  return useQuery({
    queryKey: selfPacedKeys.progress(studentId, practiceId),
    queryFn: () => gateway!.getProgress(practiceId),
    enabled: gateway !== null && practiceId !== "",
    ...onPage,
  });
}

export function usePracticeAttempts(practiceId: string, page: number) {
  const { studentId, gateway } = useSelfPacedScope();
  return useQuery({
    queryKey: selfPacedKeys.attempts(studentId, practiceId, page),
    queryFn: () => gateway!.listAttempts(practiceId, page),
    enabled: gateway !== null && practiceId !== "",
    placeholderData: keepPreviousData,
    ...onPage,
  });
}

/**
 * Reads one attempt for the player. A read, never a start: opening, reloading
 * or going back to this address creates nothing. It is read once per visit and
 * not refetched behind the student's back, because the screen owns the answers
 * from then on.
 */
export function usePracticeAttemptSnapshot(attemptId: string) {
  const { studentId, gateway } = useSelfPacedScope();
  return useQuery({
    queryKey: selfPacedKeys.attempt(studentId, attemptId),
    queryFn: () => gateway!.getAttempt(attemptId),
    enabled: gateway !== null && attemptId !== "",
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    ...onPage,
  });
}

export const RESULT_POLL_MS = 10_000;
/** Polling stops after this many reads; the page then offers "Check again". */
export const RESULT_POLL_LIMIT = 12;

/** Submitted and the score is still on its way: code under test, or waiting for the lecturer. */
export const awaitingGrade = (result: AttemptResult | undefined) =>
  result?.attempt.status === "Submitted" && result.attempt.gradingStatus !== "Complete";

export function usePracticeAttemptResult(attemptId: string) {
  const { studentId, gateway } = useSelfPacedScope();
  const queryClient = useQueryClient();
  const queryKey = selfPacedKeys.result(studentId, attemptId);
  const query = useQuery({
    queryKey,
    queryFn: () => gateway!.getResult(attemptId),
    enabled: gateway !== null && attemptId !== "",
    refetchInterval: (current) =>
      awaitingGrade(current.state.data) && current.state.dataUpdateCount < RESULT_POLL_LIMIT ? RESULT_POLL_MS : false,
    ...onPage,
  });
  const reads = queryClient.getQueryState(queryKey)?.dataUpdateCount ?? 0;
  /** Still waiting for a grade, and the page no longer checks by itself. */
  return { query, pollingStopped: awaitingGrade(query.data) && reads >= RESULT_POLL_LIMIT };
}

/** After an attempt starts or is submitted: the catalogue, the paper with its progress and history, and that attempt's result. */
export async function invalidateAttemptChange(
  queryClient: QueryClient,
  studentId: string,
  practiceId: string,
  attemptId?: string,
) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: selfPacedKeys.catalogs(studentId) }),
    queryClient.invalidateQueries({ queryKey: selfPacedKeys.paperScope(studentId, practiceId) }),
    attemptId ? queryClient.invalidateQueries({ queryKey: selfPacedKeys.result(studentId, attemptId) }) : null,
  ]);
}

export type StartState =
  | { phase: "idle" }
  | { phase: "opening" }
  /** `reason` is the server's own explanation, when it gave one. */
  | { phase: "failed"; reason: string | null }
  /** The server refused: an attempt is still in progress. It is offered to continue, never replaced. */
  | { phase: "active-exists"; attemptId: string | null };

/**
 * Starting an attempt (first or "try again") is a write the student asks for.
 * While one request is out, further clicks do nothing. A retry after a failure
 * reuses the same operation id, so a request whose answer was lost does not
 * become a second attempt. The player opens at the attempt id the server
 * returned.
 */
export function useStartPracticeAttempt(practiceId: string) {
  const { studentId, gateway } = useSelfPacedScope();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [state, setState] = useState<StartState>({ phase: "idle" });
  const busy = useRef(false);
  const operationId = useRef<string | null>(null);

  const start = useCallback(async () => {
    if (!gateway || busy.current) return;
    busy.current = true;
    operationId.current ??= newOperationId();
    setState({ phase: "opening" });
    try {
      const { attemptId } = await gateway.startAttempt(practiceId, operationId.current);
      operationId.current = null;
      await invalidateAttemptChange(queryClient, studentId, practiceId);
      navigate(practicePaths.attempt(attemptId));
    } catch (error) {
      if (error instanceof PracticeFlowError && error.kind === "active-attempt-exists") {
        operationId.current = null;
        setState({ phase: "active-exists", attemptId: error.activeAttemptId });
        void invalidateAttemptChange(queryClient, studentId, practiceId);
      } else {
        // The operation id is kept: the next click retries the same start.
        setState({ phase: "failed", reason: error instanceof ApiFailure ? (error.serverMessage ?? null) : null });
        // A refusal may mean the activity changed (unpublished, say): show what the server says now.
        void invalidateAttemptChange(queryClient, studentId, practiceId);
      }
    } finally {
      busy.current = false;
    }
  }, [gateway, practiceId, queryClient, studentId, navigate]);

  return { start, state };
}
