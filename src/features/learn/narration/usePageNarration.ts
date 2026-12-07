import { useEffect, useState, useSyncExternalStore } from "react";
import { canSpeak, Narrator, type NarrationPage } from "@/features/learn/narration/narrator";

export type NarrationSource = "recorded" | "device" | "none";

type Options = NarrationPage & {
  speed: number;
  /** A page was heard to its end. Return true when the next page is about to open. */
  onEnded: () => boolean;
};

/** One narrator for the reader, following the page that is open. */
export function usePageNarration({ key, slideId, recorded, sentences, language, speed, onEnded }: Options) {
  const [narrator] = useState(() => new Narrator());
  const state = useSyncExternalStore(narrator.subscribe, narrator.getState);

  useEffect(() => {
    narrator.onEnded = onEnded;
  }, [narrator, onEnded]);
  useEffect(() => narrator.setSpeed(speed), [narrator, speed]);
  useEffect(() => {
    narrator.update({ key, slideId, recorded, sentences, language });
  }, [narrator, key, slideId, recorded, sentences, language]);
  useEffect(() => () => narrator.dispose(), [narrator]);

  // Ctrl on its own silences every voice in LearnAble; the page's own voice then counts as paused.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Control" && narrator.speaking) narrator.pause();
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [narrator]);

  /** `null` while the page's text is still being read and nothing says yet what will read it. */
  const source: NarrationSource | null =
    recorded && slideId && !state.recordingFailed
      ? "recorded"
      : sentences === null
        ? null
        : sentences.length > 0 && canSpeak()
          ? "device"
          : "none";

  return { narrator, state, source, active: state.status === "playing" || state.status === "loading" };
}
