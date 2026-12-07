import { useMemo } from "react";
import { Textarea } from "@/shared/ui/primitives/textarea";
import { sentenceAtTime, splitNarration } from "./narrationTiming";

type Props = {
  value: string;
  audioText?: string;
  version?: number;
  currentTime: number;
  duration: number;
  pageLabel: string;
  onChange: (value: string) => void;
  onPause: () => void;
};

export function NarrationFollowAlong({ value, audioText, currentTime, duration, pageLabel, onChange, onPause, version }: Props) {
  const matchesAudio = Boolean(audioText && value.replace(/\s/gu, "") === audioText.replace(/\s/gu, ""));
  const sentences = useMemo(() => splitNarration(value), [value]);
  const activeIndex = matchesAudio ? sentenceAtTime(sentences, currentTime, duration) : -1;
  const activeSentence = activeIndex >= 0 ? sentences[activeIndex] : undefined;

  return <div className="flex flex-col gap-2">
    <label htmlFor="tts-text" className="text-sm font-bold text-foreground">Narration text · {pageLabel}{version != null ? ` / Version ${version}` : ""}</label>
      <Textarea
        id="tts-text"
        size="exam"
        aria-label={version != null ? `Narration text for ${pageLabel}, version ${version}` : `Editable narration text for ${pageLabel}`}
        readOnly={version != null}
        className="relative h-80 min-h-80 resize-y overflow-auto [field-sizing:fixed] [scrollbar-gutter:stable]"
        value={value}
        maxLength={100000}
        onChange={(event) => { if (version == null) onChange(event.target.value); }}
        onPointerDown={onPause}
        onFocus={onPause}
      />
    {activeSentence ? <div aria-label="Playback reading guide" className="max-h-40 overflow-y-auto rounded-md border border-border p-3 text-sm leading-relaxed">
      <p className="mb-2 font-semibold">Playback reading guide</p>
      <p className="whitespace-pre-wrap break-words">{value.slice(0, activeSentence.start)}<mark className="rounded-sm bg-primary/25 text-foreground">{value.slice(activeSentence.start, activeSentence.end)}</mark>{value.slice(activeSentence.end)}</p>
    </div> : null}
    {audioText && !matchesAudio && <p role="status" className="text-xs text-muted-foreground">This audio was created from earlier text. The highlight will match again after you regenerate it.</p>}
    {matchesAudio && <p className="text-xs text-muted-foreground">The reading guide estimates the playback position.{version == null ? " Edit the narration in the text box above." : ""}</p>}
  </div>;
}
