import { useId, useMemo } from "react";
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
  const id = useId();
  const matchesAudio = Boolean(audioText && value.replace(/\s/gu, "") === audioText.replace(/\s/gu, ""));
  const sentences = useMemo(() => splitNarration(value), [value]);
  const activeIndex = matchesAudio ? sentenceAtTime(sentences, currentTime, duration) : -1;
  const activeSentence = activeIndex >= 0 ? sentences[activeIndex] : undefined;

  return <div className="flex flex-col gap-2">
    <label htmlFor={id} className="text-sm font-bold text-foreground">Narration text · {pageLabel}{version != null ? ` / Version ${version}` : ""}</label>
    {version != null ? <div
      id={id}
      role="textbox"
      aria-readonly="true"
      aria-multiline="true"
      aria-label={`Narration text for ${pageLabel}, version ${version}`}
      tabIndex={0}
      className="h-80 min-h-80 resize-y overflow-auto whitespace-pre-wrap break-words rounded-md border border-input bg-background p-3 text-base leading-relaxed focus-visible:outline-2 focus-visible:outline-ring [scrollbar-gutter:stable]"
    >{activeSentence ? <>{value.slice(0, activeSentence.start)}<mark className="rounded-sm bg-primary/25 text-foreground">{value.slice(activeSentence.start, activeSentence.end)}</mark>{value.slice(activeSentence.end)}</> : value}</div> : <Textarea
      id={id}
      size="exam"
      aria-label={`Editable narration text for ${pageLabel}`}
      className="relative h-80 min-h-80 resize-y overflow-auto [field-sizing:fixed] [scrollbar-gutter:stable]"
      value={value}
      maxLength={100000}
      onChange={(event) => onChange(event.target.value)}
      onPointerDown={onPause}
      onFocus={onPause}
    />}
    {audioText && !matchesAudio && <p role="status" className="text-xs text-muted-foreground">This audio was created from earlier text. The highlight will match again after you regenerate it.</p>}
    {matchesAudio && version != null ? <p className="text-xs text-muted-foreground">Highlighting estimates the playback position.</p> : null}
  </div>;
}
