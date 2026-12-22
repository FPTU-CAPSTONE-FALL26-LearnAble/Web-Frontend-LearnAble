import { useCallback, useEffect, useRef, useState } from "react";
import { MCQ_ID } from "./data";

type Clip = "question" | "a" | "b" | "c" | "d";
/** Plays only bundled desktop demo recordings. Stops on navigation/unmount; no microphone or network API. */
export function useDemoAudio(questionId: string | null, enabled: boolean, readOnOpen: boolean) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const generation = useRef(0);
  const readQuestion = useRef<string | null>(null);
  const [playing, setPlaying] = useState<Clip | null>(null);
  const [failed, setFailed] = useState(false);
  const stop = useCallback(() => {
    generation.current++;
    if (audio.current) { audio.current.pause(); audio.current.onended = null; audio.current.onerror = null; audio.current = null; }
    setPlaying(null);
  }, []);
  const play = useCallback((clip: Clip | "all") => {
    stop(); setFailed(false);
    const token = generation.current;
    const queue: Clip[] = clip === "all" ? ["question", "a", "b", "c", "d"] : [clip];
    const next = (index: number) => {
      if (token !== generation.current) return;
      const key = queue[index];
      if (!key) { audio.current = null; setPlaying(null); return; }
      const player = new Audio(`/assets/landing/exam-demo-en/stack-${key === "question" ? "question" : `option-${key}`}.wav`);
      audio.current = player; setPlaying(key);
      const error = () => { if (token === generation.current) { stop(); setFailed(true); } };
      player.onended = () => next(index + 1); player.onerror = error;
      void player.play().catch(error);
    };
    next(0);
  }, [stop]);
  useEffect(() => { stop(); return stop; }, [questionId, stop]);
  useEffect(() => {
    if (!enabled) { stop(); return; }
    if (questionId !== MCQ_ID) readQuestion.current = null;
    if (readOnOpen && questionId === MCQ_ID && readQuestion.current !== questionId) {
      readQuestion.current = questionId; play("all");
    }
  }, [enabled, questionId, readOnOpen, play, stop]);
  return { playing, failed, play, stop };
}
