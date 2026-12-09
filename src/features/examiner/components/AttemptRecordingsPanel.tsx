import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Camera, ChevronLeft, ChevronRight, Play, Flag } from "lucide-react";
import { downloadProctoringSegmentContent, getAttemptRecordings, getProctoringPlayback, getProctoringRecording } from "@/api/proctoring";
import { getAttemptIntegrity } from "@/api/examOperations";
import { describeError } from "@/app/providers";
import { Button } from "@/shared/ui/primitives/button";
import { toast } from "@/shared/ui/primitives/toast";
import { ReportIncidentButton } from "@/features/shared/integrity/ReportIncidentButton";
import { evidenceTime, readEvidence, readableEvidenceReason } from "@/features/shared/integrity/evidenceReference";

async function loadRecordings(attemptId: string) {
  const first = await getAttemptRecordings(attemptId);
  const items = [...first.items];
  for (let page = 2; page <= first.totalPages; page++) items.push(...(await getAttemptRecordings(attemptId, page)).items);
  for (const recording of items) {
    const segments = recording.segments;
    if (!segments?.hasNextPage) continue;
    const all = [...segments.items];
    for (let page = segments.pageNumber + 1; page <= segments.totalPages; page++) {
      all.push(...((await getProctoringRecording(recording.recordingId, page)).segments?.items ?? []));
    }
    recording.segments = { ...segments, items: all };
  }
  return items.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
}

export function AttemptRecordingsPanel({ attemptId, embedded = false }: { attemptId: string; embedded?: boolean }) {
  const Heading = embedded ? "h3" : "h2";
  const recordings = useQuery({ queryKey: ["attempt-recordings", attemptId], queryFn: () => loadRecordings(attemptId) });
  const reports = useQuery({
    queryKey: ["attempt-recording-marks", attemptId],
    queryFn: async () => {
      const first = await getAttemptIntegrity(attemptId);
      const items = [...first.events.items];
      for (let page = 2; page <= first.events.totalPages; page++) items.push(...(await getAttemptIntegrity(attemptId, page)).events.items);
      return { ...first, events: { ...first.events, items } };
    },
    retry: false, meta: { silent: true },
  });
  const [playing, setPlaying] = useState<{ key: string; url: string; seek: number; load: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const requestId = useRef(0);
  const ownedUrl = useRef<string | null>(null);
  const playlist = (recordings.data ?? []).flatMap(recording => [...(recording.segments?.items ?? [])]
    .sort((a, b) => a.sequenceNumber - b.sequenceNumber)
    .map(segment => ({ recording, segment, key: `${recording.recordingId}-${segment.sequenceNumber}`, ready: segment.status === "Ready" || segment.canDeleteLocalFile })));
  const index = playlist.findIndex(item => item.key === playing?.key);
  const current = playlist[index];
  useEffect(() => () => { requestId.current++; if (ownedUrl.current) URL.revokeObjectURL(ownedUrl.current); }, [attemptId]);
  useEffect(() => { setPlaying(null); setLoading(false); setError(null); }, [attemptId]);

  const play = async (item: typeof playlist[number], seek = 0) => {
    if (!item?.ready) return;
    video.current?.pause();
    const request = ++requestId.current;
    setLoading(true); setError(null);
    let blobUrl: string | null = null;
    try {
      const playback = await getProctoringPlayback(item.recording.recordingId, item.segment.sequenceNumber);
      let url = playback.url ?? "";
      if (playback.requiresAuthentication || !url) {
        const content = await downloadProctoringSegmentContent(item.recording.recordingId, item.segment.sequenceNumber);
        url = blobUrl = URL.createObjectURL(content.blob);
      }
      if (request !== requestId.current) { if (blobUrl) URL.revokeObjectURL(blobUrl); return; }
      if (!url) throw new Error("No playback URL was returned.");
      if (ownedUrl.current) URL.revokeObjectURL(ownedUrl.current);
      ownedUrl.current = blobUrl;
      setPlaying({ key: item.key, url, seek, load: request });
    } catch (cause) {
      if (request !== requestId.current) return;
      setError(describeError(cause));
      toast({ title: "Recording could not be played", description: describeError(cause), variant: "error" });
    } finally { if (request === requestId.current) setLoading(false); }
  };
  const next = playlist.slice(index + 1).find(item => item.ready);
  const previous = playlist.slice(0, index).reverse().find(item => item.ready);
  const marks = (reports.data?.events.items ?? []).flatMap(event => {
    const ref = readEvidence(event.reason);
    return ref?.type === "video" && event.eventType === "Reported" ? [{ event, ref }] : [];
  });
  return <section aria-label="Proctoring recordings" className={embedded ? "space-y-3" : "space-y-4 rounded-xl border border-border p-5"}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2"><Camera className="size-4 text-primary" aria-hidden /><Heading className="text-sm font-bold text-primary">Proctoring recordings</Heading></div>
      <Button size="exam-compact" variant="outline" disabled={recordings.isFetching} onClick={() => void recordings.refetch()}>{recordings.isFetching ? "Refreshing…" : "Refresh recordings"}</Button>
    </div>
    {recordings.isPending ? <p role="status">Loading recordings…</p> : null}
    {recordings.isError ? <p role="alert" className="text-sm text-destructive">The recordings could not be loaded. {describeError(recordings.error)}</p> : null}
    {recordings.isSuccess && !playlist.length ? <p className="text-sm text-muted-foreground">No recording has been uploaded for this attempt.</p> : null}
    {playlist.length ? <div className="overflow-hidden rounded-lg border border-border">
      <div className="flex flex-wrap items-center gap-2 bg-muted/30 p-3">
        <Button size="icon" variant="outline" aria-label="Previous segment" disabled={!previous || loading} onClick={() => void play(previous!)}><ChevronLeft className="size-4" aria-hidden /></Button>
        <label className="min-w-0 flex-1 text-xs font-medium"><span className="sr-only">Recording segment</span>
          <select aria-label="Recording segment" className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm" value={playing?.key ?? ""} disabled={loading} onChange={event => { const item = playlist.find(item => item.key === event.target.value); if (item) void play(item); }}>
            <option value="" disabled>Select a segment</option>
            {playlist.map(item => <option key={item.key} value={item.key} disabled={!item.ready}>Segment {item.segment.sequenceNumber} · {new Date(item.recording.startedAt).toLocaleString("en-GB", { hour12: false })}{!item.ready ? " · Not ready" : ""}</option>)}
          </select>
        </label>
        <Button size="icon" variant="outline" aria-label="Next segment" disabled={!next || loading || index < 0} onClick={() => void play(next!)}><ChevronRight className="size-4" aria-hidden /></Button>
      </div>
      {playing && current ? <>
        <video ref={video} key={playing.load} className="aspect-video max-h-80 w-full bg-foreground object-contain" controls playsInline autoPlay src={playing.url}
          onLoadedMetadata={event => { if (playing.seek > 0) event.currentTarget.currentTime = Number.isFinite(event.currentTarget.duration) ? Math.min(playing.seek, Math.max(0, event.currentTarget.duration - 0.1)) : playing.seek; }}
          onEnded={() => { if (next) void play(next); }}
          onError={() => setError("This segment could not be played. Try another segment or refresh recordings.")}>
          <track kind="captions" src="data:text/vtt,WEBVTT" srcLang="en" label="No captions available" default />Your browser cannot play this proctoring video.
        </video>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border p-3">
          <p className="text-xs text-muted-foreground">Segment {current.segment.sequenceNumber} · {index + 1}/{playlist.length} · Auto-next on</p>
          <ReportIncidentButton attemptId={attemptId} studentName="this video" getEvidence={() => { video.current?.pause(); return { type: "video", id: current.recording.recordingId, sequence: current.segment.sequenceNumber, offsetMs: Math.round((video.current?.currentTime ?? 0) * 1000) }; }} />
        </div>
      </> : <div className="flex min-h-36 items-center justify-center bg-muted/20 p-5"><Button size="exam-compact" disabled={!playlist.some(item => item.ready) || loading} onClick={() => void play(playlist.find(item => item.ready)!)} aria-label={`Play segment ${playlist.find(item => item.ready)?.segment.sequenceNumber ?? 1}`}><Play className="size-4" aria-hidden />Play recording</Button></div>}
      {loading ? <p role="status" className="px-3 py-2 text-xs text-muted-foreground">Loading segment…</p> : null}
      {error ? <p role="alert" className="px-3 py-2 text-sm text-destructive">{error}</p> : null}
    </div> : null}
    {(recordings.data ?? []).some(item => item.missingSequenceNumbers.length) ? <p className="text-xs text-warning-foreground">Some segments are missing. Playback continues with the next available segment.</p> : null}
    {marks.length ? <ul aria-label="Marked video evidence" className="max-h-40 space-y-2 overflow-y-auto">{marks.map(({ event, ref }) => {
      const target = playlist.find(item => item.recording.recordingId === ref.id && item.segment.sequenceNumber === ref.sequence);
      return <li key={event.eventId} className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-xs ${event.reportKind === "Observed" ? "border-destructive/30 bg-destructive/10" : "border-warning-foreground/30 bg-warning/40"}`}>
        <div className="min-w-0 flex-1"><p className="flex items-center gap-1.5 font-semibold"><Flag className="size-3.5" aria-hidden />{event.reportKind === "Observed" ? "Violation reported" : "Suspected incident"} · {evidenceTime(ref.offsetMs)}</p><p className="mt-1 break-words text-muted-foreground">{readableEvidenceReason(event.reason)}</p></div>
        <Button size="exam-compact" variant="outline" disabled={!target?.ready || loading} onClick={() => void play(target!, ref.offsetMs / 1000)}>View moment</Button>
      </li>;
    })}</ul> : null}
    {reports.isError ? <p className="text-xs text-muted-foreground">Saved marks could not be loaded. <Button size="exam-compact" variant="outline" onClick={() => void reports.refetch()}>Retry marks</Button></p> : null}
  </section>;
}
