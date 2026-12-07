import { beforeEach, expect, it, vi } from "vitest";
import { ApiFailure } from "@/api/client";
import { requestQuestionAudio } from "./requestQuestionAudio";

const api = vi.hoisted(() => ({
  generateLocalQuestionAudio: vi.fn(),
  queueQuestionAudioGeneration: vi.fn(),
}));
vi.mock("@/api/lecturer", () => api);

beforeEach(() => {
  vi.clearAllMocks();
  api.generateLocalQuestionAudio.mockResolvedValue([]);
  api.queueQuestionAudioGeneration.mockResolvedValue({ queued: 1, requeued: 0 });
});

it("sends question audio to the paired Local TTS Agent", async () => {
  expect(await requestQuestionAudio("new-question")).toBe("local");
  expect(api.generateLocalQuestionAudio).toHaveBeenCalledWith("new-question", { includeOptions: true, force: false, language: "vi" });
  expect(api.queueQuestionAudioGeneration).not.toHaveBeenCalled();
});

it("uses the legacy worker only when the Local TTS endpoint is unavailable", async () => {
  api.generateLocalQuestionAudio.mockRejectedValueOnce(new ApiFailure({ kind: "not_found" }));
  expect(await requestQuestionAudio("old-question")).toBe("server");
  expect(api.queueQuestionAudioGeneration).toHaveBeenCalledExactlyOnceWith("old-question");
});

it("shows other Local TTS failures instead of silently switching queues", async () => {
  api.generateLocalQuestionAudio.mockRejectedValueOnce(new ApiFailure({ kind: "server", status: 503 }));
  await expect(requestQuestionAudio("new-question")).rejects.toBeInstanceOf(ApiFailure);
  expect(api.queueQuestionAudioGeneration).not.toHaveBeenCalled();
});
