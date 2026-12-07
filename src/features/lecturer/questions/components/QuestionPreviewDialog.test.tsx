import { render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { QuestionPreviewDialog } from "./QuestionPreviewDialog";

const api = vi.hoisted(() => ({ getQuestion: vi.fn(), getQuestionImages: vi.fn() }));
vi.mock("@/api/lecturer", () => ({ ...api }));
vi.mock("@/api/coding", () => ({ getCodingQuestion: async () => ({ starterCodes: { python3: "print(1)", "c-gcc-9.2.0": "int main(void) {}" }, inputDescription: "Read integers from standard input.", outputDescription: "Print their sum.", constraints: "At most 100 values.", cpuSeconds: 2, memoryKb: 128000, testCases: [{ input: "1 2", expectedOutput: "3", isPublic: true }, { input: "secret", expectedOutput: "99", isPublic: false }] }) }));
vi.mock("@/shared/ui/patterns/exam/CodeEditor", () => ({ CodeEditor: ({ initialValue, label }: { initialValue: string; label: string }) => <textarea aria-label={label} defaultValue={initialValue} /> }));
vi.mock("./QuestionSequenceAudio", () => ({ QuestionSequenceAudio: () => <span>Audio preview</span> }));
vi.mock("./AudioGenerationStatus", () => ({ QuestionAudioStatus: () => null }));

beforeEach(() => {
  api.getQuestionImages.mockResolvedValue({ questionId: "q1", revision: "r1", images: [{ imageId: "image-1", url: "/figure.png", description: null }] });
  api.getQuestion.mockResolvedValue({ questionId: "q1", examTypeId: "exam", questionType: "Coding", content: "Write code", defaultScore: 2, options: [] });
});

it("reviews saved images and preserves a coding question in the accessible preview", async () => {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <QuestionPreviewDialog questionId="q1" course="Programming" topic="Functions" onClose={() => undefined} />
  </QueryClientProvider>);

  const dialog = await screen.findByRole("dialog");
  expect(await within(dialog).findByText("Question image 1 has no accessible description.")).toBeInTheDocument();
  expect(within(dialog).getByText("Image 1. No accessible description.")).toBeInTheDocument();
  expect(within(dialog).getByText(/Code answer\. c-gcc-9.2.0/)).toBeInTheDocument();
  expect(within(dialog).getByText("Read integers from standard input.")).toBeInTheDocument();
  expect(within(dialog).getByText("Print their sum.")).toBeInTheDocument();
  expect(within(dialog).getByText("At most 100 values.")).toBeInTheDocument();
  expect(within(dialog).getByText("1 2")).toBeInTheDocument();
  expect(within(dialog).getByText("3", { exact: true })).toBeInTheDocument();
  expect(within(dialog).queryByText("secret")).not.toBeInTheDocument();
  expect(within(dialog).queryByText(/The current Desktop exam app accepts only C runtimes/)).not.toBeInTheDocument();
  expect(dialog.querySelector('img[src="/figure.png"]')).toBeInTheDocument();
  expect(api.getQuestionImages).toHaveBeenCalledWith("q1");
});
