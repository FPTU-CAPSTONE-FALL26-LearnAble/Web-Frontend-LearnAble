import { useEffect, useRef } from "react";

export type ReaderShortcut = "play" | "previousPage" | "nextPage" | "stop";

/** Ctrl is the only modifier base, as on the other student pages; Ctrl+Space is also "talk" in the assistant. */
export const READER_SHORTCUTS = {
  play: "Ctrl+Space",
  pages: "Ctrl+Shift+← →",
  stop: "Esc",
} as const;

function match(event: KeyboardEvent): ReaderShortcut | null {
  if (event.key === "Escape" && !event.ctrlKey && !event.altKey && !event.metaKey) return "stop";
  if (!event.ctrlKey || event.altKey || event.metaKey) return null;
  if (event.shiftKey) {
    if (event.key === "ArrowLeft") return "previousPage";
    if (event.key === "ArrowRight") return "nextPage";
    return null;
  }
  return event.code === "Space" || event.key === " " ? "play" : null;
}

/**
 * `handlers[name]` returns `false` when it had nothing to do, so the key keeps
 * its normal meaning. Each handler is told whether the page was being read
 * aloud when Ctrl went down: pressing Ctrl silences LearnAble's voice before
 * the rest of the shortcut arrives, and "play or pause" must still mean pause.
 */
export function useReaderShortcuts(
  isActive: () => boolean,
  handlers: Record<ReaderShortcut, (wasActive: boolean) => boolean | void>,
) {
  const latest = useRef({ isActive, handlers });
  useEffect(() => {
    latest.current = { isActive, handlers };
  });
  useEffect(() => {
    let activeAtCtrl: boolean | null = null;
    const onKeyDownFirst = (event: KeyboardEvent) => {
      if (event.key === "Control" && !event.repeat) activeAtCtrl = latest.current.isActive();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === "Control") activeAtCtrl = null;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const shortcut = match(event);
      if (!shortcut) return;
      if (document.querySelector('[role="dialog"],[role="alertdialog"]')) return;
      const wasActive = activeAtCtrl ?? latest.current.isActive();
      if (latest.current.handlers[shortcut](wasActive) === false) return;
      // Esc keeps doing whatever else it does (closing a list, for example).
      if (shortcut !== "stop") event.preventDefault();
    };
    // Capture, on the window: before the page-wide handler that silences speech on Ctrl.
    window.addEventListener("keydown", onKeyDownFirst, true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDownFirst, true);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);
}
