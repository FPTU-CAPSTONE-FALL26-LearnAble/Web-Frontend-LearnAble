/* eslint-disable jsx-a11y/media-has-caption -- Audio-only narration of the full scenario transcript displayed directly beside this player. */
import { useId, useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import type { ScenarioAudioInfo } from "@/api/exams";

export function ScenarioAudioPlayer({ audio, refreshing, onRefresh }: { audio?: ScenarioAudioInfo; refreshing: boolean; onRefresh: () => void }) {
  const id = useId();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (audio?.status !== "Ready") return null;
  const playback = audio.audio;
  const rawUrl = playback && typeof playback === "object" && "url" in playback ? playback.url : null;
  const url = typeof rawUrl === "string" && /^https?:\/\//i.test(rawUrl) ? rawUrl : null;
  const failed = url != null && failedUrl === url;
  return <section aria-label="Scenario audio player" className="min-w-0 basis-full flex-1 sm:basis-64">
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="sr-only">Listen to scenario</label>
      {url ? <audio key={url} id={id} aria-label="Shared scenario audio" controls preload="none" src={url} className="h-11 min-w-0 flex-1" onError={() => setFailedUrl(url)}>Your browser does not support audio playback.</audio> : null}
      <Button type="button" size="exam-compact" variant="ghost" aria-label={refreshing ? "Refreshing…" : "Refresh audio link"} disabled={refreshing} onClick={() => { setFailedUrl(null); onRefresh(); }}><RotateCcw aria-hidden /></Button>
    </div>
    {!url || failed ? <p role="alert" className="text-sm text-destructive">{failed ? "This audio could not be played. Its link may have expired. Refresh the audio link and try again." : "Audio is ready, but no playable link is available. Refresh the audio link to try again."}</p> : null}
  </section>;
}
