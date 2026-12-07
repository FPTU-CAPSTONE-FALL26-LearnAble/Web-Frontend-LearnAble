import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { summariseAudio, useQuestionAudio } from "./audioStatus";

const api = vi.hoisted(() => ({ getQuestionAudioGeneration: vi.fn() }));
vi.mock("@/api/lecturer", () => api);
vi.mock("./components/AudioGenerationStatus", () => ({ audioGenerationKey: ["question-audio-generation"] }));

it("does not mistake Coding Input audio for question narration", () => {
  const progress = summariseAudio({
    questionId: "q1", totalSegments: 3, ready: 1, workerEnabled: true,
    segments: [
      { questionId: "q1", optionId: null, segment: "Question", generationStatus: "Pending", hasAudio: false, attemptCount: 0 },
      { questionId: "q1", optionId: null, segment: "CodingInput", generationStatus: "Ready", hasAudio: true, attemptCount: 1 },
      { questionId: "q1", optionId: null, segment: "CodingOutput", generationStatus: "Pending", hasAudio: false, attemptCount: 0 },
    ],
  });
  expect(progress.state).toBe("waiting");
  expect("questionReady" in progress && progress.questionReady).toBe(false);
});

it("keeps polling Local Agent progress when the server worker is disabled", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  api.getQuestionAudioGeneration.mockResolvedValueOnce({
    totalSegments: 1, ready: 0, workerEnabled: false,
    segments: [{ generationStatus: "Pending", optionId: null }],
  }).mockResolvedValue({
    totalSegments: 1, ready: 1, workerEnabled: false,
    segments: [{ generationStatus: "Ready", optionId: null }],
  });
  const { result, unmount } = renderHook(() => useQuestionAudio(["q1"]), {
    wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  await waitFor(() => expect(result.current.get("q1")?.state).toBe("waiting"));
  await waitFor(() => expect(result.current.get("q1")?.state).toBe("ready"), { timeout: 7_000 });
  expect(api.getQuestionAudioGeneration).toHaveBeenCalledTimes(2);
  unmount();
  client.clear();
}, 10_000);
