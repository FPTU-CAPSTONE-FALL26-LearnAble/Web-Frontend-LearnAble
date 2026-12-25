import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { Camera, CircleAlert } from "lucide-react";
import { matchFace, type User } from "@/api/auth";
import { signInWithFace } from "@/features/auth/api/useLogin";
import { captureFaceFrames, listFaceCameras, type FaceCameraOption } from "@/lib/vision/faceCapture";
import { initialPacerState, stepInstructionPacer, type FramingStatus } from "@/lib/vision/framing";
import { announce } from "@/shared/a11y/announcer";
import { Alert, AlertDescription, AlertTitle } from "@/shared/ui/primitives/alert";
import { Button } from "@/shared/ui/primitives/button";
import { Label } from "@/shared/ui/primitives/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/primitives/select";
import { FaceConfirmCard } from "./FaceConfirmCard";
import { faceSignInCopy as t } from "./faceSignInCopy";
import { faceFailureFrom } from "./faceSignInFailure";
import {
  FACE_TICKET_USABLE_MS,
  canRetryFaceSignIn,
  faceSignInReducer,
  initialFaceSignInState,
  shouldFocusPasswordForm,
  type FaceFailureReason,
  type FaceSignInPhase,
  type FaceSignInState,
} from "./faceSignInMachine";
import { retryWhileBusy } from "./retryWhileBusy";
import { useServerBusyNotice } from "./useServerBusyNotice";

/** An answer that comes sooner is spoken alone: NVDA would read an urgent refusal first and "Checking" after it. */
const MATCHING_ANNOUNCE_DELAY_MS = 400;

const CAMERA_PHASES: readonly FaceSignInPhase[] = ["opening", "framing", "matching"];
const CAPTURE_FAILURES = {
  timeout: "framing-timeout",
  "camera-blocked": "camera-blocked",
  "camera-error": "camera-open",
  "not-loaded": "not-loaded",
} as const satisfies Record<string, FaceFailureReason>;

const failureText = (state: FaceSignInState): string =>
  state.failure === null ? "" : `${t.problems[state.failure]} ${canRetryFaceSignIn(state) ? t.retryAdvice : t.passwordAdvice}`;

export interface FaceSignInPanelProps {
  /** The password form is signing in. */
  disabled?: boolean;
  /** Moves focus to the password form on the same page. */
  onUsePassword: () => void;
  onSignedIn: (user: User) => void;
  onSigningInChange?: (signingIn: boolean) => void;
}

/**
 * Signs a student in by face: guides them into the camera picture by voice,
 * sends five pictures, and asks them to confirm the name before signing in.
 * The desktop exam app has the same steps (`exam-day/components/FaceSignInPanel`).
 */
export function FaceSignInPanel({ disabled = false, onUsePassword, onSignedIn, onSigningInChange }: FaceSignInPanelProps) {
  const [state, dispatch] = useReducer(faceSignInReducer, initialFaceSignInState);
  const [cameras, setCameras] = useState<FaceCameraOption[]>([]);
  const [cameraId, setCameraId] = useState("");
  const [framing, setFraming] = useState<FramingStatus | null>(null);
  const { serverBusy, showBusy, clearBusy } = useServerBusyNotice();

  const panel = useRef<HTMLDivElement>(null);
  const startButton = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const retryButton = useRef<HTMLButtonElement>(null);
  const question = useRef<HTMLHeadingElement>(null);
  const preview = useRef<HTMLVideoElement>(null);
  const running = useRef<AbortController | null>(null);
  const runId = useRef(0);
  useLayoutEffect(() => {
    runId.current = state.runId;
  }, [state.runId]);

  useEffect(() => () => running.current?.abort(), []);

  const { phase } = state;
  const cameraOn = CAMERA_PHASES.includes(phase);
  useEffect(() => onSigningInChange?.(phase === "signing-in"), [phase, onSigningInChange]);

  // The button just pressed is gone; without this a screen reader is sent back to the top of the page.
  useEffect(() => {
    if (cameraOn) cancelButton.current?.focus();
  }, [cameraOn]);

  useEffect(() => {
    // The camera view was taller: without this the page stays scrolled past the start of the question or error.
    const showWhole = () => panel.current?.scrollIntoView?.({ block: "nearest" });
    if (state.phase === "confirming") {
      question.current?.focus({ preventScroll: true });
      showWhole();
    }
    if (state.phase !== "failed") return;
    announce(failureText(state), { assertive: true });
    if (shouldFocusPasswordForm(state)) onUsePassword();
    else {
      retryButton.current?.focus({ preventScroll: true });
      showWhole();
    }
  }, [state, onUsePassword]);

  useEffect(() => {
    if (phase !== "confirming") return;
    const timer = setTimeout(() => dispatch({ type: "TICKET_EXPIRED", runId: state.runId }), FACE_TICKET_USABLE_MS);
    return () => clearTimeout(timer);
  }, [phase, state.runId]);

  const cancel = useCallback(() => {
    running.current?.abort();
    clearBusy();
    dispatch({ type: "CANCEL" });
    setTimeout(() => startButton.current?.focus(), 0);
  }, [clearBusy]);

  const cancellable = cameraOn || phase === "confirming";
  useEffect(() => {
    if (!cancellable) return;
    const onKeyDown = (event: KeyboardEvent) => {
      // An open camera list closes on Escape by itself.
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      cancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cancellable, cancel]);

  const start = async (chosenCamera = cameraId) => {
    running.current?.abort();
    const controller = new AbortController();
    const { signal } = controller;
    running.current = controller;
    const run = runId.current + 1;
    const fail = (reason: FaceFailureReason) => dispatch({ type: "FAILED", runId: run, reason });
    let pacer = initialPacerState();
    setFraming(null);
    clearBusy();
    dispatch({ type: "START" });
    announce(t.opening);

    const result = await captureFaceFrames({
      deviceId: chosenCamera || undefined,
      signal,
      previewVideo: () => preview.current,
      onStatus: (status) => {
        if (status !== "framing") return;
        dispatch({ type: "CAMERA_OPENED", runId: run });
        const stream = preview.current?.srcObject as MediaStream | null | undefined;
        const inUse = stream?.getVideoTracks()[0]?.getSettings().deviceId;
        if (inUse) setCameraId(inUse);
        void listFaceCameras().then(
          (list) => {
            if (!signal.aborted) setCameras(list);
          },
          () => {}, // Only the choice of camera is missing; the one in use works.
        );
      },
      onFraming: (status, nowMs) => {
        setFraming(status);
        const step = stepInstructionPacer(pacer, status, nowMs);
        pacer = step.state;
        if (step.speak) announce(t.framing[step.speak]);
      },
    });
    if (signal.aborted || result.kind === "cancelled") return;
    if (result.kind !== "captured") {
      // The chosen camera may be unplugged: let the browser pick on the next try.
      if (result.kind === "camera-error") setCameraId("");
      fail(CAPTURE_FAILURES[result.kind]);
      return;
    }

    dispatch({ type: "FRAMES_CAPTURED", runId: run });
    const sayChecking = setTimeout(() => {
      if (!signal.aborted) announce(t.matching);
    }, MATCHING_ANNOUNCE_DELAY_MS);
    try {
      const match = await retryWhileBusy(() => matchFace(result.frames, signal), {
        signal,
        onBusy: () => {
          clearTimeout(sayChecking);
          showBusy();
        },
      });
      if (!signal.aborted) dispatch({ type: "MATCHED", runId: run, match });
    } catch (error) {
      if (!signal.aborted) fail(faceFailureFrom(error));
    } finally {
      clearTimeout(sayChecking);
      if (!signal.aborted) clearBusy();
      result.release();
    }
  };

  const confirm = async () => {
    if (!state.match || disabled) return;
    const { ticket } = state.match;
    dispatch({ type: "CONFIRM_YES" });
    announce(t.signingIn);
    try {
      // A refusal for being busy leaves the ticket unused, so the same one is sent again.
      const user = await retryWhileBusy(() => signInWithFace(ticket), { signal: running.current?.signal, onBusy: showBusy });
      dispatch({ type: "SIGN_IN_SUCCEEDED", runId: state.runId });
      onSignedIn(user);
    } catch (error) {
      dispatch({ type: "FAILED", runId: state.runId, reason: faceFailureFrom(error) });
    } finally {
      clearBusy();
    }
  };

  const refuse = () => {
    dispatch({ type: "CONFIRM_NO" });
    onUsePassword();
  };

  const cameraText =
    phase === "matching" ? (serverBusy ? t.busy : t.matching) : phase === "framing" && framing ? t.framing[framing] : t.opening;

  return (
    <div ref={panel} className="flex scroll-mt-6 flex-col gap-4" data-testid="face-sign-in-panel">
      {phase === "idle" ? (
        <>
          <Button
            ref={startButton}
            type="button"
            size="xl"
            disabled={disabled}
            aria-describedby="face-sign-in-notice"
            onClick={() => void start()}
          >
            <Camera aria-hidden />
            <span className="text-lg font-bold">{t.button}</span>
          </Button>
          <p id="face-sign-in-notice" className="text-base leading-relaxed">
            {t.notice}
          </p>
        </>
      ) : null}

      {cameraOn ? (
        <div className="flex flex-col gap-4 rounded-lg border-2 border-border bg-card p-5">
          {/* Mirrored, as people expect of themselves; the pictures sent are not. */}
          <video
            ref={preview}
            muted
            playsInline
            aria-hidden="true"
            tabIndex={-1}
            className="mx-auto aspect-[4/3] w-full max-w-sm -scale-x-100 rounded-md border-2 border-border bg-black object-contain"
          />
          {/* Next to Cancel, which has focus, so the instruction stays in view when the page scrolls or is magnified. */}
          <p className="text-xl font-bold leading-relaxed">{cameraText}</p>
          <div className="flex flex-wrap items-end gap-4">
            <Button ref={cancelButton} type="button" size="xl" variant="outline" onClick={cancel}>
              <span className="text-lg font-bold">{t.cancel}</span>
            </Button>
            {/* Kept through every camera step: it may hold focus when one starts. */}
            {cameras.length > 1 ? (
              <div className="flex flex-col gap-2">
                <Label htmlFor="face-camera">
                  <span className="text-lg font-bold">{t.cameraLabel}</span>
                </Label>
                <Select
                  value={cameraId || cameras[0].deviceId}
                  onValueChange={(chosen) => {
                    setCameraId(chosen);
                    void start(chosen);
                  }}
                >
                  <SelectTrigger id="face-camera" size="exam">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {cameras.map((camera, index) => (
                        <SelectItem key={camera.deviceId} value={camera.deviceId}>
                          {camera.label || t.cameraUnnamed(index + 1)}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {(phase === "confirming" || phase === "signing-in") && state.match ? (
        <FaceConfirmCard
          match={state.match}
          headingRef={question}
          status={phase === "signing-in" ? (serverBusy ? t.busy : t.signingIn) : null}
          onYes={() => void confirm()}
          onNo={refuse}
        />
      ) : null}

      {phase === "failed" ? (
        <>
          {/* No alert role: the failure is announced once above, then focus moves. */}
          <Alert variant="destructive" role={undefined}>
            <CircleAlert aria-hidden />
            <AlertTitle>{t.errorTitle}</AlertTitle>
            <AlertDescription>{failureText(state)}</AlertDescription>
          </Alert>
          {canRetryFaceSignIn(state) ? (
            <Button ref={retryButton} type="button" size="xl" disabled={disabled} onClick={() => void start()}>
              <span className="text-lg font-bold">{t.retry}</span>
            </Button>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
