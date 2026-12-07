import { questionTtsInput } from "@/features/lecturer/questions/model/questionTtsPreferences";
import { useState } from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import { AudioLines, RotateCcw, CircleCheck, CircleAlert } from "lucide-react";
import { generateLocalQuestionAudio, getQuestionAudioGeneration } from "@/api/lecturer";
import { ApiFailure } from "@/api/client";
import { formatQuestionId } from "@/shared/strings/questionId";
import { questionListPrompt } from "../model/codingSpokenContent";
import { audioGenerationKey } from "./AudioGenerationStatus";
import { Button } from "@/shared/ui/primitives/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/shared/ui/primitives/alert-dialog";

type Candidate = { questionId: string; status: string; content?: string; questionType?: string };
type Progress = { checked: number; total: number; requested: number; skipped: number; errors: { question: Candidate; message: string; detail?: string }[] };

function audioRequestError(error: unknown) {
  if (error instanceof ApiFailure) {
    const kind = error.detail.kind;
    if (kind === "network") return "Unable to connect. Check your internet connection and try again.";
    if (kind === "unauthorized") return "Your session has expired. Sign in again before retrying.";
    if (kind === "not_found") return "This question is unavailable or you do not have access to it.";
    if (kind === "server") {
      if (error.detail.status === 403) return "Your account is not allowed to create audio for this question.";
      if (error.detail.status === 429) return "Too many requests. Wait a moment before retrying.";
      if (error.detail.status === 409) return "This question or its audio job has changed. Refresh and try again.";
      if (error.detail.status >= 500) return "The audio service could not accept this request. Try again later.";
    }
  }
  return "This audio request could not be completed. Please try again.";
}

export async function queueMissingAudio(questions: Candidate[], onProgress: (progress: Progress) => void) {
  const progress: Progress = { checked: 0, total: questions.length, requested: 0, skipped: 0, errors: [] };
  onProgress({ ...progress });
  for (const question of questions) {
    let stopped = false;
    try {
      if (question.status === "Archived") progress.skipped++;
      else {
        const audio = await getQuestionAudioGeneration(question.questionId);
        if (audio.totalSegments > 0 && audio.ready >= audio.totalSegments) progress.skipped++;
        else {
          await generateLocalQuestionAudio(question.questionId, { includeOptions: true, force: false, ...questionTtsInput() });
          progress.requested++;
        }
      }
    } catch (error) {
      progress.errors.push({ question, message: audioRequestError(error), detail: error instanceof ApiFailure
        ? [error.detail.kind === "server" ? `HTTP ${error.detail.status}` : error.detail.kind, error.serverMessage].filter(Boolean).join(" · ") : undefined });
      stopped = error instanceof ApiFailure && (error.detail.kind === "unauthorized" || error.detail.kind === "network"
        || (error.detail.kind === "server" && [403, 429].includes(error.detail.status)));
    }
    progress.checked++;
    onProgress({ ...progress, errors: [...progress.errors] });
    if (stopped) break;
  }
  return progress;
}

export function QueueMissingAudioButton({ loadQuestions, disabled = false, statusTarget }: {
  loadQuestions: () => Promise<Candidate[]>;
  disabled?: boolean;
  statusTarget?: HTMLElement | null;
}) {
  const client = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState("");
  const [retryQuestions, setRetryQuestions] = useState<Candidate[]>([]);
  const run = async (retry?: Candidate[]) => {
    setBusy(true);
    setProgress(null);
    setError("");
    setRetryQuestions([]);
    try {
      const questions = retry ?? await loadQuestions();
      const result = await queueMissingAudio(questions, setProgress);
      setRetryQuestions([...result.errors.map((item) => item.question), ...questions.slice(result.checked)]);
    } catch (failure) {
      setError(audioRequestError(failure));
    } finally {
      setBusy(false);
      void client.invalidateQueries({ queryKey: audioGenerationKey });
    }
  };
  const needsAttention = Boolean(error || progress?.errors.length);
  const feedback = busy || progress || error ? <div className="space-y-4 rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          {needsAttention ? <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-warning-foreground" /> : <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />}
          <div className="space-y-1">
            <p role="status" className="font-semibold">{busy ? "Preparing your audio requests…" : needsAttention ? "Some audio requests need attention" : "Audio requests checked"}</p>
            <p className="text-sm text-muted-foreground">{busy ? "Keep this page open while requests are sent." : "Accepted requests will be processed on your paired TTS device. Follow the Audio column for completion."}</p>
          </div>
        </div>
        {!busy && retryQuestions.length > 0 ? <Button variant="outline" onClick={() => void run(retryQuestions)}><RotateCcw aria-hidden />Retry {retryQuestions.length} remaining</Button> : null}
      </div>
      {progress ? <dl className="flex flex-wrap gap-x-8 gap-y-3 border-t border-border pt-3 text-sm">
        {[["Checked", `${progress.checked}/${progress.total}`], ["Requests accepted", progress.requested], ["Already ready or archived", progress.skipped], ["Could not send", progress.errors.length]].map(([label, value]) => <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{value}</dd></div>)}
      </dl> : null}
      {!busy && progress && progress.checked < progress.total ? <p className="text-sm text-warning-foreground">We stopped sending requests to avoid further errors. Fix the issue below, then retry the remaining questions.</p> : null}
      {error ? <p role="alert" className="text-sm text-destructive">The question list could not be loaded. {error}</p> : null}
      {progress?.errors.length ? <details className="border-t border-border pt-3 text-sm"><summary className="cursor-pointer font-medium">View {progress.errors.length} questions that need attention</summary><ul className="mt-3 divide-y divide-border">{progress.errors.map(({ question, message, detail }) => <li key={question.questionId} className="space-y-1 py-3">
        <p className="line-clamp-2 font-medium">{question.content ? questionListPrompt(question.content, question.questionType).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 180) : formatQuestionId(question.questionId)}</p>
        <p className="text-muted-foreground">{message}</p>
        {detail ? <details className="pt-1 text-xs text-muted-foreground"><summary className="cursor-pointer">Support details</summary><p className="mt-1 break-words">{detail}</p><p>Reference: {question.questionId}</p></details> : null}
      </li>)}</ul></details> : null}
      {busy && progress && progress.total > 0 ? <progress aria-label="Audio requests sent" className="h-2 w-full accent-primary" max={progress.total} value={progress.checked} /> : null}
    </div> : null;
  return (
    <>
      <Button size="exam" className="w-40 sm:w-44" aria-label={busy ? "Requesting audio" : "Create missing audio"} variant="outline" disabled={disabled || busy} onClick={() => setConfirm(true)}>
        <AudioLines aria-hidden />
        {busy ? "Creating audio…" : "Create audio"}
      </Button>
      {statusTarget ? createPortal(feedback, statusTarget) : feedback}
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Create missing question audio?</AlertDialogTitle>
            <AlertDialogDescription>
              Check all pages matching the current exam type, search, course, topic, question type, difficulty and status filters. The audio filter is ignored. Completed and archived questions are skipped. Missing audio includes answer options.
              Existing Local TTS requests are reused without forcing a restart. Your paired device must be connected and authenticated to process the queue.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void run()}>Create missing audio</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
