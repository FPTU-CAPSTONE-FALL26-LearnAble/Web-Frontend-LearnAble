import type { RefObject } from "react";
import { Camera, CameraOff, Hand, Keyboard, TriangleAlert } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { practiceInput as t } from "./inputStrings";
import type { InputMode } from "./useGestureInput";

/**
 * Input mode and camera state in the player's top bar (desktop: `GestureIndicator`).
 * The student always knows whether the camera is on: icon and words, not colour
 * alone. The camera's video stays off screen; only the recognizer reads it.
 */
export function GestureIndicator({ mode, starting, onToggle, offered, notice, videoRef }: {
  mode: InputMode;
  starting: boolean;
  onToggle: () => void;
  /** False when the university disabled gesture input: no switch is shown. */
  offered: boolean;
  notice: string | null;
  videoRef: RefObject<HTMLVideoElement | null>;
}) {
  const on = mode === "gesture";
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p className="flex items-center gap-2 font-medium">
        {on ? <Hand aria-hidden className="size-5" /> : <Keyboard aria-hidden className="size-5" />}
        {t.gesture.modeLabel}: {on ? t.gesture.gesture : t.gesture.keyboard}
      </p>
      {offered ? (
        <>
          <p className="flex items-center gap-2 font-medium">
            {on ? <Camera aria-hidden className="size-5" /> : <CameraOff aria-hidden className="size-5" />}
            {starting ? t.gesture.starting : on ? t.gesture.cameraOn : t.gesture.cameraOff}
          </p>
          <Button
            variant="secondary"
            onClick={onToggle}
            disabled={starting}
            aria-pressed={on}
            aria-label={t.gesture.toggleLabel}
            aria-keyshortcuts="Alt+G"
          >
            {on ? t.gesture.keyboard : t.gesture.gesture}
          </Button>
        </>
      ) : null}
      {notice && !on ? (
        <p className="flex items-center gap-2 rounded-md border border-border bg-muted px-3 py-1 text-sm font-medium text-foreground">
          <TriangleAlert aria-hidden className="size-4 shrink-0" />
          <span>{notice}</span>
        </p>
      ) : null}
      {/* Never shown: the recognizer reads the frames, which stay on this computer. */}
      <video ref={videoRef} muted playsInline aria-hidden className="pointer-events-none fixed -left-[9999px] size-px opacity-0" />
    </div>
  );
}
