import { useEffect, useRef, useState } from "react";
import { clearPracticeAnswerDraft, practiceDraftKey } from "@/lib/practiceAnswerDrafts";
import { hasUnconfirmedTerminalDraft } from "@/features/practice/attempt/useAttemptAnswers";
import { recoveryCopy } from "@/features/practice/attempt/recoveryCopy";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { newOperationId } from "@/api/assessmentAttempt";
import { PracticePlayer, type Candidate } from "@/features/practice/attempt/PracticePlayer";
import {
  PracticeFlowError,
  type AttemptSnapshot,
  type SelfPacedPracticeGateway,
} from "@/features/practice/selfPaced/contract";
import { invalidateAttemptChange, usePracticeAttemptSnapshot } from "@/features/practice/selfPaced/hooks";
import { ACTION, FlowError, SECONDARY, SelfPacedUnavailable } from "@/features/practice/selfPaced/parts";
import { practicePaths, selfPacedKeys, useSelfPacedScope } from "@/features/practice/selfPaced/scope";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { vi } from "@/shared/strings/vi";
import { cn } from "@/shared/ui/cn";

const t = vi.practice.selfPaced;

/**
 * `/practice/attempts/:attemptId` — the player for one self-paced attempt.
 *
 * Arriving here only reads the attempt. It never starts one, so a reload, the
 * back button or a shared link cannot create an attempt; that is the Start
 * and Try again buttons' job. An attempt that is no longer in progress goes to
 * its own result.
 */
export function SelfPacedAttemptRoute({ candidate = { id: "", name: "" } }: { candidate?: Candidate }) {
  const { attemptId = "" } = useParams<"attemptId">();
  const { gateway, studentId } = useSelfPacedScope();
  const attempt = usePracticeAttemptSnapshot(attemptId);
  useRouteAnnouncer(vi.exam.pageTitle(vi.practice.title), vi.practice.title);
  useEffect(() => {
    if (attempt.data && attempt.data.status !== "Active" && !hasUnconfirmedTerminalDraft(attempt.data.questions, attempt.data.answers, practiceDraftKey(studentId, attempt.data.attemptId))) clearPracticeAnswerDraft(studentId, attempt.data.attemptId);
  }, [attempt.data, studentId]);

  if (!gateway) {
    return (
      <main id="main" className="mx-auto max-w-3xl p-8">
        <SelfPacedUnavailable />
      </main>
    );
  }
  if (attempt.isPending) {
    return (
      <main id="main" className="p-8 text-xl">
        <p role="status">{t.loadingAttempt}</p>
      </main>
    );
  }
  if (attempt.isError) {
    return (
      <main id="main" className="mx-auto flex max-w-3xl flex-col items-start gap-6 p-8 text-lg">
        <h1 tabIndex={-1} className="text-4xl font-extrabold">
          {vi.practice.attemptFailed}
        </h1>
        <FlowError
          error={attempt.error}
          messages={{ "not-found": t.attemptNotFound, forbidden: t.attemptForbidden, failed: t.attemptFailed }}
          onRetry={() => void attempt.refetch()}
        />
        <Link to={practicePaths.catalog} className={cn(ACTION, SECONDARY)}>
          {t.backToCatalog}
        </Link>
      </main>
    );
  }
  if (attempt.data.status !== "Active") {
    if (hasUnconfirmedTerminalDraft(attempt.data.questions, attempt.data.answers, practiceDraftKey(studentId, attempt.data.attemptId))) return <main id="main" className="mx-auto flex max-w-3xl flex-col gap-6 p-8">
      <h1 tabIndex={-1}>{vi.practice.title}</h1><p role="alert">{recoveryCopy.deadlineUnconfirmed}</p><p>{recoveryCopy.evidenceKept}</p>
      <Link to={practicePaths.result(attemptId)} className={cn(ACTION, SECONDARY)}>{vi.practice.viewResult}</Link>
    </main>;
    return <Navigate to={practicePaths.result(attemptId)} replace />;
  }
  // Keyed by student and attempt: another attempt, or another student, gets a fresh player.
  return (
    <LiveSelfPacedAttempt
      key={`${studentId}:${attempt.data.attemptId}`}
      gateway={gateway}
      studentId={studentId}
      attempt={attempt.data}
      candidate={candidate}
    />
  );
}

function LiveSelfPacedAttempt({
  gateway,
  studentId,
  attempt,
  candidate,
}: {
  gateway: SelfPacedPracticeGateway;
  studentId: string;
  attempt: AttemptSnapshot;
  candidate: Candidate;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { attemptId, practiceId } = attempt;
  /** The server said this attempt is already submitted, e.g. from another tab. */
  const [closedElsewhere, setClosedElsewhere] = useState(false);
  /** One submit operation, reused when a failed submit is tried again. */
  const submitOperation = useRef<string | null>(null);

  const closedOn = (error: unknown) => {
    if (error instanceof PracticeFlowError && error.kind === "attempt-closed") setClosedElsewhere(true);
  };

  return (
    <PracticePlayer
      title={attempt.paperName.trim() || t.untitledPaper}
      candidate={candidate}
      attemptId={attemptId}
      storageScope={`${studentId}.${attemptId}`}
      studentId={studentId}
      questions={attempt.questions}
      stored={attempt.answers}
      deadline={attempt.deadlineAt ? { deadlineAt: attempt.deadlineAt, serverNow: attempt.serverNow } : null}
      save={async (operation) => {
        try {
          return await gateway.saveAnswer(attemptId, operation);
        } catch (error) {
          closedOn(error);
          throw error;
        }
      }}
      readStored={async () => {
        const fresh = await gateway.getAttempt(attemptId);
        if (fresh.attemptId !== attemptId) throw new Error("Mismatched attempt");
        if (fresh.status !== "Active") { setClosedElsewhere(true); throw new PracticeFlowError("attempt-closed"); }
        return fresh.answers;
      }}
      submit={async (finalAnswers) => {
        submitOperation.current ??= newOperationId();
        try {
          await gateway.submitAttempt(attemptId, submitOperation.current, finalAnswers);
        } catch (error) {
          closedOn(error);
          throw error;
        }
      }}
      onSubmitted={async () => {
        queryClient.removeQueries({ queryKey: selfPacedKeys.attempt(studentId, attemptId) });
        await invalidateAttemptChange(queryClient, studentId, practiceId, attemptId);
        navigate(practicePaths.result(attemptId), { replace: true });
      }}
      codeRunSessionId={attempt.codeRunSessionId}
      closedNotice={
        closedElsewhere ? (
          <p className="flex flex-wrap items-center gap-4">
            <span>{t.closedElsewhere}</span>
            <Link to={practicePaths.result(attemptId)} className={cn(ACTION, SECONDARY)}>
              {t.viewResult}
            </Link>
          </p>
        ) : undefined
      }
    />
  );
}
