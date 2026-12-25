/**
 * Finds faces in a camera picture with MediaPipe, to guide the student into
 * the frame. It runs in the browser and recognises nobody. Like the practice
 * gestures, the runtime and model come from MediaPipe's own hosting and load
 * only when they are needed. VITE_MEDIAPIPE_WASM_URL and VITE_FACE_MODEL_URL
 * override them.
 */
const MEDIAPIPE_VERSION = "0.10.21";
const MEDIAPIPE_WASM_URL: string =
  import.meta.env.VITE_MEDIAPIPE_WASM_URL ?? `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;
const FACE_MODEL_URL: string =
  import.meta.env.VITE_FACE_MODEL_URL ??
  "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";

const MIN_SCORE = 0.5;

/** A face as fractions (0 to 1) of the picture's width and height. */
export interface FaceBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FaceDetectorPort {
  detect(video: HTMLVideoElement, timestampMs: number): FaceBox[];
  close(): void;
}

export interface FaceDetectorFactory {
  create(): Promise<FaceDetectorPort>;
}

export const mediapipeFaceDetector: FaceDetectorFactory = {
  async create() {
    const { FaceDetector, FilesetResolver } = await import("@mediapipe/tasks-vision");
    const fileset = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
    const detector = await FaceDetector.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: "GPU" },
      runningMode: "VIDEO",
      minDetectionConfidence: MIN_SCORE,
    });
    return {
      detect(video, timestampMs) {
        const { videoWidth, videoHeight } = video;
        if (videoWidth <= 0 || videoHeight <= 0) return [];
        return detector.detectForVideo(video, timestampMs).detections.flatMap(({ boundingBox: box }) =>
          box
            ? [{ x: box.originX / videoWidth, y: box.originY / videoHeight, width: box.width / videoWidth, height: box.height / videoHeight }]
            : [],
        );
      },
      close: () => detector.close(),
    };
  },
};
