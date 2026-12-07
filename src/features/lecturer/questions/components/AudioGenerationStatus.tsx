import { QuestionTtsSettings } from "@/features/lecturer/questions/components/QuestionTtsSettings";
import { questionTtsInput } from "@/features/lecturer/questions/model/questionTtsPreferences";
import { useState } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { AudioLines, RotateCcw } from "lucide-react";
import {
  generateLocalQuestionAudio,
  getQuestionAudioGeneration,
  getQuestionAudioGenerationSummary,
  queueQuestionAudioGeneration,
  retryAudioGeneration,
  type AudioGenerationSummary,
  type AudioSegment,
} from "@/api/lecturer";
import { ApiFailure } from "@/api/client";
import { describeError } from "@/app/providers";
import { formatQuestionId } from "@/shared/strings/questionId";
import { Badge } from "@/shared/ui/primitives/badge";
import { Button } from "@/shared/ui/primitives/button";
import { toast } from "@/shared/ui/primitives/toast";

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/shared/ui/primitives/alert-dialog";

const POLL_MS = 3000;
const MAX_FAILED_SHOWN = 5;
export const audioGenerationKey = ["question-audio-generation"] as const;

const statusNames: Record<NonNullable<AudioSegment["generationStatus"]>, string> = {
  Pending: "Waiting",
  Processing: "Creating",
  Ready: "Ready",
  Failed: "Failed",
};

const segmentName = (segment: AudioSegment) => {
  if (segment.optionId) return `Answer ${segment.displayOrder ?? ""}`.trim();
  if (segment.segment === "CodingInput") return "Input description";
  if (segment.segment === "CodingOutput") return "Output description";
  return "Question text";
};

const segmentKey = (segment: AudioSegment) => `${segment.questionId}-${segment.optionId ?? segment.segment ?? "Question"}`;

function reportQueued(result: { queued: number; requeued: number }) {
  const count = result.queued + result.requeued;
  toast({
    title: count > 0 ? "Audio generation queued" : "Nothing to queue",
    description: count > 0
      ? `${count} audio segments were added to the queue.`
      : "All audio in this scope is already queued or ready.",
  });
}

function reportQueueFailure() {
  toast({
    title: "Audio generation was not queued",
    description: "The audio service could not accept this request. Your questions are unchanged. Try again.",
    variant: "error",
  });
}

function WorkerDisabled() {
  return (
    <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm font-semibold text-destructive">
      The server audio worker is off. Local TTS jobs can still run when this Backend supports them and your device is connected.
    </p>
  );
}

/** How many questions (not audio segments) are in each audio state. */
export type QuestionProgress = { loading: boolean; total: number; ready: number; waiting: number; failed: number; none: number; checking: number; unavailable?: number };

type PanelFilters = { subjectId?: string; topicId?: string; examTypeId?: string };

/**
 * Audio progress for everything matching the filters. The Backend summarises one subject at a time,
 * so with no subject chosen the panel asks for each subject in `subjectIds` and adds them up.
 */
export function AudioGenerationPanel({ filters, subjectIds = [], questionProgress, compact = false, matchingQuestions }: { filters: PanelFilters; subjectIds?: string[]; questionProgress?: QuestionProgress; compact?: boolean; matchingQuestions?: number }) {
  const queryClient = useQueryClient();
  const scopes: PanelFilters[] = filters.subjectId ? [filters] : subjectIds.map((subjectId) => ({ ...filters, subjectId }));
  const results = useQueries({
    queries: scopes.map((scope) => ({
      queryKey: [...audioGenerationKey, "summary", scope],
      queryFn: () => getQuestionAudioGenerationSummary(scope),
      meta: { silent: true },
      retry: false,
      refetchOnWindowFocus: false,
      refetchInterval: (query: { state: { data?: AudioGenerationSummary } }) => {
        const data = query.state.data;
        return data && data.pending + data.processing > 0 ? POLL_MS : false;
      },
    })),
  });
  const loaded = results.flatMap((result) => (result.data ? [result.data] : []));
  const loading = scopes.length > 0 && results.some((result) => result.isPending);
  const failedToLoad = results.some((result) => result.isError);
  const sum = (pick: (item: AudioGenerationSummary) => number) => loaded.reduce((total, item) => total + pick(item), 0);
  const data = loaded.length
    ? {
      questions: sum((item) => item.questions),
      totalSegments: sum((item) => item.totalSegments),
      ready: sum((item) => item.ready),
      pending: sum((item) => item.pending),
      processing: sum((item) => item.processing),
      failed: sum((item) => item.failed),
      missing: sum((item) => item.missing),
      workerEnabled: loaded.every((item) => item.workerEnabled),
      failedSegments: loaded.flatMap((item) => item.failedSegments),
    }
    : null;
  const retry = useMutation({
    mutationFn: async () => {
      const done = await Promise.all(scopes.map((scope) => retryAudioGeneration({ ...scope, includeMissing: true })));
      return { queued: done.reduce((total, item) => total + item.queued, 0), requeued: done.reduce((total, item) => total + item.requeued, 0) };
    },
    onSuccess: async (result) => {
      reportQueued(result);
      await queryClient.invalidateQueries({ queryKey: audioGenerationKey });
    },
    onError: reportQueueFailure,
  });
  const byQuestion = questionProgress && !questionProgress.loading ? questionProgress : null;
  const unfinished = byQuestion ? byQuestion.failed + byQuestion.none : data ? data.failed + data.missing : 0;
  const active = data ? data.pending + data.processing : 0;
  const percent = byQuestion
    ? byQuestion.total ? Math.round((byQuestion.ready / byQuestion.total) * 100) : 0
    : data && data.totalSegments ? Math.round((data.ready / data.totalSegments) * 100) : 0;
  const counts = byQuestion
    ? [["Ready", byQuestion.ready], ["In progress", byQuestion.waiting], ["Failed", byQuestion.failed], ["No audio", byQuestion.none]] as const
    : data
      ? [["Ready", data.ready], ["Waiting", data.pending], ["Creating", data.processing], ["Failed", data.failed], ["Missing", data.missing]] as const
      : [];
  if (compact) {
    const compactCounts = byQuestion
      ? [["Audio ready", byQuestion.ready], ["In progress", byQuestion.waiting], ["Failed", byQuestion.failed], ["No audio", byQuestion.none]] as const
      : data ? [["Ready", data.ready], ["In progress", data.pending + data.processing], ["Failed", data.failed], ["Missing", data.missing]] as const
        : [["Audio ready", null], ["In progress", null], ["Failed", null], ["No audio", null]] as const;
    const dots = ["bg-success-border", "bg-warning-foreground", "bg-destructive", "bg-muted-foreground"];
    const hasFooter = questionProgress?.loading || (!data && !byQuestion && loading) || (byQuestion?.checking ?? 0) > 0 || (data && unfinished > 0) || failedToLoad;
    return <section aria-label="Audio generation status" className="overflow-hidden rounded-xl border-2 border-border bg-card">
      {matchingQuestions === undefined ? <h2 className="flex items-center gap-2 border-b border-border px-5 py-3 text-sm font-semibold text-primary"><AudioLines aria-hidden className="size-4" />Audio segments</h2> : null}
      <dl aria-live="polite" className={`grid grid-cols-2 ${matchingQuestions !== undefined ? "sm:grid-cols-5" : "sm:grid-cols-4"}`}>
        {matchingQuestions !== undefined ? <div className="col-span-2 bg-muted/30 px-5 py-4 sm:col-span-1"><dt className="text-xs font-semibold text-muted-foreground">Matching questions</dt><dd className="mt-1 text-2xl font-bold tabular-nums">{questionProgress?.loading ? "—" : matchingQuestions}</dd></div> : null}
        {compactCounts.map(([label, count], index) => <div key={label} className="border-t border-border px-5 py-4 sm:border-t-0 sm:border-l"><dt className="flex items-center gap-2 text-xs font-medium text-muted-foreground"><span aria-hidden className={`size-1.5 shrink-0 rounded-full ${dots[index]}`} />{label}</dt><dd className={`mt-1 text-2xl font-semibold tabular-nums ${label === "Failed" && count && count > 0 ? "text-destructive" : "text-foreground"}`}>{count ?? "—"}</dd></div>)}
      </dl>
      {hasFooter ? <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border px-5 py-3">
        {questionProgress?.loading || (!data && !byQuestion && loading) ? <span role="status" className="mr-auto text-sm text-muted-foreground">Checking audio…</span> : null}
        {byQuestion && byQuestion.checking > (byQuestion.unavailable ?? 0) ? <span className="mr-auto text-sm text-muted-foreground">Checking {byQuestion.checking - (byQuestion.unavailable ?? 0)}…</span> : null}
        {(byQuestion?.unavailable ?? 0) > 0 ? <span className="mr-auto text-sm text-muted-foreground">Unavailable: {byQuestion?.unavailable}</span> : null}
        {data && unfinished > 0 ? <Button type="button" variant="outline" size="xl" disabled={!data.workerEnabled || retry.isPending} onClick={() => retry.mutate()}><RotateCcw aria-hidden />{retry.isPending ? "Queueing…" : `Retry audio (${unfinished})`}</Button> : null}
        {failedToLoad ? <Button type="button" variant="outline" size="xl" onClick={() => { void Promise.all(results.filter((result) => result.isError).map((result) => result.refetch())); }}>Refresh audio</Button> : null}
      </div> : null}
    </section>;
  }
  return (
    <section aria-label="Audio generation status" className="space-y-3 rounded-xl border border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-bold text-primary">
            <AudioLines className="size-5" aria-hidden />
            Audio generation
          </h2>
          {data && !byQuestion ? (
            <p className="mt-1 text-sm text-muted-foreground">
              {`${data.ready} of ${data.totalSegments} audio segments ready across ${data.questions} questions`}
              {active > 0 ? ". Updating automatically." : "."}
            </p>
          ) : null}
        </div>
        {data ? (
          <Button type="button" variant="outline" disabled={!unfinished || !data.workerEnabled || retry.isPending} onClick={() => retry.mutate()}>
            <RotateCcw aria-hidden />
            {retry.isPending ? "Queueing audio…" : `Retry failed and create missing (${unfinished})`}
          </Button>
        ) : null}
      </div>
      {loading && !data ? <div role="status" aria-label="Checking the audio queue" className="h-16 animate-pulse rounded-lg bg-muted" /> : null}
      {!data && byQuestion && (byQuestion.unavailable ?? 0) > 0 ? <p className="text-sm text-destructive">Audio status is unavailable for {byQuestion.unavailable} {byQuestion.unavailable === 1 ? "question" : "questions"}. The server may be having trouble; try again later.</p> : null}
      {!data && byQuestion && byQuestion.checking === 0 ? (
        <dl aria-live="polite" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {counts.map(([label, value]) => (
            <div key={label} className="rounded-lg border border-border p-3">
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</dt>
              <dd className="mt-1 text-2xl font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {data ? (
        <>
          {!data.workerEnabled ? <WorkerDisabled /> : null}
          {data.totalSegments > 0 ? (
            <div>
              <div className="mb-1 flex items-center justify-between text-xs font-semibold text-muted-foreground">
                <span>{active > 0 ? "Audio is being created" : data.failed > 0 ? "Finished with failures" : data.missing > 0 ? "Some audio has not been queued yet" : data.ready === data.totalSegments ? "All audio is ready" : "Waiting for the audio worker"}</span>
                <span className="tabular-nums">{percent}%</span>
              </div>
              <div role="progressbar" aria-label="Audio segments ready" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-2.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${percent}%` }} />
              </div>
            </div>
          ) : null}
          {byQuestion ? <p className="text-xs text-muted-foreground">{data.ready} of {data.totalSegments} audio segments are ready. Coding questions also need Input and Output audio.</p> : null}
          <dl aria-live="polite" className={byQuestion ? "grid grid-cols-2 gap-2 sm:grid-cols-4" : "grid grid-cols-2 gap-2 sm:grid-cols-5"}>
            {counts.map(([label, value]) => (
              <div key={label} className="rounded-lg border border-border p-3">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</dt>
                <dd className="mt-1 text-2xl font-bold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          {data.failedSegments.length ? (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {data.failedSegments.slice(0, MAX_FAILED_SHOWN).map((segment) => (
                <li key={segmentKey(segment)} className="p-3 text-sm">
                  <span className="font-bold">{formatQuestionId(segment.questionId)} · {segmentName(segment)}</span>
                  <span className="ml-2 text-muted-foreground">{segment.lastError ?? "The server did not give a reason."}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {data.failedSegments.length > MAX_FAILED_SHOWN ? (
            <p className="text-sm text-muted-foreground">And {data.failedSegments.length - MAX_FAILED_SHOWN} more failed segments.</p>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

/** Audio progress of one saved question, including coding Input and Output. */
export function QuestionAudioStatus({ questionId, showActions = true }: { questionId: string; showActions?: boolean }) {
  const status = useQuery({
    queryKey: [...audioGenerationKey, "question", questionId],
    meta: { silent: true },
    queryFn: () => getQuestionAudioGeneration(questionId),
    retry: false,
    refetchOnWindowFocus: false,
    refetchInterval: (query) => {
      const data = query.state.data;
      const active = data?.segments.some((segment) => segment.generationStatus === "Pending" || segment.generationStatus === "Processing");
      return active ? POLL_MS : false;
    },
  });
  const data = status.data;
  if (status.isPending) return <p className="text-sm text-muted-foreground">Checking the audio for this question…</p>;
  if (!data) return <p className="text-sm text-destructive">The audio status could not be loaded. Refresh this page to check again.</p>;
  return (
    <div className="space-y-2" aria-live="polite">
      {!data.workerEnabled ? <WorkerDisabled /> : null}
      <p className="text-sm font-semibold">{data.ready} of {data.totalSegments} audio segments ready</p>
      {showActions ? <QuestionAudioActions questionId={questionId} /> : null}
      {data.segments.length ? (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {data.segments.map((segment) => (
            <li key={segmentKey(segment)} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
              <span className="min-w-0">
                <span className="font-semibold">{segmentName(segment)}</span>
                {segment.generationStatus === "Failed" && segment.lastError ? <span className="mt-1 block text-xs text-muted-foreground">{segment.lastError}</span> : null}
              </span>
              <Badge variant={segment.generationStatus === "Failed" ? "destructive" : "outline"}>{segment.generationStatus ? statusNames[segment.generationStatus] : "Not queued"}</Badge>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function QuestionAudioActions({ questionId }: { questionId: string }) {
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);
  const queryClient = useQueryClient();
  const status = useQuery({
    queryKey: [...audioGenerationKey, "question", questionId],
    queryFn: () => getQuestionAudioGeneration(questionId),
    staleTime: POLL_MS,
    retry: false,
    meta: { silent: true },
  });
  const retry = useMutation({
    mutationFn: () => queueQuestionAudioGeneration(questionId),
    onSuccess: async (result) => {
      reportQueued(result);
      await queryClient.invalidateQueries({ queryKey: audioGenerationKey });
    },
    onError: reportQueueFailure,
  });
  const local = useMutation({
    mutationFn: (force: boolean) => generateLocalQuestionAudio(questionId, { includeOptions: true, force, ...questionTtsInput() }),
    onSuccess: async (jobs) => {
      setConfirmRegenerate(false);
      toast({
        title: "Local TTS requested",
        description: `${jobs.filter((job) => job.status === "Pending" || job.status === "Processing").length} audio segments are waiting for or being handled by your paired device.`,
      });
      await queryClient.invalidateQueries({ queryKey: audioGenerationKey });
    },
    onError: (error) => toast({
      title: "Local TTS could not start",
      description: error instanceof ApiFailure && error.detail.kind === "not_found"
        ? "This Backend does not have the Local TTS question API yet. Use the updated EC2 Backend."
        : describeError(error),
      variant: "error",
    }),
  });
  const hasReadyAudio = (status.data?.ready ?? 0) > 0;
  const hasActiveJobs = status.data?.segments.some((segment) => segment.generationStatus === "Pending" || segment.generationStatus === "Processing") ?? false;
  const allReady = Boolean(status.data?.totalSegments && status.data.ready === status.data.totalSegments);
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-muted/30 p-3">
      <QuestionTtsSettings />
      <Button type="button" size="exam" disabled={local.isPending || hasActiveJobs || !status.data} onClick={() => { if (hasReadyAudio) setConfirmRegenerate(true); else local.mutate(false); }}>
        <AudioLines aria-hidden />
        {local.isPending ? "Queueing Local TTS…" : hasReadyAudio ? "Regenerate with Local TTS" : "Create with Local TTS"}
      </Button>
      <Button type="button" variant="outline" size="exam" disabled={!status.data?.workerEnabled || allReady || hasActiveJobs || local.isPending || retry.isPending} onClick={() => retry.mutate()}>
        <RotateCcw aria-hidden />
        {retry.isPending ? "Queueing audio…" : "Retry on server"}
      </Button>
      <AlertDialog open={confirmRegenerate} onOpenChange={setConfirmRegenerate}>
        <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Regenerate question audio?</AlertDialogTitle><AlertDialogDescription>This requests new audio for this question and its answer options, including segments that already have audio. Keep your paired TTS device running.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={local.isPending}>Keep existing audio</AlertDialogCancel><AlertDialogAction disabled={local.isPending} onClick={(event) => { event.preventDefault(); local.mutate(true); }}>{local.isPending ? "Queueing…" : "Regenerate audio"}</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
