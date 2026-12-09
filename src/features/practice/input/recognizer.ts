import type { PlayerAction } from "./actions";
import {
  createGestureGate,
  createHandPresenceTracker,
  createSubmitHold,
  type GestureSettings,
  type RecognizedGesture,
  type SubmitHoldEvent,
} from "./gestureSettings";

/**
 * Hand-gesture recognition in the browser with MediaPipe, ported from the
 * desktop exam app (`lib/gesture/recognizer.ts`). Frames never leave this
 * computer. The runtime and model load only when the student turns gestures on.
 *
 * The desktop serves both files itself because its exam window blocks other
 * hosts; the web loads them from MediaPipe's own hosting, pinned to the
 * package version. VITE_MEDIAPIPE_WASM_URL and VITE_GESTURE_MODEL_URL override them.
 */
const MEDIAPIPE_VERSION = "0.10.21";
export const MEDIAPIPE_WASM_URL: string =
  import.meta.env.VITE_MEDIAPIPE_WASM_URL ?? `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;
export const GESTURE_MODEL_URL: string =
  import.meta.env.VITE_GESTURE_MODEL_URL ??
  "https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task";

/** MediaPipe's category names for the exam service's gesture codes (Victory is two fingers, Pointing_Up one). */
export const GESTURE_CODES: Readonly<Record<string, RecognizedGesture>> = {
  Open_Palm: "OPEN_PALM",
  Closed_Fist: "CLOSED_FIST",
  Thumb_Up: "THUMB_UP",
  Thumb_Down: "THUMB_DOWN",
  Victory: "TWO_FINGERS",
  Pointing_Up: "ONE_FINGER",
};

export interface GestureController {
  stop(): void;
}

const SAMPLE_WIDTH = 32;
const SAMPLE_HEIGHT = 24;

/** Whether the frame is uniformly dark, as when the lens is covered. False when canvas sampling is unavailable. */
function createOcclusionSampler() {
  let ctx: CanvasRenderingContext2D | null | undefined;
  return (video: HTMLVideoElement): boolean => {
    if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return false;
    if (ctx === undefined) {
      const canvas = document.createElement("canvas");
      canvas.width = SAMPLE_WIDTH;
      canvas.height = SAMPLE_HEIGHT;
      ctx = canvas.getContext("2d", { willReadFrequently: true });
    }
    if (!ctx) return false;
    ctx.drawImage(video, 0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT);
    const { data } = ctx.getImageData(0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT);
    const count = SAMPLE_WIDTH * SAMPLE_HEIGHT;
    let sum = 0;
    let sumSq = 0;
    for (let i = 0; i < data.length; i += 4) {
      const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      sum += luma;
      sumSq += luma * luma;
    }
    const mean = sum / count;
    return mean < 18 && Math.sqrt(Math.max(0, sumSq / count - mean * mean)) < 10;
  };
}

export async function startGestureRecognition(opts: {
  video: HTMLVideoElement;
  settings: GestureSettings;
  onAction: (action: PlayerAction, gesture: string) => void;
  /** BR-19: the closed fist held to submit began, ended early, or lasted the full five seconds. */
  onSubmitHold?: (event: SubmitHoldEvent) => void;
  /** Once, when the camera is covered or ended, or no hand is seen for the timeout (MSG15). */
  onHandLost?: () => void;
}): Promise<GestureController> {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: false });
  let recognizer: import("@mediapipe/tasks-vision").GestureRecognizer;
  try {
    opts.video.srcObject = stream;
    await opts.video.play();
    const { FilesetResolver, GestureRecognizer } = await import("@mediapipe/tasks-vision");
    const fileset = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
    recognizer = await GestureRecognizer.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: GESTURE_MODEL_URL, delegate: "GPU" },
      runningMode: "VIDEO",
      numHands: 1,
    });
  } catch (error) {
    for (const track of stream.getTracks()) track.stop();
    opts.video.srcObject = null;
    throw error;
  }

  let stopped = false;
  let handLostNotified = false;
  const gate = createGestureGate(opts.settings);
  const submitHold = createSubmitHold({ minScore: opts.settings.minScore });
  const trackPresence = opts.onHandLost ? createHandPresenceTracker() : null;
  const sampleOccluded = createOcclusionSampler();
  let lastOcclusionCheck = -Infinity;
  let lastOccluded = false;

  const notifyHandLost = () => {
    if (stopped || handLostNotified) return;
    handLostNotified = true;
    opts.onHandLost?.();
  };
  const videoTracks = stream.getVideoTracks();
  for (const track of videoTracks) track.addEventListener("ended", notifyHandLost);

  const loop = (): void => {
    if (stopped) return;
    if (opts.video.readyState >= 2) {
      const now = performance.now();
      const result = recognizer.recognizeForVideo(opts.video, now);
      const top = result.gestures[0]?.[0];
      const handVisible = Boolean(result.landmarks?.length || top);
      const gesture = !top ? null : Object.hasOwn(GESTURE_CODES, top.categoryName) ? GESTURE_CODES[top.categoryName] : top.categoryName;
      if (trackPresence) {
        if (now - lastOcclusionCheck >= 250) {
          lastOcclusionCheck = now;
          lastOccluded = sampleOccluded(opts.video);
        }
        if (trackPresence({ handVisible, occluded: lastOccluded, now })) {
          notifyHandLost();
          return;
        }
      }
      const action = gate(gesture, top?.score ?? 0, now);
      if (action && gesture) opts.onAction(action, gesture);
      const held = submitHold(gesture, top?.score ?? 0, now);
      if (held) opts.onSubmitHold?.(held);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  return {
    stop() {
      stopped = true;
      for (const track of videoTracks) track.removeEventListener("ended", notifyHandLost);
      recognizer.close();
      for (const track of stream.getTracks()) track.stop();
      opts.video.srcObject = null;
    },
  };
}
