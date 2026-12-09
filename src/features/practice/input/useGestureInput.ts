import { useCallback, useEffect, useRef, useState } from "react";
import { playCue } from "@/lib/a11y/feedback";
import { announce } from "@/shared/a11y/announcer";
import type { PlayerAction } from "./actions";
import type { GestureSettings } from "./gestureSettings";
import { practiceInput as t } from "./inputStrings";
import { startGestureRecognition, type GestureController } from "./recognizer";

/** Gesture input adds to the keyboard; it never replaces it. */
export type InputMode = "keyboard" | "gesture";

/**
 * Gesture input for a practice attempt (desktop: `useGestureInput`). Gestures are
 * an extra way in: the keyboard always works alongside. If the camera or the
 * model cannot start, the page says so and stays on the keyboard; it never blocks
 * the attempt. Unlike the desktop, which starts the camera after its device
 * check, the web starts it only when the student asks (button or Alt+G).
 */
export function useGestureInput(opts: {
  settings: GestureSettings;
  onAction: (action: PlayerAction) => void;
  /** BR-19: a closed fist held for five seconds. Undefined while the student may not submit. */
  onSubmitHold?: () => void;
}) {
  const [mode, setMode] = useState<InputMode>("keyboard");
  const [starting, setStarting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const controllerRef = useRef<GestureController | null>(null);
  const generationRef = useRef(0);
  const mountedRef = useRef(true);
  const holdingRef = useRef(false);
  const latest = useRef(opts);
  latest.current = opts;

  /** `spoken`: the student turned gestures off, so say the keyboard is back. Never on unmount. */
  const stop = useCallback((spoken = false) => {
    generationRef.current += 1;
    const wasOn = controllerRef.current !== null;
    controllerRef.current?.stop();
    controllerRef.current = null;
    holdingRef.current = false;
    if (mountedRef.current) {
      setMode("keyboard");
      setStarting(false);
      if (spoken) setNotice(null);
    }
    if (wasOn && spoken) announce(`${t.gesture.cameraOff}. ${t.gesture.modeLabel}: ${t.gesture.keyboard}`);
  }, []);

  const start = useCallback(async () => {
    if (!latest.current.settings.enabled || !videoRef.current || controllerRef.current) return;
    const generation = ++generationRef.current;
    setStarting(true);
    setNotice(null);
    announce(t.gesture.starting);
    const current = () => mountedRef.current && generation === generationRef.current;
    try {
      const controller = await startGestureRecognition({
        video: videoRef.current,
        settings: latest.current.settings,
        onAction: (action) => {
          if (!current()) return;
          playCue("press");
          latest.current.onAction(action);
        },
        onSubmitHold: (event) => {
          if (!current()) return;
          if (event === "start") {
            holdingRef.current = Boolean(latest.current.onSubmitHold);
            if (holdingRef.current) {
              playCue("move");
              announce(t.gesture.keepHolding);
            }
            return;
          }
          const counted = holdingRef.current;
          holdingRef.current = false;
          if (event === "cancel" && counted) playCue("cancel");
          // Only a hold that began while submitting was allowed counts.
          if (event === "complete" && counted) latest.current.onSubmitHold?.();
        },
        onHandLost: () => {
          if (!current()) return;
          stop(false);
          setNotice(t.gesture.handNotDetected);
          announce(t.gesture.handNotDetected, { assertive: true });
          playCue("error");
        },
      });
      if (!current()) {
        controller.stop();
        return;
      }
      controllerRef.current = controller;
      setMode("gesture");
      announce(t.gesture.cameraOn);
    } catch {
      if (!current()) return;
      setNotice(t.gesture.notAvailable);
      announce(t.gesture.notAvailable, { assertive: true });
      playCue("error");
      setMode("keyboard");
    } finally {
      if (current()) setStarting(false);
    }
  }, [stop]);

  const toggle = useCallback(() => {
    if (controllerRef.current) stop(true);
    else void start();
  }, [start, stop]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stop(false);
    };
  }, [stop]);

  return { mode, starting, notice, toggle, stop, videoRef, offered: opts.settings.enabled };
}
