import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { examPaperPreviewSchema } from "@/api/exams";
import { PaperPreview } from "./PaperPreview";

const audioApi = vi.hoisted(() => ({
  getQuestionAudio: vi.fn(async (id: string) => ({ url: `https://audio.test/${id}.mp3` })),
  getQuestionOptionAudio: vi.fn(async (id: string) => ({ url: `https://audio.test/${id}.mp3` })),
}));

vi.mock("@/api/lecturer", () => audioApi);

function renderPreview(value = preview, paperCode = "") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><PaperPreview preview={value} paperName="CSD201 Final" paperCode={paperCode} /></QueryClientProvider>);
}

const preview = examPaperPreviewSchema.parse({
  examPaperId: "paper-1",
  version: 1,
  durationMinutes: 90,
  totalScore: 3,
  instructions: "No materials are allowed.",
  questions: [
    {
      examQuestionId: "eq-1", displayOrder: 1, maxScore: 1,
      snapshot: { questionId: "q-1", content: "Which structure is last in, first out?", questionType: "Single", difficulty: "Easy" },
      audio: { url: "https://audio.test/q1.mp3" },
      options: [
        { optionId: "o1", label: "A", content: "Stack", isCorrect: true },
        { optionId: "o2", label: "B", content: "Queue", isCorrect: false },
      ],
    },
    {
      examQuestionId: "eq-2", displayOrder: 2, maxScore: 2,
      snapshot: { questionId: "q-2", content: "Explain amortized cost.", questionType: "Essay", difficulty: "Hard", referenceAnswer: "Average over a sequence.", gradingCriteria: "Mentions the sequence." },
      options: [],
    },
  ],
});

describe("PaperPreview", () => {
  it("shows the paper facts, one question at a time, and a map to move between them", async () => {
    renderPreview(preview, "CSD201-FINAL-01");
    expect(screen.getByRole("region", { name: "Paper preview" })).toHaveAttribute("data-contrast", "default");
    expect(screen.getByRole("heading", { name: "CSD201 Final", level: 2 })).toBeInTheDocument();
    expect(screen.getByText(/90 minutes/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("Student instructions"));
    expect(screen.getByText("No materials are allowed.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Question 1 of 2/ })).toBeInTheDocument();
    expect(screen.getByText("Which structure is last in, first out?")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Question 1 audio and images"));
    expect(await screen.findByLabelText("Question and all answer options")).toHaveAttribute("src", "https://audio.test/q-1.mp3");
    expect(screen.getAllByLabelText("Question and all answer options")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByRole("textbox", { name: "Write your essay" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Question 1,/ }));
    expect(screen.getByRole("heading", { name: /Question 1 of 2/ })).toBeInTheDocument();
  });

  it("marks the correct answers, and hides them when asked", () => {
    renderPreview();
    expect(screen.getByText("Correct answer:")).not.toBeVisible();
    fireEvent.click(screen.getByText(/Answer key/));
    expect(screen.getByText("Correct answer:")).toBeVisible();
    fireEvent.click(screen.getByText(/Answer key/));
    expect(screen.getByText("Correct answer:")).not.toBeVisible();
  });

  it("keeps an answer given in the preview and shows it as answered on the map", () => {
    renderPreview();
    fireEvent.click(screen.getByRole("radio", { name: /Queue/ }));
    expect(screen.getByRole("button", { name: /^Question 1, answered/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(screen.getByRole("radio", { name: /Queue/ })).toBeChecked();
  });

  it("shows the reference answer for an essay while correct answers are shown", () => {
    renderPreview();
    fireEvent.click(screen.getByRole("button", { name: /^Question 2,/ }));
    expect(screen.getByRole("textbox", { name: "Write your essay" })).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Write your essay" }), { target: { value: "My trial answer" } });
    fireEvent.click(screen.getByText(/Answer key/));
    expect(screen.getByText(/Average over a sequence/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByRole("textbox", { name: "Write your essay" })).toHaveValue("My trial answer");
  });

  it("says so when the paper has no questions", () => {
    renderPreview({ ...preview, questions: [] });
    expect(screen.getByText("This paper has no questions yet.")).toBeInTheDocument();
  });

  it("shows the shared SWR scenario separately from question content", () => {
    renderPreview({ ...preview, scenario: { content: "Campus library case", instructions: "Draw the use case diagram.", preserveQuestionOrder: true, audio: null } });
    const scenario = screen.getByRole("region", { name: "Shared scenario" });
    expect(within(scenario).getByText("Campus library case")).toBeInTheDocument();
    expect(within(scenario).queryByText("Draw the use case diagram.")).not.toBeInTheDocument();
    expect(screen.getByText("Which structure is last in, first out?")).toBeInTheDocument();
  });
});
