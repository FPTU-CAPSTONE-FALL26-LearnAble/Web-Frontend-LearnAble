import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiFailure } from "@/api/client";
import { QueueMissingAudioButton, queueMissingAudio } from "./QueueMissingAudioButton";

const api = vi.hoisted(() => ({ getQuestionAudioGeneration: vi.fn(), generateLocalQuestionAudio: vi.fn() }));
vi.mock("@/api/lecturer", () => api);
vi.mock("./AudioGenerationStatus", () => ({ audioGenerationKey: ["audio-generation"] }));
vi.mock("@/app/providers", () => ({ describeError: () => "Request failed. Try again." }));
beforeEach(() => {
  vi.clearAllMocks();
  api.getQuestionAudioGeneration.mockResolvedValue({ totalSegments: 5, ready: 0 });
  api.generateLocalQuestionAudio.mockResolvedValue([]);
});
it("requests incomplete questions and options without forcing existing jobs, skipping ready and archived questions", async () => {
  api.getQuestionAudioGeneration.mockResolvedValueOnce({ totalSegments: 5, ready: 5 });
  const result = await queueMissingAudio([
    { questionId: "ready", status: "Draft" }, { questionId: "archived", status: "Archived" },
    { questionId: "pending", status: "Draft" }, { questionId: "missing", status: "Active" },
  ], vi.fn());
  expect(api.generateLocalQuestionAudio.mock.calls).toEqual([
    ["pending", { includeOptions: true, force: false, language: "vi" }], ["missing", { includeOptions: true, force: false, language: "vi" }],
  ]);
  expect(result).toMatchObject({ checked: 4, requested: 2, skipped: 2, errors: [] });
});
it("continues after a question error and reports partial failures", async () => {
  api.generateLocalQuestionAudio.mockRejectedValueOnce(new Error("question locked"));
  const result = await queueMissingAudio([{ questionId: "a", status: "Draft" }, { questionId: "b", status: "Draft" }], vi.fn());
  expect(result).toMatchObject({ checked: 2, requested: 1 });
  expect(result.errors).toHaveLength(1);
});
it("stops submitting requests on rate limiting", async () => {
  api.generateLocalQuestionAudio.mockRejectedValueOnce(new ApiFailure({ kind: "server", status: 429 }));
  const result = await queueMissingAudio([{ questionId: "a", status: "Draft" }, { questionId: "b", status: "Draft" }], vi.fn());
  expect(result.checked).toBe(1);
  expect(api.generateLocalQuestionAudio).toHaveBeenCalledTimes(1);
});
it("loads every matching page only after confirmation and shows request completion", async () => {
  const loadQuestions = vi.fn().mockResolvedValue([{ questionId: "last-page", status: "Draft" }]);
  render(<QueryClientProvider client={new QueryClient()}><QueueMissingAudioButton loadQuestions={loadQuestions} /></QueryClientProvider>);
  await userEvent.click(screen.getByRole("button", { name: "Create missing audio" }));
  expect(loadQuestions).not.toHaveBeenCalled();
  expect(screen.getByText(/Existing Local TTS requests are reused/)).toBeInTheDocument();
  await userEvent.click(screen.getAllByRole("button", { name: "Create missing audio" }).at(-1)!);
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Audio requests checked"));
  expect(screen.getByText("1/1")).toBeInTheDocument();
  expect(api.generateLocalQuestionAudio).toHaveBeenCalledWith("last-page", { includeOptions: true, force: false, language: "vi" });
});
it("shows question content and retries only unsuccessful requests", async () => {
  api.generateLocalQuestionAudio.mockRejectedValueOnce(new ApiFailure({ kind: "server", status: 500 }));
  const loadQuestions = vi.fn().mockResolvedValue([
    { questionId: "failed-q", status: "Draft", content: "What is a binary tree?" },
    { questionId: "accepted-q", status: "Draft", content: "What is a queue?" },
  ]);
  render(<QueryClientProvider client={new QueryClient()}><QueueMissingAudioButton loadQuestions={loadQuestions} /></QueryClientProvider>);
  await userEvent.click(screen.getByRole("button", { name: "Create missing audio" }));
  await userEvent.click(screen.getAllByRole("button", { name: "Create missing audio" }).at(-1)!);
  await screen.findByRole("button", { name: "Retry 1 remaining" });
  expect(screen.getByText("What is a binary tree?")).toBeInTheDocument();
  expect(screen.getByText("The audio service could not accept this request. Try again later.")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Retry 1 remaining" }));
  await waitFor(() => expect(api.generateLocalQuestionAudio).toHaveBeenCalledTimes(3));
  expect(api.generateLocalQuestionAudio.mock.calls.map(([id]) => id)).toEqual(["failed-q", "accepted-q", "failed-q"]);
  expect(loadQuestions).toHaveBeenCalledTimes(1);
});
