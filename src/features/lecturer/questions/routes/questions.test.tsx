import { configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { QuestionBankRoute } from "./QuestionBankRoute";
import { CreateQuestionRoute } from "./CreateQuestionRoute";
import {
  createDraft,
  draftKey,
  readDraft,
  validateDraft,
  questionTypes,
} from "@/features/lecturer/questions/model";
import { useAuthStore } from "@/features/auth/store/authStore";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { bankQuestions, courses } from "@/features/lecturer/questions/data/fixtures";
import { getExamTypes } from "@/api/exams";
import { getCodingQuestion, saveCodingQuestion } from "@/api/coding";
// Every row asks for its own audio state, so under a busy full run the page needs longer than one second.
configure({ asyncUtilTimeout: 4000 });
const lecturerApi = vi.hoisted(() => ({
  downloadQuestionImportTemplate: vi.fn(async () => ({ blob: new Blob(["xlsx"]), fileName: "template.xlsx" })),
  createQuestionWithOptions: vi.fn(async () => ({ questionId: "created-question", createdOptions: [] })),
  getQuestion: vi.fn(),
  getQuestionImages: vi.fn(async () => ({ questionId: "edit-1", revision: "r1", images: [] })),
  updateQuestion: vi.fn(async () => undefined),
  updateQuestionOption: vi.fn(async () => undefined),
  deleteQuestionOption: vi.fn(async () => undefined),
  createQuestionOption: vi.fn(async () => ({ optionId: "new-option" })),
  uploadQuestionAudio: vi.fn(async () => undefined),
  uploadQuestionOptionAudio: vi.fn(async () => undefined),
  getQuestionAudio: vi.fn(),
  getQuestionOptionAudio: vi.fn(),
  queueQuestionAudioGeneration: vi.fn(async () => ({ queued: 1, requeued: 0 })),
  generateLocalQuestionAudio: vi.fn(async () => [{ jobId: "job-1", questionId: "created-question", optionId: null, status: "Pending" }]),
  getQuestionAudioGeneration: vi.fn<(id: string) => Promise<unknown>>(async () => ({ questionId: "q", totalSegments: 0, ready: 0, workerEnabled: true, segments: [] })),
  getQuestionAudioGenerationSummary: vi.fn(async () => ({ questions: 0, totalSegments: 0, ready: 0, pending: 0, processing: 0, failed: 0, missing: 0, workerEnabled: true, failedSegments: [] })),
  retryAudioGeneration: vi.fn(async () => ({ queued: 0, requeued: 0 })),
  setQuestionStatus: vi.fn(async () => undefined),
}));
vi.mock("@/api/lecturer", () => ({
  ...lecturerApi,
  getSubjects: async () => ({
    items: courses.map((course) => ({
      subjectId: course,
      subjectCode: course,
      subjectNameEn: course,
    })),
  }),
  getTopics: async () => ({
    items: bankQuestions
      .map((q) => ({
        topicId: q.topic,
        subjectId: q.course,
        topicName: q.topic,
      }))
      .filter(
        (value, index, array) =>
          array.findIndex((t) => t.topicId === value.topicId) === index,
      ),
  }),
  getQuestions: async (filters: Record<string, string | number>) => {
    const practice = filters.Purpose === "Practice";
    const source = practice ? bankQuestions.slice(0, 4) : bankQuestions;
    const normalizedQuestions = source.map((question, index) => ({
      ...question,
      id: `${practice ? "PRQ" : "EXQ"}-${String(index + 1).padStart(4, "0")}`,
    }));
    const rows = normalizedQuestions.filter(
      (q) =>
        (!filters.SearchTerm ||
          `${q.id} ${q.content}`
            .toLowerCase()
            .includes(String(filters.SearchTerm).toLowerCase())) &&
        (!filters.Status || q.status === filters.Status),
    );
    const page = Number(filters.PageNumber);
    const size = Number(filters.PageSize);
    return {
      items: rows.slice((page - 1) * size, page * size).map((q) => ({
        examTypeId: practice ? "exam-type-practice" : "exam-type-final",
        examTypeCode: practice ? "PRACTICE" : "FE",
        examTypeName: practice ? "Practice" : "Final Exam",
        questionId: q.id,
        content: q.content,
        questionType: "Single",
        defaultScore: q.points,
        status: q.status,
        topicId: q.topic,
        difficulty: "Easy",
        createdAt: "2026-09-15",
      })),
      totalCount: rows.length,
      totalPages: Math.ceil(rows.length / size),
    };
  },
}));
vi.mock("@/api/coding", () => ({
  getCodingLanguages: async () => ["python3", "csharp-mono-6.6.0.161", "c-gcc-12"],
  getCodingQuestion: vi.fn(),
  saveCodingQuestion: vi.fn(),
  validateCodingQuestion: vi.fn(),
}));
vi.mock("@/api/exams", () => ({
  getExamTypes: vi.fn(async () => [
    {
      examTypeId: "exam-type-final",
      code: "FE",
      name: "Final Exam",
      description: null,
      isActive: true,
    },
    { examTypeId: "exam-type-pe", code: "PE", name: "Practical Exam", isActive: true },
    {
      examTypeId: "exam-type-practice",
      code: "PRACTICE",
      name: "Practice",
      description: null,
      isActive: true,
    },
  ]),
}));
function view(element: React.ReactNode, entry = "/") {
  useAuthStore.setState({
    user: {
      id: "question-test",
      fullName: "Lecturer",
      email: "lecturer@fpt.edu.vn",
      role: "Lecturer",
    },
  });
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <RouterProvider
        router={createMemoryRouter([{ path: entry.split("?")[0], element }], {
          initialEntries: [entry],
        })}
      />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  localStorage.clear();
  lecturerApi.getQuestionAudio.mockReset().mockRejectedValue(new Error("Audio not available"));
  lecturerApi.getQuestionOptionAudio.mockReset().mockRejectedValue(new Error("Audio not available"));
  lecturerApi.getQuestion.mockResolvedValue({
    questionId: "edit-1",
    examTypeId: "exam-type-final",
    topicId: bankQuestions[0].topic,
    content: "Original editable question",
    questionType: "Single",
    difficulty: "Medium",
    defaultScore: 1,
    status: "Draft",
    createdAt: "2026-09-15",
    options: [
      { optionId: "option-1", content: "First answer", isCorrect: true, displayOrder: 1 },
      { optionId: "option-2", content: "Second answer", isCorrect: false, displayOrder: 2 },
    ],
  });
  lecturerApi.updateQuestion.mockClear();
  lecturerApi.updateQuestionOption.mockClear();
});
beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = () => false;
  HTMLElement.prototype.setPointerCapture = () => {};
  HTMLElement.prototype.releasePointerCapture = () => {};
  HTMLElement.prototype.scrollIntoView = () => {};
});
describe("Lecturer questions", { timeout: 20000 }, () => {
  it.each(["Single", "Multiple", "Essay", "PlantUml", "Coding"])("plays saved audio when editing a %s question", async (kind) => {
    lecturerApi.getQuestion.mockResolvedValue({ questionId: "edit-1", examTypeId: kind === "Coding" || kind === "PlantUml" ? "exam-type-pe" : "exam-type-final", topicId: bankQuestions[0].topic, content: "Saved question with audio", questionType: kind === "PlantUml" ? "Essay" : kind, answerFormat: kind === "PlantUml" ? "PlantUml" : "Text", defaultScore: 5, difficulty: "Medium", status: "Draft", options: kind === "Single" || kind === "Multiple" ? [{ optionId: "answer-a", content: "Answer A", isCorrect: true, displayOrder: 1 }] : [] });
    vi.mocked(getCodingQuestion).mockResolvedValue({ starterCodes: { "c-gcc-12": "int main() {}" }, inputDescription: "Read numbers", outputDescription: "Print numbers", testCases: [] } as never);
    lecturerApi.getQuestionAudio.mockResolvedValue({ url: "https://audio.test/saved-question.mp3", expiresAt: "2099-01-01T00:00:00Z", audio: {} });
    view(<CreateQuestionRoute />, "/?purpose=exam&edit=edit-1");
    expect(await screen.findByLabelText("Question and all answer options")).toHaveAttribute("src", "https://audio.test/saved-question.mp3");
    expect(screen.getByText(/Audio plays the last saved version/)).toBeInTheDocument();
    expect(screen.getByLabelText("Or upload MP3")).toBeInTheDocument();
    if (kind === "Single" || kind === "Multiple") await waitFor(() => expect(lecturerApi.getQuestionOptionAudio).toHaveBeenCalledWith("answer-a"));
    if (kind === "Single") {
      lecturerApi.getQuestionAudio.mockResolvedValue({ url: "https://audio.test/regenerated.mp3", expiresAt: "2099-01-01T00:00:00Z", audio: {} });
      await userEvent.click(screen.getByRole("button", { name: "Refresh audio" }));
      await waitFor(() => expect(screen.getByLabelText("Question and all answer options")).toHaveAttribute("src", "https://audio.test/regenerated.mp3"));
    }
  });
  it("offers Desktop-compatible C for exam coding questions", async () => {
    localStorage.setItem(draftKey("question-test", "exam"), JSON.stringify(createDraft("code")));
    const user = userEvent.setup();
    view(<CreateQuestionRoute />, "/?purpose=exam");
    const language = await screen.findByLabelText("Programming language");
    await waitFor(() => expect(language).toHaveTextContent("C (GCC) · c-gcc-12"));
    expect(screen.getByRole("list", { name: "Backend coding languages" })).toHaveTextContent("Python 3");
    expect(screen.getByRole("list", { name: "Backend coding languages" })).toHaveTextContent("C#");
    expect(screen.getByText("Show all 3 runtime versions")).toBeInTheDocument();
    expect(screen.getByText(/The Desktop exam app currently opens C questions only/)).toBeInTheDocument();
    await user.click(language);
    expect(screen.getByRole("option", { name: "C (GCC) · c-gcc-12" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Python 3 · python3" })).not.toBeInTheDocument();
  });
  it("offers Practice runtimes from the unified create route", async () => {
    localStorage.setItem(draftKey("question-test", "exam"), JSON.stringify(createDraft("code")));
    view(<CreateQuestionRoute />, "/lecturer/questions/new");
    const language = await screen.findByLabelText("Programming language");
    await waitFor(() => expect(language).toHaveTextContent("Python 3"));
    expect(screen.getByRole("link", { name: "Question Bank" })).toHaveAttribute("href", "/lecturer/questions/exam");
    await userEvent.click(language);
    expect(screen.getByRole("option", { name: "Python 3 · python3" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /C#/ })).toBeInTheDocument();
  });
  it("offers four categories with Single and Multiple as answer modes", async () => {
    const user = userEvent.setup(); view(<CreateQuestionRoute />, "/?purpose=exam");
    for (const name of ["Multiple choice", "Essay", "Diagram (PlantUML)", "Coding"]) expect(screen.getByRole("button", { name })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Single" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Multiple choice" }));
    await user.click(screen.getByLabelText("Answer selection"));
    await user.click(screen.getByRole("option", { name: "Multiple answers" }));
    expect(screen.getByLabelText("Answer selection")).toHaveTextContent("Multiple answers");
    await user.click(screen.getByRole("button", { name: "Diagram (PlantUML)" }));
    expect(screen.getByRole("button", { name: "Diagram (PlantUML)" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByLabelText("Essay answer format")).not.toBeInTheDocument();
    expect(screen.getByText(/Students submit PlantUML source text/)).toBeInTheDocument();
  });

  it("searches and paginates questions through the server query", async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const result = view(<QuestionBankRoute purpose="exam" />);
    expect(await screen.findByRole("button", { name: "Select all 12 matching" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Page 2 of 2")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Search questions"), "EXQ-0012");
    await user.click(screen.getByRole("button", { name: "Search" }));
    expect(
      await screen.findByRole("button", { name: "Select all 1 matching" }),
    ).toBeInTheDocument();
    await user.click(screen.getByLabelText("Select EXQ-0012"));
    expect(screen.getByText("1 questions selected")).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
    await expectNoAxeViolations(result.container);
  });
  it("offers four presentation categories while preserving Backend question types", async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const result = view(<CreateQuestionRoute />, "/?purpose=exam");
    expect(screen.getByRole("link", { name: "Import question file" })).toHaveAttribute(
      "href", "/lecturer/questions/import?purpose=exam",
    );
    for (const label of [questionTypes.single, questionTypes.multiple, questionTypes.essay, questionTypes.code]) {
      await user.click(screen.getByRole("button", { name: label }));
      expect(screen.getByRole("button", { name: label })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    }
    expect(Object.keys(questionTypes)).toEqual(["single", "multiple", "essay", "code"]);
    expect(screen.queryByRole("button", { name: /MathML \/ LaTeX/ })).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Save to Question Bank" }),
    );
    expect(screen.getAllByText("Question content is required.")).toHaveLength(
      2,
    );
    await user.type(
      screen.getByLabelText("Question content (required)"),
      "Describe this architecture.",
    );
    expect(screen.getAllByText("Describe this architecture.")).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "Save draft" }));
    expect(readDraft("question-test", "exam")?.content).toBe(
      "Describe this architecture.",
    );
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
    await expectNoAxeViolations(result.container);
  });
  it("loads and updates an existing Backend question and its options", async () => {
    const user = userEvent.setup();
    view(<CreateQuestionRoute />, "/?purpose=exam&edit=edit-1");
    const content = await screen.findByDisplayValue("Original editable question");
    await user.clear(content);
    await user.type(content, "Updated editable question");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(lecturerApi.updateQuestion).toHaveBeenCalledWith("edit-1", expect.objectContaining({ content: "Updated editable question" })));
    expect(lecturerApi.updateQuestionOption).toHaveBeenCalledTimes(2);
  });
  it("keeps a PlantUml essay's format, no word limit and grading criteria when it is edited", async () => {
    lecturerApi.getQuestion.mockResolvedValue({
      questionId: "edit-1",
      examTypeId: "exam-type-final",
      topicId: bankQuestions[0].topic,
      content: "Model the library use cases",
      questionType: "Essay",
      difficulty: "Medium",
      defaultScore: 5,
      status: "Draft",
      createdAt: "2026-11-16",
      referenceAnswer: "@startuml actor Student @enduml",
      gradingCriteria: "Actors and use cases",
      maxWords: null,
      answerFormat: "PlantUml",
      options: [],
    });
    const user = userEvent.setup();
    view(<CreateQuestionRoute />, "/?purpose=exam&edit=edit-1");
    const content = await screen.findByDisplayValue("Model the library use cases");
    await user.type(content, " and actors");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(lecturerApi.updateQuestion).toHaveBeenCalled());
    expect(lecturerApi.updateQuestion).toHaveBeenCalledWith("edit-1", expect.objectContaining({
      questionType: "Essay",
      answerFormat: "PlantUml",
      examTypeId: "exam-type-pe",
      maxWords: null,
      gradingCriteria: "Actors and use cases",
      referenceAnswer: "@startuml actor Student @enduml",
    }));
  });
  it("restores a user-scoped draft", () => {
    const draft = createDraft("essay");
    draft.content = "Restored question";
    localStorage.setItem(
      draftKey("question-test", "practice"),
      JSON.stringify(draft),
    );
    view(<CreateQuestionRoute />, "/?purpose=practice");
    expect(screen.getByLabelText("Question content (required)")).toHaveValue(
      "Restored question",
    );
    expect(readDraft("other-user", "practice")).toBeNull();
  });
  it("validates correct answers, points and malformed storage", () => {
    const draft = createDraft();
    expect(validateDraft(draft)).toContain(
      "Select exactly one correct answer.",
    );
    const multiple = createDraft("multiple");
    if (multiple.type !== "multiple") throw new Error("Expected multiple choice draft");
    multiple.options[0].correct = true;
    expect(validateDraft(multiple)).toContain("Select at least two correct answers.");
    multiple.options[1].correct = true;
    expect(validateDraft(multiple)).not.toContain("Select at least two correct answers.");
    draft.points = "-1";
    expect(validateDraft(draft)).toContain(
      "Points must be greater than zero.",
    );
    localStorage.setItem(draftKey("bad"), '{"type":"single"}');
    expect(readDraft("bad")).toBeNull();

    const coding = createDraft("code");
    if (coding.type !== "code") throw new Error("Expected coding draft");
    coding.content = "Add the values from standard input.";
    coding.course = "CSD201";
    coding.topic = "Arrays";
    coding.examTypeId = "exam-type-final";
    coding.starterCode = "numbers = list(map(int, input().split()))";
    coding.testCases = [{ id: "only-public", input: "1 2 3 4 5", expectedOutput: "15", weight: 1, isPublic: true }];
    expect(validateDraft(coding)).toContain("Include at least one public and one hidden test case.");
    coding.constraints = "1 to 100 integers.";
    coding.testCases.push({ id: "hidden", input: "10 -2 7", expectedOutput: "15", weight: 2, isPublic: false });
    expect(validateDraft(coding)).toEqual([]);
  });
  it("shows which questions have audio and filters the page by it", async () => {
    const user = userEvent.setup();
    lecturerApi.getQuestionAudioGeneration.mockImplementation(async (id: string) => id === "EXQ-0001"
      ? { questionId: id, totalSegments: 3, ready: 3, workerEnabled: true, segments: [] }
      : { questionId: id, totalSegments: 0, ready: 0, workerEnabled: true, segments: [] });
    view(<QuestionBankRoute purpose="exam" />);
    expect(await screen.findByText("3/3 segments")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Audio"));
    await user.click(screen.getByRole("option", { name: "All audio ready" }));
    expect(await screen.findByRole("button", { name: "Select all 1 matching" })).toBeInTheDocument();
    expect(within(screen.getByRole("table")).queryByText("No audio")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(await screen.findByRole("button", { name: "Select all 12 matching" })).toBeInTheDocument();
  });
  it("finds questions whose own audio is ready while answers are still in progress", async () => {
    const user = userEvent.setup();
    lecturerApi.getQuestionAudioGeneration.mockImplementation(async (id: string) => id === "EXQ-0002"
      ? { questionId: id, totalSegments: 5, ready: 1, workerEnabled: true, segments: [
        { questionId: id, optionId: null, generationStatus: "Ready", hasAudio: true, attemptCount: 1 },
        { questionId: id, optionId: "o1", displayOrder: 1, generationStatus: "Pending", hasAudio: false, attemptCount: 0 },
      ] }
      : { questionId: id, totalSegments: 0, ready: 0, workerEnabled: true, segments: [] });
    view(<QuestionBankRoute purpose="exam" />);
    expect(await screen.findByText("Question audio ready")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Audio"));
    await user.click(screen.getByRole("option", { name: "Has question audio" }));
    expect(await screen.findByRole("button", { name: "Select all 1 matching" })).toBeInTheDocument();
    await user.click(screen.getByLabelText("Audio"));
    await user.click(screen.getByRole("option", { name: "All audio ready" }));
    expect(await screen.findByRole("button", { name: "Select all 0 matching" })).toBeInTheDocument();
  });
  it("finds a question with audio even when it is not on the first page", async () => {
    const user = userEvent.setup();
    lecturerApi.getQuestionAudioGeneration.mockImplementation(async (id: string) => id === "EXQ-0012"
      ? { questionId: id, totalSegments: 2, ready: 1, workerEnabled: true, segments: [
        { questionId: id, optionId: null, generationStatus: "Ready", hasAudio: true, attemptCount: 1 },
      ] }
      : { questionId: id, totalSegments: 0, ready: 0, workerEnabled: true, segments: [] });
    view(<QuestionBankRoute purpose="exam" />);
    await screen.findByRole("button", { name: "Select all 12 matching" });
    expect(screen.queryByText("Question audio ready")).not.toBeInTheDocument();
    await user.click(screen.getByLabelText("Audio"));
    await user.click(screen.getByRole("option", { name: "Has question audio" }));
    expect(await screen.findByRole("button", { name: "Select all 1 matching" })).toBeInTheDocument();
    expect(screen.getByText("Question audio ready")).toBeInTheDocument();
  });
  it("shows a loading state, not an empty message, while questions are loading", async () => {
    view(<QuestionBankRoute purpose="exam" />);
    expect(screen.getByRole("status", { name: "Loading questions" })).toBeInTheDocument();
    expect(screen.queryByText("No exam questions match your filters.")).not.toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Select all 12 matching" })).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: "Loading questions" })).not.toBeInTheDocument();
  });
  it("selects every matching question and activates the drafts among them in one go", async () => {
    const user = userEvent.setup();
    lecturerApi.setQuestionStatus.mockClear();
    view(<QuestionBankRoute purpose="exam" />);
    await screen.findByRole("button", { name: "Select all 12 matching" });
    expect(screen.getByRole("button", { name: "Activate 0 selected" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Select all 12 matching" }));
    expect(await screen.findByText("12 questions selected · 2 Draft")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Activate 2 selected" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Activate 2 questions?")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Activate" }));
    await waitFor(() => expect(lecturerApi.setQuestionStatus).toHaveBeenCalledTimes(2));
    expect(lecturerApi.setQuestionStatus).toHaveBeenCalledWith(expect.any(String), "Active");
    expect(await screen.findByText("No questions selected")).toBeInTheDocument();
    // The dialog closes at once; a floating tracker reports the result and can be folded or closed.
    const tracker = await screen.findByRole("region", { name: "Bulk activation progress" });
    expect(await within(tracker).findByText("Questions activated")).toBeInTheDocument();
    expect(within(tracker).getByText("Activated")).toBeInTheDocument();
    await user.click(within(tracker).getByRole("button", { name: "Hide activation progress" }));
    expect(within(tracker).queryByText("Activated")).not.toBeInTheDocument();
    await user.click(within(tracker).getByRole("button", { name: "Close activation progress" }));
    expect(screen.queryByRole("region", { name: "Bulk activation progress" })).not.toBeInTheDocument();
  });
  it("previews a question with one sequential audio player", async () => {
    const user = userEvent.setup();
    lecturerApi.getQuestionAudio.mockResolvedValue({ audio: {}, url: "https://audio.test/question.mp3", expiresAt: "2026-11-10T00:10:00Z" });
    lecturerApi.getQuestionOptionAudio.mockRejectedValue(new Error("no audio"));
    view(<QuestionBankRoute purpose="exam" />);
    await screen.findByRole("button", { name: "Select all 12 matching" });
    await user.click(screen.getAllByRole("button", { name: "Preview" })[0]);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("region", { name: "Student exam preview" })).toHaveAttribute("data-contrast", "default");
    expect((await within(dialog).findAllByText("Original editable question")).length).toBeGreaterThan(0);
    expect(within(dialog).getAllByText("First answer").length).toBeGreaterThan(0);
    expect(within(dialog).getByText("Live student preview")).toBeInTheDocument();
    expect(within(dialog).queryByText("Student experience")).not.toBeInTheDocument();
    expect(within(dialog).queryByText("Preview mode")).not.toBeInTheDocument();
    await waitFor(() => expect(within(dialog).getByLabelText("Question and all answer options")).toHaveAttribute("src", "https://audio.test/question.mp3"));
    expect(within(dialog).getByText("Now playing: Question")).toBeInTheDocument();
    expect(within(dialog).getByText(/2 audio segments are not ready and will be skipped/)).toBeInTheDocument();
    expect(within(dialog).queryByLabelText("Audio for answer A")).not.toBeInTheDocument();
    const order = within(dialog).getByRole("region", { name: "Screen reader reading order" });
    expect(within(order).getByText("Original editable question")).toBeInTheDocument();
    expect(within(order).getByText("2 answer options. Select one answer.")).toBeInTheDocument();
    expect(within(order).getByText("Option A. First answer")).toBeInTheDocument();
  });
  it("filters by status and resets filters", async () => {
    const user = userEvent.setup();
    view(<QuestionBankRoute purpose="exam" />);
    await user.click(screen.getByLabelText("Status"));
    await user.click(screen.getByRole("option", { name: "Draft" }));
    expect(await screen.findByRole("button", { name: "Select all 2 matching" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(await screen.findByRole("button", { name: "Select all 12 matching" })).toBeInTheDocument();
  });
  it("offers import and an official template instead of page export", async () => {
    view(<QuestionBankRoute purpose="exam" />);
    expect(screen.getByRole("link", { name: "Import" })).toHaveAttribute("href", "/lecturer/questions/import?purpose=exam");
    expect(screen.getByRole("combobox", { name: "Download Excel template" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Export current page (.xlsx)" })).not.toBeInTheDocument();
  });

  it("folds the filters away to make room for questions, keeping a summary", async () => {
    const user = userEvent.setup();
    view(<QuestionBankRoute purpose="exam" />);
    await user.click(screen.getByLabelText("Status"));
    await user.click(screen.getByRole("option", { name: "Draft" }));
    expect(screen.getByRole("button", { name: /Hide filters/ })).toHaveAttribute("aria-expanded", "true");
    await user.click(screen.getByRole("button", { name: /Hide filters/ }));
    expect(screen.getByRole("button", { name: /Show filters/ })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByLabelText("Status")).not.toBeVisible();
    expect(screen.queryByRole("list", { name: "Subjects" })).not.toBeInTheDocument();
    const summary = screen.getByRole("list", { name: "Active filters" });
    expect(summary).toHaveTextContent("Exam type: Final Exam");
    expect(summary).toHaveTextContent("Status: Draft");
    // Filters left at their default are listed too.
    expect(summary).toHaveTextContent("Question type: All types");
    expect(summary).toHaveTextContent("Difficulty: All difficulties");
    expect(summary).toHaveTextContent("Subject: All subjects");
    expect(summary).toHaveTextContent("Topic: All topics");
    expect(summary).toHaveTextContent("Audio: All audio");
    expect(within(summary).getAllByRole("listitem")).toHaveLength(7);
    expect(screen.getByRole("button", { name: /Show filters/ })).toHaveTextContent("1");
    expect(screen.getByLabelText("Search questions")).toBeInTheDocument();
    await waitFor(() => expect(within(screen.getByRole("table", { name: "Exam Questions table" })).getAllByRole("row")).toHaveLength(3));
  });

  it("opens the filters again with their choices intact, and remembers the fold", async () => {
    const user = userEvent.setup();
    const first = view(<QuestionBankRoute purpose="exam" />);
    await user.click(screen.getByLabelText("Status"));
    await user.click(screen.getByRole("option", { name: "Draft" }));
    await user.click(screen.getByRole("button", { name: /Hide filters/ }));
    expect(localStorage.getItem("learnable.lecturer.question-filters-hidden")).toBe("1");
    await user.click(screen.getByRole("button", { name: /Show filters/ }));
    expect(screen.getByLabelText("Status")).toHaveTextContent("Draft");
    expect(screen.queryByRole("list", { name: "Active filters" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Hide filters/ }));
    first.unmount();
    view(<QuestionBankRoute purpose="exam" />);
    expect(screen.getByRole("button", { name: /Show filters/ })).toBeInTheDocument();
    expect(screen.getByLabelText("Status")).not.toBeVisible();
  });

  it("publishes a supported valid question through the backend API", async () => {
    lecturerApi.generateLocalQuestionAudio.mockClear();
    const draft = createDraft("essay");
    if (draft.type === "essay") {
      draft.examTypeId = "exam-type-final";
      draft.course = "SWE201";
      draft.topic = "Microservices Architecture";
      draft.content = "Explain service boundaries.";
      draft.instructions = "Write a concise response.";
      draft.difficulty = "Hard";
    }
    localStorage.setItem(
      draftKey("question-test", "exam"),
      JSON.stringify(draft),
    );
    const spy = vi.spyOn(globalThis, "fetch");
    const user = userEvent.setup();
    view(<CreateQuestionRoute />, "/?purpose=exam");
    await user.click(
      screen.getByRole("button", { name: "Save to Question Bank" }),
    );
    await waitFor(() => expect(lecturerApi.createQuestionWithOptions).toHaveBeenCalled());
    expect(lecturerApi.createQuestionWithOptions).toHaveBeenCalledWith(
      expect.objectContaining({ difficulty: "Hard" }),
      [],
    );
    await waitFor(() => expect(lecturerApi.generateLocalQuestionAudio).toHaveBeenCalledWith("created-question", { language: "vi" }));
    expect(
      screen.queryByRole("button", { name: "Listen to AI reading" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Validate accessibility" }),
    ).not.toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
  it("saves Coding content separately from input, output and constraints", async () => {
    const draft = createDraft("code");
    if (draft.type !== "code") throw new Error("Expected a Coding draft");
    Object.assign(draft, {
      examTypeId: "exam-type-final",
      course: bankQuestions[0].course,
      topic: bankQuestions[0].topic,
      content: "Find the largest value.",
      language: "python3",
      inputDescription: "Read n integers.",
      outputDescription: "Print the largest integer.",
      constraints: "1 to 100 integers.",
      starterCode: "",
      testCases: [
        { id: "public", input: "3 1 9 2", expectedOutput: "9", weight: 1, isPublic: true },
        { id: "hidden", input: "2 -2 -1", expectedOutput: "-1", weight: 1, isPublic: false },
      ],
    });
    localStorage.setItem(draftKey("question-test", "exam"), JSON.stringify(draft));
    const user = userEvent.setup();
    view(<CreateQuestionRoute />, "/?purpose=exam");
    await user.click(screen.getByRole("button", { name: "Save to Question Bank" }));
    await waitFor(() => expect(lecturerApi.createQuestionWithOptions).toHaveBeenCalled());
    expect(lecturerApi.createQuestionWithOptions).toHaveBeenCalledWith(
      expect.objectContaining({ content: "Find the largest value.", questionType: "Coding", examTypeId: "exam-type-pe" }), [],
    );
    expect(saveCodingQuestion).toHaveBeenCalledWith("created-question", expect.objectContaining({
      inputDescription: "Read n integers.", outputDescription: "Print the largest integer.", constraints: "1 to 100 integers.",
    }));
  });
  it("opens a separate practice bank using Purpose rather than exam type", async () => {
    vi.mocked(getExamTypes).mockResolvedValueOnce([{ examTypeId: "exam-type-final", code: "FE", name: "Final Exam", isActive: true }]);
    view(<QuestionBankRoute purpose="practice" />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Practice Questions" }),
    ).toBeInTheDocument();
    expect(await screen.findByText("PRQ-0001")).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Practice Questions table" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Question banks" })).not.toBeInTheDocument();
    expect(screen.queryByText(/No active practice category/)).not.toBeInTheDocument();
    expect(screen.getByText("Question source")).toBeInTheDocument();
    expect(screen.getByLabelText("Question source")).toHaveTextContent("All sources");
    expect(screen.getByLabelText("Question source")).not.toHaveTextContent("PRACTICE ·");
    expect(
      screen.getByRole("link", { name: "Create question" }),
    ).toHaveAttribute("href", "/lecturer/questions/new?purpose=practice");
  });
  it("creates a question from the Practice route using the selected active exam type", async () => {
    lecturerApi.createQuestionWithOptions.mockClear();
    vi.mocked(getExamTypes).mockResolvedValueOnce([{ examTypeId: "exam-type-final", code: "FE", name: "Final Exam", isActive: true }]);
    const draft = createDraft("essay");
    draft.examTypeId = "exam-type-final";
    draft.course = "SWE201"; draft.topic = "Microservices Architecture";
    draft.content = "Explain a queue.";
    if (draft.type === "essay") draft.instructions = "Describe FIFO.";
    localStorage.setItem(draftKey("question-test", "practice"), JSON.stringify(draft));
    view(<CreateQuestionRoute />, "/?purpose=practice");
    expect(screen.getByRole("heading", { level: 1, name: "Create question" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save to Question Bank" }));
    await waitFor(() => expect(lecturerApi.createQuestionWithOptions).toHaveBeenCalledWith(expect.objectContaining({ examTypeId: "exam-type-final", purpose: "Practice" }), []));
  });
  it("keeps local drafts separate by question purpose", () => {
    const exam = createDraft("essay");
    const practice = createDraft("essay");
    exam.content = "Exam-only draft";
    practice.content = "Practice-only draft";
    localStorage.setItem(
      draftKey("question-test", "exam"),
      JSON.stringify(exam),
    );
    localStorage.setItem(
      draftKey("question-test", "practice"),
      JSON.stringify(practice),
    );
    expect(readDraft("question-test", "exam")?.content).toBe("Exam-only draft");
    expect(readDraft("question-test", "practice")?.content).toBe(
      "Practice-only draft",
    );
  });
  it("asks before discarding unsaved navigation", async () => {
    const user = userEvent.setup();
    view(<CreateQuestionRoute />);
    await user.type(
      screen.getByLabelText("Question content (required)"),
      "Unsaved question",
    );
    await user.click(screen.getAllByRole("link", { name: "Cancel" })[0]);
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});
