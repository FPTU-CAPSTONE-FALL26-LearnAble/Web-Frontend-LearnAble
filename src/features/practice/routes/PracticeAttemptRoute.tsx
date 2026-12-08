import { useMemo } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { describeError } from "@/app/providers";
import {
  savePracticeAnswer,
  submitPracticeAttempt,
  type PracticeAttempt,
  type PracticeSession,
} from "@/api/studentPractice";
import { practiceKeys, usePracticeAttempt } from "@/features/practice/api/usePracticeSessions";
import { PracticePlayer, type Candidate } from "@/features/practice/attempt/PracticePlayer";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { vi } from "@/shared/strings/vi";

export type { Candidate };

const t = vi.practice;

/**
 * SCR-04 (attempt) — FR-07, scheduled practice sessions. This is the flow the
 * Backend has today: one attempt per student per session, started (or
 * resumed) on arrival at `/practice/:sessionId`. Self-paced attempts, which a
 * student starts explicitly and may repeat, are in `SelfPacedAttemptRoute`.
 */
export function PracticeAttemptRoute({ candidate = { id: "", name: "" } }: { candidate?: Candidate }) {
  const { sessionId = "" } = useParams<"sessionId">();
  const attempt = usePracticeAttempt(sessionId);
  useRouteAnnouncer(vi.exam.pageTitle(t.title), t.title);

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
        <h1 tabIndex={-1} className="text-4xl font-extrabold">{t.attemptFailed}</h1>
        <p role="alert">{describeError(attempt.error)}</p>
        <Link
          to="/practice"
          className="inline-flex min-h-14 items-center rounded-md border-4 border-foreground px-6 text-xl font-extrabold underline-offset-4 hover:underline"
        >
          {t.backToList}
        </Link>
      </main>
    );
  }
  if (attempt.data.submittedAt || attempt.data.status === "Submitted") {
    return <Navigate to={`/practice/${encodeURIComponent(sessionId)}/result`} replace />;
  }
  return <LiveAttempt sessionId={sessionId} attempt={attempt.data} candidate={candidate} />;
}

function LiveAttempt({
  sessionId,
  attempt,
  candidate,
}: {
  sessionId: string;
  attempt: PracticeAttempt;
  candidate: Candidate;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // The attempt carries no name; the session list the student came from does.
  const sessionName =
    queryClient
      .getQueryData<PracticeSession[]>(practiceKeys.sessions)
      ?.find((session) => session.sessionId === sessionId)
      ?.name?.trim() || t.untitled;

  const scenario = useMemo(() => {
    const raw = attempt.scenario;
    if (!raw?.content?.trim() && !raw?.instructions?.trim()) return null;
    const audioUrl = raw.audio?.url?.trim();
    return {
      content: raw.content,
      instructions: raw.instructions,
      audio: audioUrl ? (
        <audio
          controls
          preload="none"
          src={audioUrl}
          aria-label={vi.exam.player.scenarioAudioLabel}
          className="w-full"
        />
      ) : undefined,
    };
  }, [attempt.scenario]);

  return (
    <PracticePlayer
      key={attempt.attemptId}
      title={sessionName}
      scenario={scenario}
      candidate={candidate}
      attemptId={attempt.attemptId}
      storageScope={[candidate.id, attempt.attemptId].filter(Boolean).join(".")}
      questions={attempt.questions}
      stored={attempt.answers}
      deadline={{ deadlineAt: attempt.deadlineAt, serverNow: attempt.serverNow }}
      save={(operation) => savePracticeAnswer(sessionId, operation)}
      submit={async (finalAnswers) => {
        await submitPracticeAttempt(sessionId, finalAnswers);
      }}
      onSubmitted={async () => {
        await queryClient.invalidateQueries({ queryKey: practiceKeys.sessions });
        queryClient.removeQueries({ queryKey: practiceKeys.attempt(sessionId) });
        navigate(`/practice/${encodeURIComponent(sessionId)}/result`, { replace: true });
      }}
      codeRunSessionId={sessionId}
    />
  );
}
