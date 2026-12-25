import { DETECTOR_TIMEOUT_MS, FRAMING_TIMEOUT_MS, FRAME_COUNT, captureFaceFrames, listFaceCameras } from "./faceCapture";
import type { FaceDetectorPort } from "./faceDetector";

const centred = [{ x: 0.35, y: 0.3, width: 0.3, height: 0.4 }];

let size = { width: 640, height: 480 };
let drawn: { width: number; height: number }[] = [];
const track = { readyState: "live", muted: false, stop: vi.fn() };
const stream = { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream;
const detector = { detect: vi.fn<FaceDetectorPort["detect"]>(), close: vi.fn() };

beforeEach(() => {
  vi.useFakeTimers();
  size = { width: 640, height: 480 };
  drawn = [];
  track.readyState = "live";
  track.stop.mockReset();
  detector.close.mockReset();
  detector.detect.mockReset().mockReturnValue(centred);
  const video = HTMLVideoElement.prototype;
  vi.spyOn(video, "play").mockResolvedValue();
  vi.spyOn(video, "readyState", "get").mockReturnValue(4);
  vi.spyOn(video, "videoWidth", "get").mockImplementation(() => size.width);
  vi.spyOn(video, "videoHeight", "get").mockImplementation(() => size.height);
  Object.defineProperty(video, "srcObject", { configurable: true, writable: true, value: null });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage: () => {},
    getImageData: () => ({ data: new Uint8ClampedArray(16).fill(200) }),
  } as unknown as CanvasRenderingContext2D as never);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (this: HTMLCanvasElement, done, type) {
    drawn.push({ width: this.width, height: this.height });
    done(new Blob(["x"], { type }));
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLVideoElement.prototype, "srcObject");
});

function capture(options: Partial<Parameters<typeof captureFaceFrames>[0]> = {}) {
  const controller = new AbortController();
  const result = captureFaceFrames({
    signal: controller.signal,
    getStream: async () => stream,
    detector: { create: async () => detector },
    now: () => Date.now(),
    ...options,
  });
  return { controller, result };
}

it("takes five JPEG pictures after a second of good framing, and keeps the camera on until released", async () => {
  const { result } = capture();
  await vi.advanceTimersByTimeAsync(900);
  expect(drawn).toHaveLength(0);
  await vi.advanceTimersByTimeAsync(2_000);
  const captured = await result;
  if (captured.kind !== "captured") throw new Error(captured.kind);
  expect(captured.frames).toHaveLength(FRAME_COUNT);
  expect(captured.frames.every((frame) => frame.type === "image/jpeg")).toBe(true);
  expect(track.stop).not.toHaveBeenCalled();
  captured.release();
  expect(track.stop).toHaveBeenCalledTimes(1);
  expect(detector.close).toHaveBeenCalledTimes(1);
});

/** The backend refuses anything past 640×480. */
it.each([
  ["an upright phone", { width: 480, height: 640 }, { width: 360, height: 480 }],
  ["a large widescreen camera", { width: 1280, height: 720 }, { width: 640, height: 360 }],
])("keeps the proportions of %s within 640×480", async (_, camera, sent) => {
  size = camera;
  const { result } = capture();
  await vi.advanceTimersByTimeAsync(3_000);
  await result;
  expect(drawn[0]).toEqual(sent);
});

it("gives up and turns the camera off when no face is ever well placed", async () => {
  detector.detect.mockReturnValue([]);
  const { result } = capture();
  await vi.advanceTimersByTimeAsync(FRAMING_TIMEOUT_MS + 500);
  expect(await result).toEqual({ kind: "timeout" });
  expect(track.stop).toHaveBeenCalledTimes(1);
});

it("turns the camera off when cancelled, during framing and after the capture", async () => {
  detector.detect.mockReturnValue([]);
  const framing = capture();
  await vi.advanceTimersByTimeAsync(500);
  framing.controller.abort();
  expect(await framing.result).toEqual({ kind: "cancelled" });
  expect(track.stop).toHaveBeenCalledTimes(1);

  detector.detect.mockReturnValue(centred);
  const sending = capture();
  await vi.advanceTimersByTimeAsync(3_000);
  await sending.result;
  sending.controller.abort();
  expect(track.stop).toHaveBeenCalledTimes(2);
});

it("tells a refused camera from a broken one", async () => {
  const refused = capture({ getStream: () => Promise.reject(new DOMException("", "NotAllowedError")) });
  expect(await refused.result).toEqual({ kind: "camera-blocked" });
  const missing = capture({ getStream: () => Promise.reject(new DOMException("", "NotFoundError")) });
  expect(await missing.result).toEqual({ kind: "camera-error" });
  const unplugged = capture();
  await vi.advanceTimersByTimeAsync(300);
  track.readyState = "ended";
  await vi.advanceTimersByTimeAsync(300);
  expect(await unplugged.result).toEqual({ kind: "camera-error" });
});

it("says when the face detector fails or never loads, and closes one that arrives late", async () => {
  const failed = capture({ detector: { create: () => Promise.reject(new Error("offline")) } });
  await vi.advanceTimersByTimeAsync(0);
  expect(await failed.result).toEqual({ kind: "not-loaded" });

  let arrive!: (port: FaceDetectorPort) => void;
  const slow = capture({ detector: { create: () => new Promise((resolve) => { arrive = resolve; }) } });
  await vi.advanceTimersByTimeAsync(DETECTOR_TIMEOUT_MS);
  expect(await slow.result).toEqual({ kind: "not-loaded" });
  expect(track.stop).toHaveBeenCalledTimes(2);
  arrive(detector);
  await vi.advanceTimersByTimeAsync(0);
  expect(detector.close).toHaveBeenCalledTimes(1);
});

it("lists cameras only, leaving out ones the browser has not named yet", async () => {
  vi.stubGlobal("navigator", {
    mediaDevices: {
      enumerateDevices: async () => [
        { kind: "videoinput", deviceId: "a", label: "Front" },
        { kind: "audioinput", deviceId: "m", label: "Mic" },
        { kind: "videoinput", deviceId: "", label: "" },
      ],
    },
  });
  expect(await listFaceCameras()).toEqual([{ deviceId: "a", label: "Front" }]);
  vi.unstubAllGlobals();
});
