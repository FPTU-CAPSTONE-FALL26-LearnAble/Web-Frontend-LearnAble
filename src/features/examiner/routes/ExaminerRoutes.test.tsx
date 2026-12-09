import { subjectSnapshot, paperSnapshot } from "@/features/examiner/workflow/draftConcurrency";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiFailure } from "@/api/client";
import { useOperationProgress } from "@/features/examiner/workflow/operationProgress";
import { MemoryRouter, Route, Routes } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import {
  ExamBankRoute,
  ExamOperationsRoute,
  ExamSetupRoute,
  QuestionSelectionRoute,
  RoomMonitoringRoute,
  ScheduleDetailsRoute,
} from "./ExaminerRoutes";

const api = vi.hoisted(() => ({
  getQuestions: vi.fn(),
  getQuestion: vi.fn(),
  getSubjects: vi.fn(),
  getTopics: vi.fn(),
  getSemesters: vi.fn(),
}));
const examApi = vi.hoisted(() => ({
  getExamPaperBank: vi.fn(),
  deleteExamPaper: vi.fn(),
  getMySealedPapers: vi.fn<() => Promise<Partial<import("@/api/exams").SealedPaper>[]>>(async () => []),
  getExamRooms: vi.fn(),
  getExamSchedules: vi.fn(),
  getShiftPaperSelection: vi.fn(async () => null),
  publishExamPaper: vi.fn(),
  getExamPaperPreview: vi.fn(),
  getExamPaper: vi.fn(),
  getExamPaperScenarioAudio: vi.fn(),
  retryExamPaperScenarioAudio: vi.fn(),
  getExamSubject: vi.fn(),
  getExamTypes: vi.fn(),
  getExamSubjects: vi.fn(),
  createExamSubject: vi.fn(),
  createExamPaper: vi.fn(),
  getSealedExamPapers: vi.fn(),
  getSealedExamPaper: vi.fn(),
  getAvailableExamQuestions: vi.fn(),
  setExamPaperQuestions: vi.fn(),
  updateExamSubject: vi.fn(),
  updateExamPaper: vi.fn(),
  createExamShift: vi.fn(),
  createSharedExamShift: vi.fn(),
  selectShiftPaper: vi.fn(),
  previewSharedExamShift: vi.fn(),
  updateSharedExamShift: vi.fn(),
  getSharedExamShift: vi.fn(),
  getExamSchedule: vi.fn(),
  createExamSchedule: vi.fn(),
  cancelExamShift: vi.fn(),
  cancelExamSchedule: vi.fn(),
}));
const adminApi = vi.hoisted(() => ({ getRoomSeats: vi.fn<(roomId: string) => Promise<Array<{ seatId: string; isAvailable: boolean }>>>(async () => []) }));
const invigilationApi = vi.hoisted(() => ({
  getInvigilationPeriods: vi.fn(),
  getInvigilationPeriod: vi.fn(),
}));
const lecturerApi = vi.hoisted(() => ({
  validateQuestionImport: vi.fn(),
  importQuestions: vi.fn(),
  queueMissingSubjectAudioGeneration: vi.fn(),
  queueQuestionAudioGeneration: vi.fn(),
  generateLocalQuestionAudio: vi.fn(),
  getQuestionAudioGeneration: vi.fn(),
  setQuestionStatus: vi.fn(),
  downloadQuestionImportTemplate: vi.fn(),
}));

vi.mock("@/api/catalog", () => api);
vi.mock("@/api/exams", () => examApi);
vi.mock("@/api/invigilation", () => invigilationApi);
vi.mock("@/api/lecturer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/lecturer")>()),
  ...lecturerApi,
}));
vi.mock("@/api/admin", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/admin")>()),
  getRoomSeats: adminApi.getRoomSeats,
}));

vi.mock("@/shared/a11y/useRouteAnnouncer", () => ({
  useRouteAnnouncer: vi.fn(),
}));

describe("Examiner routes", () => {
  const scheduleIdentity = { subjectId: "subject-1", semesterId: "semester-1", examTypeId: "type-1", passScore: 5 };
  const schedulePaper = { ...scheduleIdentity, versionId: "version-1", versionNumber: 1 };
  async function chooseScheduleScope() {
    fireEvent.click(screen.getByRole("combobox", { name: "Semester" }));
    fireEvent.click(await screen.findByRole("option", { name: /Fall 2026/ }));
    fireEvent.click(screen.getByRole("combobox", { name: "Exam type" }));
    fireEvent.click(await screen.findByRole("option", { name: /Final Exam/ }));
  }
  const page = <T,>(items: T[]) => ({
    items,
    pageNumber: 1,
    pageSize: 10,
    totalCount: items.length,
    totalPages: 1,
    hasPreviousPage: false,
    hasNextPage: false,
  });
  const question = {
    questionId: "q-live-1",
    examTypeId: "type-1",
    topicId: "topic-1",
    createdBy: "lecturer-1",
    content: "Which process is iterative?",
    questionType: "Single",
    difficulty: "Medium",
    defaultScore: 0.25,
    status: "Active",
    createdAt: "2026-09-18T00:00:00Z",
    options: [
      { optionId: "o1", content: "Agile", isCorrect: true, displayOrder: 1 },
    ],
  };

  beforeEach(() => {
    examApi.deleteExamPaper.mockReset();
    Element.prototype.scrollIntoView = vi.fn();
    Element.prototype.hasPointerCapture = vi.fn(() => false);
    Element.prototype.setPointerCapture = vi.fn();
    Element.prototype.releasePointerCapture = vi.fn();
    sessionStorage.clear();
    localStorage.removeItem("learnable.exam-paper-bank.filters-hidden");
    invigilationApi.getInvigilationPeriods.mockResolvedValue(page([{ periodId: "period-1", name: "Fall invigilation", status: "Open" }]));
    invigilationApi.getInvigilationPeriod.mockResolvedValue({ period: { periodId: "period-1", name: "Fall invigilation", status: "Open" }, slots: [{ slotId: "slot-1", periodId: "period-1", name: "Morning", startsAt: "2026-11-08T09:00", endsAt: "2026-11-08T11:00", revision: "revision-1" }], selectedSlotIds: [] });
    api.getQuestions.mockResolvedValue(page([question]));
    api.getQuestion.mockResolvedValue(question);
    examApi.getExamPaper.mockResolvedValue({ examPaperId: "paper-1", scenario: null });
    examApi.getExamPaperScenarioAudio.mockResolvedValue({ status: "Pending", errorCode: null, audio: null });
    examApi.retryExamPaperScenarioAudio.mockResolvedValue({ status: "Pending", errorCode: null, audio: null });
    lecturerApi.setQuestionStatus.mockResolvedValue(undefined);
    api.getSubjects.mockResolvedValue(
      page([
        {
          subjectId: "subject-1",
          universityId: "university-1",
          subjectCode: "SWE201",
          subjectNameEn: "Software Engineering",
        },
      ]),
    );
    api.getTopics.mockResolvedValue(
      page([
        {
          topicId: "topic-1",
          subjectId: "subject-1",
          topicName: "Process models",
        },
      ]),
    );
    api.getSemesters.mockResolvedValue(
      page([
        {
          semesterId: "semester-1",
          universityId: "university-1",
          semesterCode: "FA26",
          semesterName: "Fall 2026",
          academicYear: "2026",
          startDate: "2026-09-01",
          endDate: "2026-12-31",
          status: "Ongoing",
        },
      ]),
    );
    examApi.getExamPaperBank.mockResolvedValue([
      {
        examPaperId: "paper-1",
        examSubjectId: "exam-subject-1",
        paperCode: "PRF192-FE-01",
        name: "C Programming Practical Test",
        version: 1,
        status: "Draft",
        createdAt: "2026-10-26T00:00:00Z",
        totalScore: 10,
        questions: [],
        eTag: "etag-1",
        examSubject: { name: "PRF192", status: "Ready", durationMinutes: 90 },
      },
      {
        examPaperId: "paper-2",
        examSubjectId: "exam-subject-2",
        paperCode: "SWE201-FE-01",
        name: "Software Engineering Foundations",
        version: 1,
        status: "Published",
        createdAt: "2026-10-26T00:00:00Z",
        totalScore: 10,
        questions: [],
        examSubject: { name: "SWE201", status: "Ready", durationMinutes: 90 },
      },
    ]);
    examApi.getExamRooms.mockResolvedValue(page([
      { examRoomId: "room-1", universityId: "university-1", roomCode: "A302", name: "Lab Alpha 302", building: "Alpha", floor: 3, capacity: 35, isActive: true },
      { examRoomId: "room-2", universityId: "university-1", roomCode: "B204", name: "Lab Beta 204", building: "Beta", floor: 2, capacity: 30, isActive: true },
    ]));
    examApi.getExamSchedules.mockResolvedValue(page([{ examScheduleId: "schedule-1", examSubjectId: "exam-subject-1", examName: "SWE201 Final", examShiftId: "shift-1", examRoomId: "room-1", roomName: "Lab Alpha 302", startsAt: "2026-10-26T13:30:00Z", endsAt: "2026-10-26T15:30:00Z", entryOpensAt: "2026-10-26T13:00:00Z", entryClosesAt: "2026-10-26T14:00:00Z", status: "Open" }]));
    examApi.getExamTypes.mockResolvedValue([{ examTypeId: "type-1", code: "FINAL", name: "Final Exam", isActive: true }]);
    examApi.getExamSubjects.mockResolvedValue(page([{ ...scheduleIdentity, examSubjectId: "exam-subject-1", name: "SWE201 Final", status: "Ready", durationMinutes: 90 }]));
    examApi.getExamSubject.mockResolvedValue({ ...scheduleIdentity, examSubjectId: "exam-subject-1", name: "SWE201 Final", status: "Ready", durationMinutes: 90 });
    examApi.getSealedExamPapers.mockResolvedValue([{ ...schedulePaper, examSubjectId: "exam-subject-1", name: "SWE201 Final Paper 1", durationMinutes: 90, publishedToPoolAt: "2026-11-01T00:00:00Z", status: "Available" }]);
    examApi.getSealedExamPaper.mockResolvedValue({ ...schedulePaper, examSubjectId: "exam-subject-1", name: "SWE201 Final Paper 1", durationMinutes: 90 });
    examApi.previewSharedExamShift.mockResolvedValue([]);
    examApi.getAvailableExamQuestions.mockResolvedValue(page([{ ...question, eligible: true, reasons: [], examTypeId: "type-1" }]));
    examApi.setExamPaperQuestions.mockResolvedValue({ questions: [{ questionId: question.questionId }], totalScore: 0.25, eTag: "etag-2" });
    examApi.createExamShift.mockImplementation(async ({ examRoomId }: { examRoomId: string }) => ({ examShiftId: `shift-${examRoomId}` }));
    examApi.createExamSchedule.mockImplementation(async ({ examShiftId }: { examShiftId: string }) => ({ examScheduleId: `schedule-${examShiftId}` }));
    examApi.cancelExamShift.mockResolvedValue(undefined);
    examApi.cancelExamSchedule.mockResolvedValue(undefined);
    lecturerApi.validateQuestionImport.mockResolvedValue({
      templateVersion: 3,
      fileSha256: "file-hash",
      subjectId: "subject-1",
      totalRows: 2,
      validRows: 2,
      invalidRows: 0,
      canImport: true,
      requiresWarningAcknowledgement: false,
      rows: [],
      errors: [],
      warnings: [],
      warningFingerprint: "warning-hash",
      paperRevision: 1,
    });
    lecturerApi.importQuestions.mockResolvedValue({ subjectId: "subject-1", importedQuestions: 2, importedOptions: 8, status: "Draft", items: [] });
    lecturerApi.queueMissingSubjectAudioGeneration.mockResolvedValue({ requeued: 0, queued: 10 });
    lecturerApi.queueQuestionAudioGeneration.mockResolvedValue({ requeued: 0, queued: 1 });
    lecturerApi.generateLocalQuestionAudio.mockResolvedValue([]);
  });

  function renderRoute(node: React.ReactNode, entries = ["/"]) {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    return render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={entries}>{node}</MemoryRouter>
      </QueryClientProvider>,
    );
  }

  it.each(["Official", "Practice"])("deletes an unused %s draft and refreshes the list", async purpose => {
    const [paper] = await examApi.getExamPaperBank();
    const draft = { ...paper, name: "Disposable test draft", status: "Draft", eTag: '"paper-current"', examSubject: { ...paper.examSubject, purpose, requiresSealing: purpose === "Official" } };
    let deleted = false;
    examApi.getExamPaperBank.mockImplementation(async () => deleted ? [] : [draft]);
    examApi.deleteExamPaper.mockImplementation(async () => { deleted = true; });
    renderRoute(<ExamBankRoute />);
    fireEvent.click(await screen.findByRole("button", { name: /^Delete$/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Delete draft$/ }));
    await waitFor(() => expect(screen.queryByText("Disposable test draft")).not.toBeInTheDocument());
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(examApi.deleteExamPaper).toHaveBeenCalledWith(draft.examPaperId, '"paper-current"');
  });

  it("keeps a refused draft deletion open and shows the BE dependency reason", async () => {
    const [paper] = await examApi.getExamPaperBank();
    examApi.getExamPaperBank.mockResolvedValue([{ ...paper, name: "Unused draft", status: "Draft", eTag: '"paper-r1"', examSubject: { ...paper.examSubject, requiresSealing: true } }]);
    examApi.deleteExamPaper.mockRejectedValue(new ApiFailure({ kind: "server", status: 409 }, "This paper is linked to an exam schedule."));
    renderRoute(<ExamBankRoute />);
    fireEvent.click(await screen.findByRole("button", { name: /^Delete$/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Delete draft$/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("This paper is linked to an exam schedule.");
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(screen.getByText("Unused draft")).toBeInTheDocument();
  });

  it("requires a revision refresh before retrying a stale draft deletion", async () => {
    const [paper] = await examApi.getExamPaperBank();
    const draft = { ...paper, name: "Stale draft", status: "Draft", eTag: '"paper-r1"', examSubject: { ...paper.examSubject, requiresSealing: false } };
    examApi.getExamPaperBank.mockResolvedValue([draft]);
    examApi.deleteExamPaper.mockRejectedValueOnce(new ApiFailure({ kind: "server", status: 412 }, "Resource changed. Reload and retry.")).mockResolvedValueOnce(undefined);
    renderRoute(<ExamBankRoute />);
    fireEvent.click(await screen.findByRole("button", { name: /^Delete$/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Delete draft$/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Resource changed");
    expect(screen.getByRole("button", { name: /^Delete draft$/ })).toBeDisabled();
    examApi.getExamPaperBank.mockResolvedValue([{ ...draft, eTag: '"paper-r2"' }]);
    fireEvent.click(screen.getByRole("button", { name: "Refresh paper" }));
    await waitFor(() => expect(screen.getByRole("button", { name: /^Delete draft$/ })).toBeEnabled());
    expect(examApi.deleteExamPaper).toHaveBeenCalledTimes(1);
    examApi.getExamPaperBank.mockResolvedValue([]);
    fireEvent.click(screen.getByRole("button", { name: /^Delete draft$/ }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(examApi.deleteExamPaper).toHaveBeenLastCalledWith(draft.examPaperId, '"paper-r2"');
  });

  it("separates Practice drafts and published papers from official papers", async () => {
    const [paper] = await examApi.getExamPaperBank();
    examApi.getExamPaperBank.mockResolvedValue([
      { ...paper, examPaperId: "practice-draft", name: "Practice draft paper", status: "Draft", examSubject: { ...paper.examSubject, purpose: "Practice", requiresSealing: false } },
      { ...paper, examPaperId: "practice-published", name: "Practice published paper", status: "Published", examSubject: { ...paper.examSubject, purpose: "Practice", requiresSealing: false } },
      { ...paper, examPaperId: "official", name: "Official-only paper", examSubject: { ...paper.examSubject, purpose: "Official" } },
    ]);
    renderRoute(<ExamBankRoute purpose="Practice" />);
    expect(await screen.findByText("Practice draft paper")).toBeInTheDocument();
    expect(screen.getByText("Practice published paper")).toBeInTheDocument();
    expect(screen.queryByText("Official-only paper")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Practice Papers" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Create Practice paper" })).toHaveAttribute("href", expect.stringContaining("purpose=practice"));
  });

  it("shows the exact sealed version as handed over even when the draft list is stale", async () => {
    const packages = [{ paperId: "paper-1", versionId: "version-1", versionNumber: 1, questionCount: 5, sealedAt: "2026-12-06T10:35:00Z", publishedToPoolAt: "2026-12-06T10:36:00Z" }];
    const existing = await examApi.getExamPaperBank();
    examApi.getExamPaperBank.mockResolvedValue([{ ...existing[0], status: "Draft", questions: [], examSubject: { ...existing[0].examSubject, requiresSealing: true } }]);
    examApi.getMySealedPapers.mockResolvedValueOnce(packages);
    renderRoute(<ExamBankRoute />, ["/lecturer/exam-papers"]);
    const title = await screen.findByText("C Programming Practical Test");
    const article = title.closest("article")!;
    await within(article).findByRole("link", { name: "View sealed package" });
    expect(within(article).getAllByText("Handed over").length).toBeGreaterThan(0);
    expect(within(article).getByText("5")).toBeInTheDocument();
    expect(within(article).queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(within(article).queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
    expect(within(article).queryByRole("link", { name: "Seal package" })).not.toBeInTheDocument();
  });

  it("loads and filters the exam bank from the backend", async () => {
    renderRoute(<ExamBankRoute />);
    expect(await screen.findByText("C Programming Practical Test")).toBeInTheDocument();
    fireEvent.change(
      screen.getByPlaceholderText("Search by code, subject, or title"),
      { target: { value: "PRF192" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(screen.getByText("C Programming Practical Test")).toBeInTheDocument();
    expect(
      screen.queryByText("Software Engineering Foundations"),
    ).not.toBeInTheDocument();
  });

  it("collapses paper filters with all defaults visible and preserves the display controls", async () => {
    renderRoute(<ExamBankRoute />);
    await screen.findByText("C Programming Practical Test");
    fireEvent.click(screen.getByRole("button", { name: "Hide filters" }));
    const summary = screen.getByRole("list", { name: "Active filters" });
    expect(summary).toHaveTextContent("Subject: All subjects");
    expect(summary).toHaveTextContent("Exam type: All exam types");
    expect(summary).toHaveTextContent("Semester: All semesters");
    expect(summary).toHaveTextContent("Status: All statuses");
    expect(screen.getByRole("button", { name: "Show filters" })).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(screen.getByRole("button", { name: "List view" }));
    expect(screen.getByRole("button", { name: "List view" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Show filters" }));
    expect(screen.getByRole("combobox", { name: "Subject" })).toBeVisible();
  });

  it("combines subject and status paper filters and restores the full bank on reset", async () => {
    const papers = await examApi.getExamPaperBank();
    examApi.getExamPaperBank.mockResolvedValue(papers.map((paper: { examSubject: object }) => ({ ...paper, examSubject: { ...paper.examSubject, subjectId: "subject-1", examTypeId: "type-1", semesterId: "semester-1" } })));
    renderRoute(<ExamBankRoute />);
    await screen.findByText("C Programming Practical Test");
    fireEvent.click(screen.getByRole("combobox", { name: "Subject" }));
    fireEvent.click(screen.getByRole("option", { name: "SWE201 · Software Engineering" }));
    fireEvent.click(screen.getByRole("combobox", { name: "Status" }));
    fireEvent.click(screen.getByRole("option", { name: "Published" }));
    expect(screen.queryByText("C Programming Practical Test")).not.toBeInTheDocument();
    expect(screen.getByText("Software Engineering Foundations")).toBeInTheDocument();
    expect(screen.getByText("1 matching exam papers")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Hide filters/ }));
    expect(screen.getByRole("list", { name: "Active filters" })).toHaveTextContent("Status: Published");
    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(screen.getByText("C Programming Practical Test")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Active filters" })).toHaveTextContent("Status: All statuses");
  });

  it("keeps the examiner paper bank read-only", async () => {
    renderRoute(<ExamBankRoute />, ["/examiner/exams"]);
    expect(await screen.findByRole("heading", { name: "Received Exam Papers" })).toBeInTheDocument();
    expect(screen.getByText(/Paper content is read-only for examiners/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Create exam paper" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Use in schedule" }).length).toBeGreaterThan(0);
  });

  it("loads eligible questions and stores a scored selection", async () => {
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ examPaperId: "paper-1", paperETag: "etag-1", examTypeId: "type-1", selectedQuestions: [] }));
    renderRoute(<QuestionSelectionRoute />);
    expect(
      await screen.findByText("Which process is iterative?", { exact: false }),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("Search by content or question ID"), {
      target: { value: "iterative" },
    });
    fireEvent.click(screen.getByRole("checkbox"));
    expect(
      JSON.parse(
        sessionStorage.getItem("learnable:examiner:exam-preparation-v2") ?? "{}",
      ),
    ).toEqual(expect.objectContaining({ selectedQuestions: [{ questionId: "q-live-1", maxScore: 0.25 }] }));
    expect(examApi.getAvailableExamQuestions).toHaveBeenCalledWith("paper-1", {
      EligibleOnly: false,
      PageNumber: 1,
      PageSize: 100,
    });
  });

  it("shows a server failure instead of an empty question bank and supports retry", async () => {
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ examPaperId: "paper-1", examTypeId: "type-1", subjectId: "subject-1", selectedQuestions: [] }));
    examApi.getAvailableExamQuestions.mockRejectedValueOnce(new ApiFailure({ kind: "server", status: 500 }, "Unable to inspect question audio. Trace: test-123"));
    renderRoute(<QuestionSelectionRoute />);
    expect(await screen.findByText("Questions could not be loaded.")).toBeInTheDocument();
    expect(screen.getByText("Unable to inspect question audio. Trace: test-123")).toBeInTheDocument();
    expect(screen.queryByText("No questions are available for this paper.")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry questions" }));
    expect(await screen.findByText("Which process is iterative?", { exact: false })).toBeInTheDocument();
    expect(screen.queryByText("Questions could not be loaded.")).not.toBeInTheDocument();
  });

  it("imports an Excel question list without leaving the paper builder", async () => {
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ examPaperId: "paper-1", paperETag: "etag-1", examTypeId: "type-1", subjectId: "subject-1", selectedQuestions: [] }));
    lecturerApi.importQuestions.mockResolvedValueOnce({ subjectId: "subject-1", importedQuestions: 2, importedOptions: 8, status: "Draft", items: [{ questionId: "imported-1", excelRowNumber: 2, optionCount: 4 }, { questionId: "imported-2", excelRowNumber: 3, optionCount: 4 }] });
    renderRoute(<QuestionSelectionRoute />);
    await screen.findByText("Which process is iterative?", { exact: false });

    fireEvent.click(screen.getByRole("button", { name: "Import Excel" }));
    const dialog = await screen.findByRole("dialog", { name: "Import questions for this paper" });
    expect(within(dialog).queryByText(/Validate a LearnAble workbook/)).not.toBeInTheDocument();
    expect(within(dialog).getByRole("heading", { name: "Import questions for this paper" })).toHaveClass("text-2xl", "text-primary");
    const download = within(dialog).getByRole("button", { name: "Download selected template" });
    expect(download).toBeDisabled();
    await userEvent.setup().click(within(dialog).getByRole("combobox", { name: "Question template" }));
    for (const name of ["Single, Multiple & Essay", "Coding", "PlantUML (SWR)"]) {
      expect(screen.getByRole("option", { name })).toBeInTheDocument();
    }
    await userEvent.setup().click(screen.getByRole("option", { name: "Coding" }));
    expect(download).toBeEnabled();
    expect(lecturerApi.downloadQuestionImportTemplate).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText("Choose question workbook"), {
      target: { files: [new File(["questions"], "SWE201-questions.xlsx")] },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Validate workbook" }));

    expect(await within(dialog).findByText("2 of 2 rows are valid.")).toBeInTheDocument();
    expect(lecturerApi.validateQuestionImport).toHaveBeenCalledWith("subject-1", expect.objectContaining({ name: "SWE201-questions.xlsx" }), "paper-1");
    fireEvent.click(within(dialog).getByRole("button", { name: "Import draft questions" }));

    await waitFor(() => expect(lecturerApi.importQuestions).toHaveBeenCalledWith(
      "subject-1",
      expect.objectContaining({ name: "SWE201-questions.xlsx" }),
      expect.objectContaining({ fileSha256: "file-hash" }),
      false,
      "paper-1",
    ));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Import questions for this paper" })).not.toBeInTheDocument());
    expect(lecturerApi.generateLocalQuestionAudio).toHaveBeenCalledWith("imported-1", { includeOptions: true, force: false, language: "vi" });
    expect(lecturerApi.generateLocalQuestionAudio).toHaveBeenCalledWith("imported-2", { includeOptions: true, force: false, language: "vi" });
    expect(lecturerApi.queueQuestionAudioGeneration).not.toHaveBeenCalled();
    expect(lecturerApi.queueMissingSubjectAudioGeneration).not.toHaveBeenCalled();
    expect(examApi.getAvailableExamQuestions.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("filters the latest imported Draft questions and requests audio only for those questions", async () => {
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ examPaperId: "paper-1", paperETag: "etag-1", examTypeId: "type-1", subjectId: "subject-1", selectedQuestions: [] }));
    lecturerApi.importQuestions.mockResolvedValueOnce({ subjectId: "subject-1", importedQuestions: 1, importedOptions: 0, status: "Draft", items: [{ questionId: "imported-1", excelRowNumber: 2, optionCount: 0 }] });
    api.getQuestion.mockResolvedValueOnce({ ...question, questionId: "imported-1", content: "Draw a use case diagram", questionType: "Essay", answerFormat: "PlantUml", status: "Draft" });
    lecturerApi.getQuestionAudioGeneration.mockResolvedValue({ questionId: "imported-1", totalSegments: 2, ready: 1, workerEnabled: true, segments: [{ questionId: "imported-1", optionId: null, generationStatus: "Ready", hasAudio: true, attemptCount: 1 }, { questionId: "imported-1", optionId: null, generationStatus: "Processing", hasAudio: false, attemptCount: 1 }] });
    renderRoute(<QuestionSelectionRoute />);
    await screen.findByText("Which process is iterative?", { exact: false });
    fireEvent.click(screen.getByRole("button", { name: "Import Excel" }));
    const dialog = await screen.findByRole("dialog", { name: "Import questions for this paper" });
    fireEvent.change(within(dialog).getByLabelText("Choose question workbook"), { target: { files: [new File(["questions"], "questions.xlsx")] } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Validate workbook" }));
    fireEvent.click(await within(dialog).findByRole("button", { name: "Import draft questions" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Import questions for this paper" })).not.toBeInTheDocument());
    expect(screen.getByRole("combobox", { name: "Filter by import" })).toHaveTextContent("Just imported (1)");
    expect(await screen.findByText("Draw a use case diagram")).toBeInTheDocument();
    expect(within(screen.getByRole("article")).getByText("Diagram (PlantUML)")).toBeInTheDocument();
    expect(screen.queryByText("Which process is iterative?", { exact: false })).not.toBeInTheDocument();
    expect(screen.getByText("1 shown · 0 eligible")).toBeInTheDocument();
    expect(await screen.findByText("Audio: Generating · 1/2 segments")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Imported question audio ready" })).toHaveAttribute("aria-valuenow", "0");
    expect(screen.getByText("Audio: 0/1 ready · 1 generating")).toBeInTheDocument();
    expect(sessionStorage.getItem("learnable:paper:paper-1:recent-import")).toBe('["imported-1"]');
    lecturerApi.generateLocalQuestionAudio.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Create audio for imported questions" }));
    await waitFor(() => expect(lecturerApi.generateLocalQuestionAudio).toHaveBeenCalledExactlyOnceWith("imported-1", { includeOptions: true, force: false, language: "vi" }));
  });

  it.each(["Missing", "Failed", "Cancelled"])("creates question and scenario audio together when the scenario is %s", async (status) => {
    examApi.retryExamPaperScenarioAudio.mockClear();
    examApi.getExamPaperScenarioAudio.mockClear();
    lecturerApi.generateLocalQuestionAudio.mockClear();
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ examPaperId: "paper-1", subjectId: "subject-1", examTypeId: "type-1", selectedQuestions: [] }));
    sessionStorage.setItem("learnable:paper:paper-1:recent-import", JSON.stringify(["imported-1"]));
    examApi.getExamPaper.mockResolvedValue({ examPaperId: "paper-1", scenario: "Equipment rental scenario" });
    examApi.getExamPaperScenarioAudio.mockResolvedValue({ status, errorCode: null, audio: null });
    lecturerApi.getQuestionAudioGeneration.mockResolvedValue({ questionId: "imported-1", totalSegments: 1, ready: 0, workerEnabled: true, segments: [{ questionId: "imported-1", optionId: null, generationStatus: "Pending", hasAudio: false, attemptCount: 0 }] });
    api.getQuestion.mockResolvedValue({ ...question, questionId: "imported-1" });
    renderRoute(<QuestionSelectionRoute />);
    await screen.findByText("Equipment rental scenario");
    await userEvent.setup().click(screen.getByRole("combobox", { name: "Filter by import" }));
    await userEvent.setup().click(screen.getByRole("option", { name: "Just imported (1)" }));
    fireEvent.click(screen.getByRole("button", { name: "Create audio for imported questions and scenario" }));
    await waitFor(() => expect(examApi.retryExamPaperScenarioAudio).toHaveBeenCalledExactlyOnceWith("paper-1", { language: "vi" }));
    expect(lecturerApi.generateLocalQuestionAudio).toHaveBeenCalledWith("imported-1", { includeOptions: true, force: false, language: "vi" });
    expect(await screen.findByText("Queued")).toBeInTheDocument();
  });

  it.each(["Pending", "Processing", "Ready"])("does not regenerate scenario audio that is already %s", async (status) => {
    examApi.retryExamPaperScenarioAudio.mockClear();
    examApi.getExamPaperScenarioAudio.mockClear();
    lecturerApi.generateLocalQuestionAudio.mockClear();
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ examPaperId: "paper-1", subjectId: "subject-1", examTypeId: "type-1", selectedQuestions: [] }));
    sessionStorage.setItem("learnable:paper:paper-1:recent-import", JSON.stringify(["imported-1"]));
    examApi.getExamPaper.mockResolvedValue({ examPaperId: "paper-1", scenario: "Equipment rental scenario" });
    examApi.getExamPaperScenarioAudio.mockResolvedValue({ status, errorCode: null, audio: null });
    lecturerApi.getQuestionAudioGeneration.mockResolvedValue({ questionId: "imported-1", totalSegments: 1, ready: 0, workerEnabled: true, segments: [{ questionId: "imported-1", optionId: null, generationStatus: "Pending", hasAudio: false, attemptCount: 0 }] });
    api.getQuestion.mockResolvedValue({ ...question, questionId: "imported-1" });
    renderRoute(<QuestionSelectionRoute />);
    await screen.findByText("Equipment rental scenario");
    await userEvent.setup().click(screen.getByRole("combobox", { name: "Filter by import" }));
    await userEvent.setup().click(screen.getByRole("option", { name: "Just imported (1)" }));
    fireEvent.click(screen.getByRole("button", { name: "Create audio for imported questions and scenario" }));
    await waitFor(() => expect(examApi.getExamPaperScenarioAudio.mock.calls.length).toBeGreaterThanOrEqual(2));
    expect(lecturerApi.generateLocalQuestionAudio).toHaveBeenCalledWith("imported-1", { includeOptions: true, force: false, language: "vi" });
    expect(examApi.retryExamPaperScenarioAudio).not.toHaveBeenCalled();
  });

  it("can create missing scenario audio after every imported question is ready", async () => {
    examApi.retryExamPaperScenarioAudio.mockClear();
    examApi.getExamPaperScenarioAudio.mockClear();
    lecturerApi.generateLocalQuestionAudio.mockClear();
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ examPaperId: "paper-1", subjectId: "subject-1", examTypeId: "type-1", selectedQuestions: [] }));
    sessionStorage.setItem("learnable:paper:paper-1:recent-import", JSON.stringify(["imported-1"]));
    examApi.getExamPaper.mockResolvedValue({ examPaperId: "paper-1", scenario: "Equipment rental scenario" });
    examApi.getExamPaperScenarioAudio.mockResolvedValue({ status: "Missing", errorCode: null, audio: null });
    lecturerApi.getQuestionAudioGeneration.mockResolvedValue({ questionId: "imported-1", totalSegments: 1, ready: 1, workerEnabled: true, segments: [{ questionId: "imported-1", optionId: null, generationStatus: "Ready", hasAudio: true, attemptCount: 1 }] });
    api.getQuestion.mockResolvedValue({ ...question, questionId: "imported-1" });
    renderRoute(<QuestionSelectionRoute />);
    await screen.findByText("Equipment rental scenario");
    await userEvent.setup().click(screen.getByRole("combobox", { name: "Filter by import" }));
    await userEvent.setup().click(screen.getByRole("option", { name: "Just imported (1)" }));
    await screen.findByText("Audio: 1/1 ready");
    const button=screen.getByRole("button", { name: "Create audio for imported questions and scenario" });
    expect(button).toBeEnabled();
    fireEvent.click(button);
    await waitFor(() => expect(examApi.retryExamPaperScenarioAudio).toHaveBeenCalledWith("paper-1", { language: "vi" }));
    expect(lecturerApi.generateLocalQuestionAudio).not.toHaveBeenCalled();
  });

  it("shows the shared scenario audio job separately and lets the lecturer retry a failed job", async () => {
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ examPaperId: "paper-1", examTypeId: "type-1", subjectId: "subject-1", selectedQuestions: [] }));
    examApi.getExamPaper.mockResolvedValue({ examPaperId: "paper-1", scenario: "Security guard service management" });
    examApi.getExamPaperScenarioAudio.mockResolvedValue({ status: "Failed", errorCode: "TTS_OR_STORAGE_FAILED", audio: null });
    renderRoute(<QuestionSelectionRoute />);
    const scenario = await screen.findByRole("region", { name: "Shared scenario" });
    expect(within(scenario).getByText("Security guard service management")).toBeInTheDocument();
    const expand = within(scenario).getByRole("button", { name: "Expand" });
    expect(expand).toHaveAttribute("aria-expanded", "false");
    expect(within(scenario).getByText("Security guard service management")).toHaveClass("max-h-40");
    fireEvent.click(expand);
    expect(within(scenario).getByRole("button", { name: "Collapse" })).toHaveAttribute("aria-expanded", "true");
    expect(within(scenario).getByText("Security guard service management")).not.toHaveClass("max-h-40");
    expect(screen.getByText("Failed")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /voice ID/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Scenario audio language" })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Audio language" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Regenerate scenario audio" }));
    await waitFor(() => expect(examApi.retryExamPaperScenarioAudio).toHaveBeenCalledWith("paper-1", { language: "vi" }));
    expect(await screen.findByText("Queued")).toBeInTheDocument();
    examApi.retryExamPaperScenarioAudio.mockClear();
    expect(screen.getByRole("button", { name: "Regenerate scenario audio" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Refresh scenario audio status" }));
    expect(examApi.retryExamPaperScenarioAudio).not.toHaveBeenCalled();
  });

  it("shows an agent-claimed scenario as generating and refreshes it to ready", async () => {
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ examPaperId: "paper-1", selectedQuestions: [] }));
    examApi.getExamPaper.mockResolvedValue({ examPaperId: "paper-1", scenario: "Scenario being narrated" });
    examApi.getExamPaperScenarioAudio.mockResolvedValue({ status: "Processing", jobId: "job-123", audio: null });
    renderRoute(<QuestionSelectionRoute />);
    expect(await screen.findByText(/Agent is generating audio/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Regenerate scenario audio" })).toBeDisabled();
    examApi.getExamPaperScenarioAudio.mockResolvedValue({ status: "Ready", audio: { url: "https://audio.example/scenario.wav" } });
    fireEvent.click(screen.getByRole("button", { name: "Refresh scenario audio status" }));
    expect(await screen.findByText("Audio is ready.")).toBeInTheDocument();
    expect(screen.getByLabelText("Shared scenario audio")).toHaveAttribute("src", "https://audio.example/scenario.wav");
    expect(screen.getByRole("button", { name: "Regenerate scenario audio" })).toBeEnabled();
  });

  it("shows the scenario and explains when completed question audio has not passed backend readiness", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    try {
      sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ examPaperId: "paper-1", examTypeId: "type-1", subjectId: "subject-1", selectedQuestions: [] }));
      sessionStorage.setItem("learnable:paper:paper-1:recent-import", JSON.stringify(["imported-1"]));
      examApi.getExamPaper.mockResolvedValue({ examPaperId: "paper-1", scenario: "Security guard service management" });
      examApi.getAvailableExamQuestions.mockResolvedValue(page([{ ...question, questionId: "imported-1", eligible: false, reasons: ["Question needs audio."], examTypeId: "type-1" }]));
      api.getQuestion.mockResolvedValue({ ...question, questionId: "imported-1" });
      lecturerApi.getQuestionAudioGeneration.mockResolvedValue({ questionId: "imported-1", totalSegments: 1, ready: 1, workerEnabled: false, segments: [{ questionId: "imported-1", optionId: null, generationStatus: "Ready", hasAudio: true, attemptCount: 1 }] });
      renderRoute(<QuestionSelectionRoute />);
      expect(await screen.findByText("Security guard service management")).toBeInTheDocument();
      expect(await screen.findByText(/Waiting for agent/)).toBeInTheDocument();
      await userEvent.setup().click(screen.getByRole("combobox", { name: "Filter by import" }));
      await userEvent.setup().click(screen.getByRole("option", { name: "Just imported (1)" }));
      expect(await screen.findByText("Audio job is ready, but the question bank still reports no attached audio.")).toBeInTheDocument();
      expect(examApi.getAvailableExamQuestions.mock.calls.length).toBeGreaterThanOrEqual(2);
      await userEvent.setup().click(screen.getByRole("combobox", { name: "Filter by import" }));
      await userEvent.setup().click(screen.getByRole("option", { name: "All questions" }));
      const checkedBefore = examApi.getAvailableExamQuestions.mock.calls.length;
      examApi.getAvailableExamQuestions.mockResolvedValue(page([{ ...question, questionId: "imported-1", eligible: true, reasons: [], examTypeId: "type-1" }]));
      expect(screen.queryByRole("button", { name: "Refresh question eligibility" })).not.toBeInTheDocument();
      await act(async () => { vi.advanceTimersByTime(10_000); });
      await waitFor(() => expect(examApi.getAvailableExamQuestions.mock.calls.length).toBeGreaterThan(checkedBefore));
      expect(await screen.findByText("Eligible")).toBeInTheDocument();
      expect(screen.queryByText("Audio job is ready, but the question bank still reports no attached audio.")).not.toBeInTheDocument();
    } finally { vi.useRealTimers(); }
  });

  it("lets a lecturer review imported audio and ask the backend to activate the question", async () => {
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ examPaperId: "paper-1", examTypeId: "type-1", subjectId: "subject-1", selectedQuestions: [] }));
    sessionStorage.setItem("learnable:paper:paper-1:recent-import", JSON.stringify(["imported-1"]));
    examApi.getAvailableExamQuestions.mockResolvedValue(page([{ ...question, questionId: "imported-1", eligible: false, reasons: ["Question needs audio."], examTypeId: "type-1" }]));
    api.getQuestion.mockResolvedValue({ ...question, questionId: "imported-1", status: "Draft" });
    lecturerApi.getQuestionAudioGeneration.mockResolvedValue({ questionId: "imported-1", totalSegments: 1, ready: 1, workerEnabled: false, segments: [{ questionId: "imported-1", optionId: null, generationStatus: "Ready", hasAudio: true, attemptCount: 1 }] });
    renderRoute(<QuestionSelectionRoute />);
    await userEvent.setup().click(screen.getByRole("combobox", { name: "Filter by import" }));
    await userEvent.setup().click(screen.getByRole("option", { name: "Just imported (1)" }));
    expect(await screen.findByText("Audio: Ready · 1/1 segments")).toBeInTheDocument();
    expect(screen.getByText("Awaiting activation")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar", { name: "Imported question audio ready" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create audio for imported questions" })).not.toBeInTheDocument();
    expect(screen.getByText("Audio is ready. Select this question to activate it, or open Preview to review it first.")).toBeInTheDocument();
    expect(screen.queryByText("Audio job is ready, but the question bank still reports no attached audio.")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Preview question/ }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(await within(dialog).findByRole("button", { name: "Activate question" }));
    await waitFor(() => expect(lecturerApi.setQuestionStatus).toHaveBeenCalledWith("imported-1", "Active"));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  async function showBulkActivation() {
    lecturerApi.setQuestionStatus.mockClear();
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ examPaperId: "paper-1", examTypeId: "type-1", subjectId: "subject-1", selectedQuestions: [] }));
    sessionStorage.setItem("learnable:paper:paper-1:recent-import", JSON.stringify(["ready-1", "ready-2", "pending-3"]));
    examApi.getAvailableExamQuestions.mockResolvedValue(page(["ready-1", "ready-2", "pending-3"].map((id) => ({ ...question, questionId: id, eligible: false, reasons: ["Question must be Active"], examTypeId: "type-1" }))));
    api.getQuestion.mockImplementation(async (id: string) => ({ ...question, questionId: id, status: "Draft" }));
    lecturerApi.getQuestionAudioGeneration.mockImplementation(async (id: string) => ({ questionId: id, totalSegments: 1, ready: id === "pending-3" ? 0 : 1, workerEnabled: true, segments: [{ questionId: id, optionId: null, generationStatus: id === "pending-3" ? "Pending" : "Ready", hasAudio: id !== "pending-3", attemptCount: 1 }] }));
    renderRoute(<QuestionSelectionRoute />);
    await userEvent.click(screen.getByRole("combobox", { name: "Filter by import" }));
    await userEvent.click(screen.getByRole("option", { name: "Just imported (3)" }));
    await screen.findByRole("button", { name: "Select all awaiting activation (2)" });
  }

  it("selects several ready Draft questions for activation without adding them to the paper", async () => {
    await showBulkActivation();
    fireEvent.click(screen.getByRole("checkbox", { name: "Select question ready-1 for activation" }));
    expect(screen.getByRole("button", { name: "Activate selected (1)" })).toBeEnabled();
    fireEvent.click(screen.getByRole("checkbox", { name: "Select question ready-2 for activation" }));
    fireEvent.click(screen.getByRole("button", { name: "Activate selected (2)" }));
    expect(await screen.findByText("2 activated · 0 failed")).toBeInTheDocument();
    expect(lecturerApi.setQuestionStatus).toHaveBeenCalledTimes(2);
    expect(lecturerApi.setQuestionStatus).toHaveBeenCalledWith("ready-1", "Active");
    expect(lecturerApi.setQuestionStatus).toHaveBeenCalledWith("ready-2", "Active");
    expect(JSON.parse(sessionStorage.getItem("learnable:examiner:exam-preparation-v2")!).selectedQuestions).toEqual([]);
  });

  it("selects all ready questions, reports partial activation and retains only failures for retry", async () => {
    await showBulkActivation();
    lecturerApi.setQuestionStatus.mockImplementation(async (id: string) => { if (id === "ready-2") throw new Error("Activation refused"); });
    fireEvent.click(screen.getByRole("button", { name: "Select all awaiting activation (2)" }));
    expect(screen.getByRole("checkbox", { name: "Select question pending-3" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Activate selected (2)" }));
    expect(await screen.findByText("1 activated · 1 failed")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Select question ready-2 for activation" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Select question ready-1 for activation" })).not.toBeChecked();
    await waitFor(() => expect(screen.getByRole("button", { name: "Activate selected (1)" })).toBeEnabled());
    lecturerApi.setQuestionStatus.mockResolvedValue(undefined);
    fireEvent.click(screen.getByRole("button", { name: "Activate selected (1)" }));
    expect(await screen.findByText("1 activated · 0 failed")).toBeInTheDocument();
    expect(lecturerApi.setQuestionStatus.mock.calls.map((call) => call[0])).toEqual(["ready-1", "ready-2", "ready-2"]);
  });

  it("shows how balanced the selected questions are by difficulty and type", async () => {
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ examPaperId: "paper-1", paperETag: "etag-1", examTypeId: "type-1", selectedQuestions: [] }));
    renderRoute(<QuestionSelectionRoute />);
    await screen.findByText("Which process is iterative?", { exact: false });
    const balance = screen.getByRole("region", { name: "Paper balance" });
    expect(within(balance).queryByText("The mix is close to your targets.")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: /Select question/ }));
    // One Medium, single-choice question is 100% of the paper against a 50% Medium target.
    expect(await within(balance).findByText("Medium is 50 points above its 50% target.")).toBeInTheDocument();
    expect(within(balance).getByText("No Hard questions yet and none are eligible.")).toBeInTheDocument();
    fireEvent.change(within(balance).getByLabelText("Target percent for Medium"), { target: { value: "100" } });
    expect(within(balance).queryByText("Medium is 50 points above its 50% target.")).not.toBeInTheDocument();
  });

  it("scores selected questions with the planned points", async () => {
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ examPaperId: "paper-1", paperETag: "etag-1", examTypeId: "type-1", selectedQuestions: [], plannedQuestionCount: 4, pointsPerQuestion: 2.5 }));
    renderRoute(<QuestionSelectionRoute />);
    await screen.findByText("Which process is iterative?", { exact: false });
    fireEvent.click(screen.getByRole("checkbox", { name: /Select question/ }));
    expect(JSON.parse(sessionStorage.getItem("learnable:examiner:exam-preparation-v2") ?? "{}").selectedQuestions).toEqual([{ questionId: "q-live-1", maxScore: 2.5 }]);
    expect(screen.queryByText("Plan")).not.toBeInTheDocument();
  });

  it.each(["/?new=1", "/?purpose=practice&new=1"])("starts a fresh paper from the create action at %s", async (entry) => {
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({
      purpose: "Official", editingPaper: false, examSubjectId: "old-exam", examPaperId: "old-paper", paperETag: "old-etag",
      subjectId: "subject-1", semesterId: "semester-1", examTypeId: "type-1", name: "Previous exam",
      paperCode: "SWR302-OLD", paperName: "Previous SWR paper", paperScenario: "Old scenario", selectedQuestions: [{questionId: "old-question", maxScore: 5}],
    }));
    renderRoute(<ExamSetupRoute />, [entry]);
    const practice = entry.includes("practice");
    if (practice) fireEvent.click(await screen.findByText("Advanced settings"));
    await waitFor(() => expect(screen.getByLabelText(practice ? "Practice code" : "Paper code")).toHaveValue(""));
    if (!practice) expect(screen.getByLabelText(practice ? "Practice title" : "Paper name")).toHaveValue("");
    expect(screen.getByLabelText(practice ? "Practice title" : "Exam name")).toHaveValue("");
    expect(JSON.parse(sessionStorage.getItem("learnable:examiner:exam-preparation-v2") ?? "{}")).toMatchObject({
      purpose: entry.includes("practice") ? "Practice" : "Official", examSubjectId: "", examPaperId: "", paperETag: "", paperScenario: "", selectedQuestions: [],
    });
    fireEvent.change(screen.getByLabelText(practice ? "Practice code" : "Paper code"), {target:{value:"NEW-CODE"}});
    fireEvent.change(screen.getByLabelText(practice ? "Practice title" : "Paper name"), {target:{value:"New paper"}});
    expect(screen.getByLabelText(practice ? "Practice code" : "Paper code")).toHaveValue("NEW-CODE");
    expect(screen.getByLabelText(practice ? "Practice title" : "Paper name")).toHaveValue("New paper");
  });

  it("keeps the in-progress paper when returning to setup without a new action", async () => {
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({
      paperCode: "CURRENT-CODE", paperName: "Current paper", editingPaper: false,
    }));
    renderRoute(<ExamSetupRoute />);
    expect(await screen.findByLabelText("Paper code")).toHaveValue("CURRENT-CODE");
    expect(screen.getByLabelText("Paper name")).toHaveValue("Current paper");
  });

  it("works out the exam total from the number of questions and the points each", async () => {
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ subjectId: "subject-1", semesterId: "semester-1", examTypeId: "type-1", passScore: 5 }));
    renderRoute(<ExamSetupRoute />);
    const count = await screen.findByLabelText("Number of questions");
    fireEvent.change(count, { target: { value: "40" } });
    fireEvent.change(screen.getByLabelText("Points per question"), { target: { value: "0.25" } });
    expect(await screen.findByText(/10 points in total/)).toBeInTheDocument();
    expect(screen.getByText(/A pass score of 5 is 50% of the total/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Points per question"), { target: { value: "0.1" } });
    expect(await screen.findByText(/pass score \(5\) is higher than the planned total \(4\)/)).toBeInTheDocument();
  });

  it("creates a Practice paper with a normal exam type and the BE purpose and camera rules", async () => {
    examApi.getExamTypes.mockResolvedValue([
      { examTypeId: "type-1", code: "FINAL", name: "Final Exam", isActive: true },
    ]);
    examApi.createExamSubject.mockResolvedValue({ examSubjectId: "practice-subject-1" });
    examApi.createExamPaper.mockResolvedValue({ examPaperId: "practice-paper-1", eTag: "paper-etag" });
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({
      purpose: "Practice", subjectId: "subject-1", semesterId: "semester-1", examTypeId: "type-1",
      name: "SWE201 Practice", paperCode: "SWE201-PRACTICE-01", paperName: "Practice paper",
      cameraRequired: true,
    }));
    renderRoute(<ExamSetupRoute />);
    expect(await screen.findByRole("heading", { name: "Create practice paper" })).toBeInTheDocument();
    expect(screen.getByLabelText("Paper purpose")).toHaveTextContent("Practice");
    fireEvent.click(screen.getByRole("button", { name: "Create practice and select questions" }));
    await waitFor(() => expect(examApi.createExamSubject).toHaveBeenCalledWith(expect.objectContaining({
      purpose: "Practice", examTypeId: "type-1", cameraRequired: false,
    })));
    expect(examApi.createExamPaper).toHaveBeenCalledWith("practice-subject-1", { paperCode: "SWE201-PRACTICE-01", name: "Practice paper", scenario: "", instructions: "", preserveQuestionOrder: false });
  });

  it("starts a Practice paper from the session page without reusing an Official draft", async () => {
    examApi.getExamTypes.mockResolvedValue([{ examTypeId: "type-practice", code: "PRACTICE", name: "Practice", isActive: true }]);
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ purpose: "Official", examSubjectId: "old-subject", examPaperId: "old-paper" }));
    renderRoute(<ExamSetupRoute />, ["/?purpose=practice"]);
    expect(await screen.findByRole("heading", { name: "Create practice paper" })).toBeInTheDocument();
    expect(JSON.parse(sessionStorage.getItem("learnable:examiner:exam-preparation-v2") ?? "{}")).toMatchObject({ purpose: "Practice", examSubjectId: "", examPaperId: "", cameraRequired: false });
  });

  it("publishes a Practice paper without sending it to the sealing flow", async () => {
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({
      purpose: "Practice", examSubjectId: "practice-subject-1", examPaperId: "practice-paper-1", paperETag: "paper-etag",
      paperCode: "SWE201-PRACTICE-01", paperName: "Practice paper",
    }));
    examApi.getExamSubject.mockResolvedValue({ purpose: "Practice", requiresSealing: false });
    examApi.getExamPaperPreview.mockResolvedValue({ examPaperId: "practice-paper-1", version: 1, durationMinutes: 60, totalScore: 10, instructions: "", questions: [], message: null });
    examApi.publishExamPaper.mockResolvedValue({ eTag: "published-etag" });
    renderRoute(<ExamOperationsRoute />);
    expect(await screen.findByRole("heading", { name: "Preview the paper" })).toBeInTheDocument();
    expect(screen.queryByText("Seal & hand over")).not.toBeInTheDocument();
    const publish = await screen.findByRole("button", { name: "Publish paper" });
    await waitFor(() => expect(publish).toBeEnabled());
    fireEvent.click(publish);
    await waitFor(() => expect(examApi.publishExamPaper).toHaveBeenCalledWith("practice-paper-1", "paper-etag"));
    expect(sessionStorage.getItem("learnable:examiner:schedule-preparation-v3")).toBeNull();
  });

  it("accepts points that are not multiples of a quarter", async () => {
    renderRoute(<ExamSetupRoute />);
    const points = await screen.findByLabelText("Points per question");
    fireEvent.change(points, { target: { value: "0.2" } });
    expect(points).toHaveValue(0.2);
    expect((points as HTMLInputElement).validity.stepMismatch).toBe(false);
    expect((screen.getByLabelText("Pass score") as HTMLInputElement).step).toBe("any");
  });

  it("offers Edit only on Draft papers and opens the draft with everything filled in", async () => {
    examApi.getExamPaperBank.mockResolvedValue([
      {
        examPaperId: "paper-1", examSubjectId: "exam-subject-1", paperCode: "CSD201-FINAL-FA26-01", name: "CSD201 Final FA26 Paper 1",
        version: 1, status: "Draft", createdAt: "2026-10-26T00:00:00Z", totalScore: 1, eTag: "paper-etag",
        questions: [{ questionId: "q-1", maxScore: 0.5 }, { questionId: "q-2", maxScore: 0.5 }],
        examSubject: { examSubjectId: "exam-subject-1", subjectId: "subject-1", semesterId: "semester-1", examTypeId: "type-1", name: "CSD201 FINAL EXAM", instructions: "Read carefully", status: "Ready", durationMinutes: 90, passScore: 5, shuffleQuestions: true, shuffleOptions: false, cameraRequired: true, cameraUnavailablePolicy: "Block", eTag: "subject-etag" },
      },
      {
        examPaperId: "paper-2", examSubjectId: "exam-subject-2", paperCode: "SWE201-FE-01", name: "Published paper",
        version: 1, status: "Published", createdAt: "2026-10-26T00:00:00Z", totalScore: 10, questions: [],
        examSubject: { name: "SWE201", status: "Ready", durationMinutes: 90 },
      },
    ]);
    renderRoute(<ExamBankRoute />);
    await screen.findByText("CSD201 Final FA26 Paper 1");
    expect(screen.getAllByRole("button", { name: "Edit" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(JSON.parse(sessionStorage.getItem("learnable:examiner:exam-preparation-v2") ?? "{}")).toEqual(expect.objectContaining({
      editingPaper: true,
      examPaperId: "paper-1",
      paperETag: "paper-etag",
      examSubjectETag: "subject-etag",
      subjectId: "subject-1",
      durationMinutes: 90,
      cameraUnavailablePolicy: "Block",
      plannedQuestionCount: 2,
      pointsPerQuestion: 0.5,
      selectedQuestions: [{ questionId: "q-1", maxScore: 0.5 }, { questionId: "q-2", maxScore: 0.5 }],
    }));
  });

  it("opens a new exam, not an edit, when a draft left from an earlier edit is still stored", async () => {
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({
      editingPaper: true, examSubjectId: "exam-subject-1", examPaperId: "paper-1", subjectId: "subject-1", semesterId: "semester-1", examTypeId: "type-1",
      name: "CSD201 FINAL EXAM", paperCode: "OLD-CODE", paperName: "Old paper",
    }));
    // The address has no ?edit=1, as when "Create exam paper" is pressed.
    renderRoute(<ExamSetupRoute />);
    expect(await screen.findByRole("heading", { name: "Create exam and paper" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Edit draft exam and paper" })).not.toBeInTheDocument();
    expect(await screen.findByRole("combobox", { name: /Subject/ })).toBeEnabled();
    await waitFor(() => expect(JSON.parse(sessionStorage.getItem("learnable:examiner:exam-preparation-v2") ?? "{}").editingPaper).not.toBe(true));
    expect(screen.queryByDisplayValue("OLD-CODE")).not.toBeInTheDocument();
  });

  // As in the app, saving leaves the setup page; kept mounted without ?edit=1 it would clear the draft.
  const editSetup = () => renderRoute(
    <Routes><Route path="/" element={<ExamSetupRoute />} /><Route path="*" element={null} /></Routes>,
    ["/?edit=1"],
  );

  it("refreshes revision-only changes safely and stores the paper and parent versions separately", async () => {
    const subject = { examSubjectId: "exam-subject-1", subjectId: "subject-1", semesterId: "semester-1", examTypeId: "type-1", name: "Exam", durationMinutes: 90, passScore: 5, eTag: "subject-new" };
    const paper = { examPaperId: "paper-1", examSubjectId: "exam-subject-1", paperCode: "CODE", name: "Paper", eTag: "paper-new" };
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ editingPaper: true, examSubjectId: subject.examSubjectId, examPaperId: paper.examPaperId, subjectId: subject.subjectId, semesterId: subject.semesterId, examTypeId: subject.examTypeId, name: "My edited exam", durationMinutes: 120, passScore: 5, paperCode: "CODE", paperName: "Paper", examSubjectETag: "subject-old", paperETag: "paper-old", savedSubject: subjectSnapshot(subject), savedPaper: paperSnapshot(paper) }));
    examApi.getExamSubject.mockResolvedValue(subject);
    examApi.getExamPaper.mockResolvedValue(paper);
    examApi.updateExamSubject.mockResolvedValue({ ...subject, name: "My edited exam", durationMinutes: 120, eTag: "subject-saved" });
    examApi.updateExamPaper.mockResolvedValue({ ...paper, eTag: "paper-saved" });
    editSetup();
    fireEvent.click(await screen.findByRole("button", { name: "Save changes and review questions" }));
    await waitFor(() => expect(examApi.updateExamSubject).toHaveBeenCalledWith(subject.examSubjectId, expect.objectContaining({ name: "My edited exam", durationMinutes: 120 }), "subject-new"));
    await waitFor(() => expect(examApi.updateExamPaper).toHaveBeenCalledWith(paper.examPaperId, expect.anything(), "paper-new"));
    await waitFor(() => expect(JSON.parse(sessionStorage.getItem("learnable:examiner:exam-preparation-v2") ?? "{}").paperETag).toBe("paper-saved"));
  });

  it("keeps edits on a real conflict and loads server data only on explicit request", async () => {
    const subject = { examSubjectId: "exam-subject-1", subjectId: "subject-1", semesterId: "semester-1", examTypeId: "type-1", name: "Changed elsewhere", durationMinutes: 60, passScore: 5, eTag: "subject-new" };
    const paper = { examPaperId: "paper-1", paperCode: "CODE", name: "Paper", questions: [], eTag: "paper-new" };
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ editingPaper: true, examSubjectId: subject.examSubjectId, examPaperId: paper.examPaperId, subjectId: subject.subjectId, semesterId: subject.semesterId, examTypeId: subject.examTypeId, name: "My unsaved exam", durationMinutes: 120, passScore: 5, paperCode: "CODE", paperName: "Paper", examSubjectETag: "subject-old", paperETag: "paper-old", savedSubject: subjectSnapshot({ ...subject, name: "Original", durationMinutes: 90 }), savedPaper: paperSnapshot(paper) }));
    examApi.getExamSubject.mockResolvedValue(subject); examApi.getExamPaper.mockResolvedValue(paper);
    examApi.updateExamSubject.mockClear(); examApi.updateExamPaper.mockClear();
    renderRoute(<ExamSetupRoute />, ["/?edit=1"]);
    fireEvent.click(await screen.findByRole("button", { name: "Save changes and review questions" }));
    await screen.findByRole("button", { name: "Load latest saved data" });
    expect(screen.getByLabelText("Duration (minutes)")).toHaveValue(120);
    expect(screen.getByText("Draft update failed")).toBeInTheDocument();
    expect(examApi.updateExamSubject).not.toHaveBeenCalled(); expect(examApi.updateExamPaper).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Load latest saved data" }));
    await waitFor(() => expect(screen.getByLabelText("Duration (minutes)")).toHaveValue(60));
    expect(examApi.updateExamSubject).not.toHaveBeenCalled();
  });

  it("saves changes to an existing Draft with the stored versions instead of creating a new one", async () => {
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({
      editingPaper: true, examSubjectId: "exam-subject-1", examSubjectETag: "subject-etag", examPaperId: "paper-1", paperETag: "paper-etag",
      subjectId: "subject-1", semesterId: "semester-1", examTypeId: "type-1", name: "CSD201 FINAL EXAM", durationMinutes: 90, passScore: 5,
      paperCode: "CSD201-FINAL-FA26-01", paperName: "CSD201 Final FA26 Paper 1",
    }));
    examApi.getExamSubject.mockResolvedValueOnce({ examSubjectId: "exam-subject-1", eTag: "subject-etag" }).mockResolvedValue({ examSubjectId: "exam-subject-1", eTag: "subject-etag-3" });
    examApi.getExamPaper.mockResolvedValue({ examPaperId: "paper-1", eTag: "paper-etag" });
    examApi.updateExamSubject.mockResolvedValue({ examSubjectId: "exam-subject-1", eTag: "subject-etag-2" });
    examApi.updateExamPaper.mockResolvedValue({ examPaperId: "paper-1", eTag: "paper-etag-2" });
    editSetup();
    expect(await screen.findByRole("heading", { name: "Edit draft exam and paper" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Duration (minutes)"), { target: { value: "120" } });
    fireEvent.change(screen.getByLabelText(/Shared scenario/), { target: { value: "Library scenario" } });
    fireEvent.change(screen.getByLabelText(/Paper instructions/), { target: { value: "Draw the diagram" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes and review questions" }));
    await waitFor(() => expect(examApi.updateExamSubject).toHaveBeenCalledWith("exam-subject-1", expect.objectContaining({ durationMinutes: 120, subjectId: "subject-1" }), "subject-etag"));
    await waitFor(() => expect(examApi.updateExamPaper).toHaveBeenCalledWith("paper-1", { paperCode: "CSD201-FINAL-FA26-01", name: "CSD201 Final FA26 Paper 1", scenario: "Library scenario", instructions: "Draw the diagram", preserveQuestionOrder: false }, "paper-etag"));
    expect(examApi.updateExamSubject).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(JSON.parse(sessionStorage.getItem("learnable:examiner:exam-preparation-v2") ?? "{}").examSubjectETag).toBe("subject-etag-3"));
    // The save is reported in the progress tracker too.
    await waitFor(() => expect(useOperationProgress.getState()).toMatchObject({ phase: "done", title: "Saving the draft exam" }));
    expect(useOperationProgress.getState().steps.map((step) => step.status)).toEqual(["done", "done"]);
  });

  it("auto-picks questions to match the difficulty targets, and can undo it", async () => {
    const pool = (level: string, count: number) => Array.from({ length: count }, (_, index) => ({ ...question, questionId: `${level}-${index}`, difficulty: level, eligible: true, reasons: [], examTypeId: "type-1" }));
    examApi.getAvailableExamQuestions.mockResolvedValue(page([...pool("Easy", 8), ...pool("Medium", 8), ...pool("Hard", 8)]));
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ examPaperId: "paper-1", paperETag: "etag-1", examTypeId: "type-1", selectedQuestions: [] }));
    renderRoute(<QuestionSelectionRoute />);
    const balance = await screen.findByRole("region", { name: "Paper balance" });
    const fill = within(balance).getByRole("button", { name: "Fill the rest" });
    expect(fill).toBeDisabled();
    fireEvent.change(within(balance).getByLabelText("Questions in this paper"), { target: { value: "10" } });
    expect(fill).toBeEnabled();
    fireEvent.click(fill);
    // 10 questions at the default 30/50/20 targets is 3 Easy, 5 Medium and 2 Hard.
    expect(await within(balance).findByText("Added 10 questions: 3 Easy, 5 Medium, 2 Hard.")).toBeInTheDocument();
    const stored = () => JSON.parse(sessionStorage.getItem("learnable:examiner:exam-preparation-v2") ?? "{}").selectedQuestions;
    expect(stored()).toHaveLength(10);
    fireEvent.click(within(balance).getByRole("button", { name: "Fill the rest" }));
    expect(await within(balance).findByText("The paper already has 10 questions. Use Pick again to choose new ones.")).toBeInTheDocument();
    fireEvent.click(within(balance).getByRole("button", { name: "Undo auto-pick" }));
    expect(await within(balance).findByText("The auto-pick was undone.")).toBeInTheDocument();
    expect(stored()).toHaveLength(0);
  });

  it.each(["Fill the rest", "Pick again"])("%s only adds questions matching the selected type", async (action) => {
    const single = Array.from({ length: 3 }, (_, index) => ({ ...question, questionId: `single-${index}`, questionType: "Single", difficulty: "Easy", eligible: true, reasons: [], examTypeId: "type-1" }));
    const essay = { ...question, questionId: "essay-1", questionType: "Essay", difficulty: "Easy", eligible: true, reasons: [], examTypeId: "type-1" };
    examApi.getAvailableExamQuestions.mockResolvedValue(page([...single, essay]));
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ examPaperId: "paper-1", paperETag: "etag-1", examTypeId: "type-1", selectedQuestions: [{ questionId: "essay-1", maxScore: 1 }] }));
    renderRoute(<QuestionSelectionRoute />);
    const balance = await screen.findByRole("region", { name: "Paper balance" });
    fireEvent.click(screen.getByRole("combobox", { name: "Filter by question type" }));
    fireEvent.click(await screen.findByRole("option", { name: "Multiple choice" }));
    fireEvent.change(within(balance).getByLabelText("Questions in this paper"), { target: { value: "3" } });
    fireEvent.click(within(balance).getByRole("button", { name: action }));
    await waitFor(() => {
      const stored = JSON.parse(sessionStorage.getItem("learnable:examiner:exam-preparation-v2") ?? "{}").selectedQuestions;
      expect(stored).toHaveLength(3);
      expect(stored.filter((item: { questionId: string }) => item.questionId.startsWith("single-"))).toHaveLength(action === "Fill the rest" ? 2 : 3);
      expect(stored.some((item: { questionId: string }) => item.questionId === "essay-1")).toBe(action === "Fill the rest");
    });
  });

  it("labels each question with its subject code and topic, and tints the chosen ones", async () => {
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ examPaperId: "paper-1", paperETag: "etag-1", examTypeId: "type-1", subjectId: "subject-1", selectedQuestions: [] }));
    renderRoute(<QuestionSelectionRoute />);
    const title = await screen.findByText("Which process is iterative?", { exact: false });
    const row = title.closest("article") as HTMLElement;
    expect(await within(row).findByText("SWE201")).toBeInTheDocument();
    expect(await within(row).findByText("Process models")).toBeInTheDocument();
    expect(row).not.toHaveAttribute("data-selected");
    fireEvent.click(within(row).getByRole("checkbox"));
    await waitFor(() => expect(row).toHaveAttribute("data-selected", "true"));
    expect(row.className).toContain("bg-success");
  });

  it("shows only the Coding prompt in the question selection list", async () => {
    const content = "Find the first occurrence with binary search.\n\nProgramming language and public example:\nLanguage: C.\nStarter code:\n#include <stdio.h>\nSample input:\n5 2 1 2 2 3 4";
    examApi.getAvailableExamQuestions.mockResolvedValue(page([{ ...question, content, questionType: "Coding", eligible: true, reasons: [] }]));
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ examPaperId: "paper-1", paperETag: "etag-1", examTypeId: "type-1", subjectId: "subject-1", selectedQuestions: [] }));
    renderRoute(<QuestionSelectionRoute />);
    const row = (await screen.findByText("Find the first occurrence with binary search.")).closest("article");
    expect(row).not.toBeNull();
    expect(within(row!).queryByText(/Starter code|Sample input/)).not.toBeInTheDocument();
    expect(within(row!).getByRole("button", { name: /Preview question/ })).toBeInTheDocument();
  });

  it("opens a question in the live review from the selection list", async () => {
    api.getQuestion.mockResolvedValue({ ...question, options: [
      { optionId: "o1", content: "Agile", isCorrect: true, displayOrder: 1 },
      { optionId: "o2", content: "Waterfall", isCorrect: false, displayOrder: 2 },
    ] });
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ examPaperId: "paper-1", paperETag: "etag-1", examTypeId: "type-1", selectedQuestions: [] }));
    renderRoute(<QuestionSelectionRoute />);
    await screen.findByText("Which process is iterative?", { exact: false });
    fireEvent.click(screen.getByRole("button", { name: /Preview/ }));
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByRole("heading", { name: /Live review/ })).toBeInTheDocument();
    expect(await within(dialog).findByText("Agile")).toBeInTheDocument();
    expect(within(dialog).getByText("Waterfall")).toBeInTheDocument();
    expect(api.getQuestion).toHaveBeenCalledWith("q-live-1");
  });

  it("shows why a question cannot be selected for the paper", async () => {
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({
      examPaperId: "paper-1",
      paperETag: "etag-1",
      examTypeId: "type-1",
      selectedQuestions: [],
    }));
    examApi.getAvailableExamQuestions.mockResolvedValue(page([
      {
        ...question,
        eligible: false,
        reasons: ["Question needs audio.", "Every option needs audio."],
        examTypeId: "type-2",
      },
    ]));

    renderRoute(<QuestionSelectionRoute />);

    expect(await screen.findByText("Question needs audio")).toBeInTheDocument();
    expect(screen.getByText("Every option needs audio")).toBeInTheDocument();
    expect(screen.getByText("Question does not match the exam type")).toBeInTheDocument();
    expect(screen.getByRole("checkbox")).toBeDisabled();
  });
  it.each([
    { questionType: "Coding", answerFormat: "Text" },
    { questionType: "Essay", answerFormat: "PlantUml" },
  ])("offers to correct a legacy $questionType exam type without bypassing eligibility", async (format) => {
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ examPaperId: "paper-1", examTypeId: "pe", selectedQuestions: [] }));
    examApi.getAvailableExamQuestions.mockResolvedValue(page([{ ...question, ...format, questionId: "legacy", examTypeId: "fe", eligible: false, reasons: ["Question does not match the exam type"] }]));
    renderRoute(<QuestionSelectionRoute />);
    expect(await screen.findByRole("link", { name: "Fix exam type" })).toHaveAttribute("href", "/lecturer/questions/new?purpose=exam&edit=legacy");
    expect(screen.getByRole("checkbox", { name: "Select question legacy" })).toBeDisabled();
  });

  it("loads live catalogs for exam and schedule setup", async () => {
    renderRoute(
      <>
        <ExamSetupRoute />
        <ScheduleDetailsRoute />
      </>,
    );
    await waitFor(() => {
      expect(api.getSubjects).toHaveBeenCalled();
      expect(api.getSemesters).toHaveBeenCalled();
      expect(examApi.getExamTypes).toHaveBeenCalled();
      expect(examApi.getExamSubjects).toHaveBeenCalled();
    });
    expect(screen.queryByText("Simulation data.")).not.toBeInTheDocument();
  });

  it("shows the real number of seats of each room, taken from its seat list", async () => {
    adminApi.getRoomSeats.mockImplementation(async (roomId: string) => roomId === "room-1"
      ? [{ seatId: "s1", isAvailable: true }, { seatId: "s2", isAvailable: true }, { seatId: "s3", isAvailable: false }]
      : []);
    renderRoute(<ScheduleDetailsRoute />);
    const first = (await screen.findByText(/A302 · Lab Alpha 302/)).closest("label") as HTMLElement;
    expect(await within(first).findByText("2 of 3 seats usable")).toBeInTheDocument();
    const second = screen.getByText(/B204 · Lab Beta 204/).closest("label") as HTMLElement;
    expect(await within(second).findByText("No seats set up")).toBeInTheDocument();
    expect(screen.queryByText(/Capacity not provided|Capacity not/)).not.toBeInTheDocument();
  });

  it("filters handed-over exams by subject and clears an exam from another subject", async () => {
    api.getSubjects.mockResolvedValue(page([
      { subjectId: "subject-1", subjectCode: "SWE201", subjectNameEn: "Software Engineering" },
      { subjectId: "subject-2", subjectCode: "CSD201", subjectNameEn: "Data Structures" },
    ]));
    examApi.getExamSubjects.mockResolvedValue(page([
      { ...scheduleIdentity, examSubjectId: "exam-1", subjectId: "subject-1", name: "SWE final", durationMinutes: 90 },
      { ...scheduleIdentity, examSubjectId: "exam-2", subjectId: "subject-2", name: "CSD final", durationMinutes: 90 },
    ]));
    examApi.getSealedExamPapers.mockResolvedValue([
      { ...schedulePaper, versionId: "version-1", examSubjectId: "exam-1", subjectId: "subject-1", durationMinutes: 90, publishedToPoolAt: "2026-11-01T00:00:00Z", status: "Available" },
      { ...schedulePaper, versionId: "version-2", examSubjectId: "exam-2", subjectId: "subject-2", durationMinutes: 90, publishedToPoolAt: "2026-11-01T00:00:00Z", status: "Available" },
    ]);
    renderRoute(<ScheduleDetailsRoute />);
    fireEvent.click(await screen.findByRole("combobox", { name: "Subject" }));
    fireEvent.click(await screen.findByRole("option", { name: /SWE201/ }));
    await chooseScheduleScope();
    fireEvent.click(screen.getByRole("combobox", { name: /Exam rules/ }));
    expect(await screen.findByRole("option", { name: /90 min/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /CSD final/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("option", { name: /90 min/ }));
    fireEvent.click(screen.getByRole("combobox", { name: "Subject" }));
    fireEvent.click(screen.getByRole("option", { name: /CSD201/ }));
    expect(screen.getByRole("combobox", { name: /Exam rules/ })).toHaveTextContent("Choose exam rules");
    await chooseScheduleScope();
    fireEvent.click(screen.getByRole("combobox", { name: /Exam rules/ }));
    expect(screen.getByRole("option", { name: /90 min/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /SWE final/ })).not.toBeInTheDocument();
  });

  it("offers only exams with handed-over packages when scheduling", async () => {
    examApi.getExamSubjects.mockResolvedValue(page([
      { ...scheduleIdentity, examSubjectId: "exam-subject-1", name: "SWE201 Final", status: "Ready", durationMinutes: 90 },
      { ...scheduleIdentity, examSubjectId: "exam-subject-2", name: "Unfinished exam", status: "Draft", durationMinutes: 90 },
      { ...scheduleIdentity, examSubjectId: "exam-subject-3", name: "Old unsealed exam", status: "Ready", durationMinutes: 90 },
    ]));
    examApi.getSealedExamPapers.mockResolvedValue([
      { ...schedulePaper, versionId: "version-1", examSubjectId: "exam-subject-1", subjectId: "subject-1", name: "SWE201 Paper 1", durationMinutes: 90, publishedToPoolAt: "2026-11-01T00:00:00Z", status: "Available" },
      { ...schedulePaper, versionId: "version-2", examSubjectId: "exam-subject-1", subjectId: "subject-1", name: "SWE201 Paper 2", durationMinutes: 90, publishedToPoolAt: "2026-11-01T00:00:00Z", status: "Available" },
    ]);
    renderRoute(<ScheduleDetailsRoute />);
    fireEvent.click(await screen.findByRole("combobox", { name: "Subject" }));
    fireEvent.click(await screen.findByRole("option", { name: /SWE201/ }));
    await chooseScheduleScope();
    fireEvent.click(await screen.findByRole("combobox", { name: /Exam rules/ }));
    const availableExam = await screen.findByRole("option", { name: /90 min/ });
    expect(availableExam).toBeInTheDocument();
    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(screen.queryByRole("option", { name: /Unfinished exam/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Old unsealed exam/ })).not.toBeInTheDocument();
    fireEvent.click(availableExam);
    expect(screen.queryByText("Automatic paper draw")).not.toBeInTheDocument();
    expect(screen.queryByText(/Backend does not identify/)).not.toBeInTheDocument();
  });

  it("hides reserved, consumed, and withdrawn packages from the exam choices", async () => {
    examApi.getExamSubjects.mockResolvedValue(page([
      { ...scheduleIdentity, examSubjectId: "exam-usable", subjectId: "subject-1", name: "Usable exam", durationMinutes: 90 },
      { ...scheduleIdentity, examSubjectId: "exam-reserved", subjectId: "subject-1", name: "Reserved exam", durationMinutes: 90 },
      { ...scheduleIdentity, examSubjectId: "exam-withdrawn", subjectId: "subject-1", name: "Withdrawn exam", durationMinutes: 90 },
      { ...scheduleIdentity, examSubjectId: "exam-consumed", subjectId: "subject-1", name: "Consumed exam", durationMinutes: 90 },
    ]));
    examApi.getSealedExamPapers.mockResolvedValue([
      { ...schedulePaper, versionId: "version-usable", examSubjectId: "exam-usable", subjectId: "subject-1", publishedToPoolAt: "2026-11-01T00:00:00Z", status: "Available" },
      { ...schedulePaper, versionId: "version-reserved", examSubjectId: "exam-reserved", subjectId: "subject-1", publishedToPoolAt: "2026-11-01T00:00:00Z", status: "Reserved" },
      { ...schedulePaper, versionId: "version-withdrawn", examSubjectId: "exam-withdrawn", subjectId: "subject-1", publishedToPoolAt: null, status: "Sealed" },
      { ...schedulePaper, versionId: "version-consumed", examSubjectId: "exam-consumed", subjectId: "subject-1", publishedToPoolAt: "2026-11-01T00:00:00Z", status: "Consumed" },
    ]);
    renderRoute(<ScheduleDetailsRoute />);
    fireEvent.click(await screen.findByRole("combobox", { name: "Subject" }));
    fireEvent.click(await screen.findByRole("option", { name: /SWE201/ }));
    await chooseScheduleScope();
    fireEvent.click(screen.getByRole("combobox", { name: /Exam rules/ }));
    expect(await screen.findByRole("option", { name: /min.*pass/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Reserved exam" })).not.toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Withdrawn exam" })).not.toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Consumed exam" })).not.toBeInTheDocument();
  });

  it("says so when no handed-over package is ready to schedule", async () => {
    examApi.getSealedExamPapers.mockResolvedValue([]);
    renderRoute(<ScheduleDetailsRoute />);
    expect(await screen.findByText(/No unused handed-over package is ready to schedule/)).toBeInTheDocument();
  });

  it("explains why a schedule cannot be created instead of silently disabling the button", async () => {
    examApi.createSharedExamShift.mockClear();
    renderRoute(<ScheduleDetailsRoute />);
    const create = await screen.findByRole("button", { name: "Create shift & draw paper" });
    expect(create).toBeEnabled();
    fireEvent.click(create);
    expect(await screen.findByText("Select a subject, semester, exam type and exam configuration with an available package.")).toBeInTheDocument();
    expect(examApi.createSharedExamShift).not.toHaveBeenCalled();
  });

  it("shows the selected semester window and blocks a shift outside it", async () => {
    sessionStorage.setItem("learnable:examiner:schedule-preparation-v3", JSON.stringify({
      examSubjectId: "exam-subject-1", examRoomIds: ["room-1"], shiftName: "Morning shift",
      startsAt: "2027-01-20T09:00", endsAt: "2027-01-20T11:00", entryOpensAt: "2027-01-20T09:00", entryClosesAt: "2027-01-20T09:30",
    }));
    renderRoute(<ScheduleDetailsRoute />);
    expect((await screen.findAllByText("Fall 2026 · 2026")).length).toBeGreaterThan(0);
    expect(await screen.findByText("Valid scheduling period: 01/09/2026 – 31/12/2026")).toBeInTheDocument();
    expect(screen.getByText("Shift must fit the semester (01/09/2026–31/12/2026).")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Create shift & draw paper" }));
    expect(examApi.createSharedExamShift).not.toHaveBeenCalled();
  });

  it("creates one shared shift for the chosen rooms and moves on to the shift page", async () => {
    examApi.getExamSubjects.mockResolvedValue(page([{ ...scheduleIdentity, examSubjectId: "exam-subject-1", name: "SWE201 Final", status: "Ready", durationMinutes: 90, requiresSealing: true }]));
    examApi.createSharedExamShift.mockResolvedValue({ shiftId: "shift-1", examSubjectId: "exam-subject-1", eTag: '"shift-etag"' });
    examApi.selectShiftPaper.mockResolvedValue({ shiftId: "shift-1", versionId: "version-1" });
    sessionStorage.setItem("learnable:examiner:schedule-preparation-v3", JSON.stringify({
      examSubjectId: "exam-subject-1",
      examRoomIds: ["room-1", "room-2"],
      shiftName: "Morning shift",
      startsAt: "2026-11-20T09:00",
      endsAt: "2026-11-20T11:00",
      entryOpensAt: "2026-11-20T09:00",
      entryClosesAt: "2026-11-20T09:30",
    }));
    renderRoute(<ScheduleDetailsRoute />);
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Exam type" })).toHaveTextContent("Final Exam"));
    fireEvent.click(screen.getByRole("button", { name: "Create shift & draw paper" }));
    await waitFor(() => expect(examApi.createSharedExamShift).toHaveBeenCalledWith(expect.objectContaining({ examSubjectId: "exam-subject-1", name: "Morning shift", roomIds: ["room-1", "room-2"] })));
    await waitFor(() => expect(examApi.selectShiftPaper).toHaveBeenCalledWith("shift-1", '"shift-etag"', expect.any(String)));
    expect(examApi.createExamShift).not.toHaveBeenCalled();
    expect(examApi.createExamSchedule).not.toHaveBeenCalled();
    await waitFor(() => expect(JSON.parse(sessionStorage.getItem("learnable:examiner:schedule-preparation-v3") ?? "{}").sharedShiftId).toBe("shift-1"));
  });

  it("keeps the examiner on setup and explains when no unused package can be attached", async () => {
    examApi.getExamSubjects.mockResolvedValue(page([{ ...scheduleIdentity, examSubjectId: "exam-subject-1", name: "SWE201 Final", status: "Ready", durationMinutes: 90, requiresSealing: true }]));
    examApi.createSharedExamShift.mockResolvedValue({ shiftId: "shift-without-package", examSubjectId: "exam-subject-1", eTag: '"shift-etag"' });
    examApi.selectShiftPaper.mockRejectedValueOnce(new ApiFailure({ kind: "server", status: 409 }, "No unused compatible version is available."));
    sessionStorage.setItem("learnable:examiner:schedule-preparation-v3", JSON.stringify({
      examSubjectId: "exam-subject-1", examRoomIds: ["room-1"], shiftName: "Morning shift",
      startsAt: "2026-11-20T09:00", endsAt: "2026-11-20T11:00", entryOpensAt: "2026-11-20T09:00", entryClosesAt: "2026-11-20T09:30",
    }));
    renderRoute(<ScheduleDetailsRoute />);
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Exam type" })).toHaveTextContent("Final Exam"));
    fireEvent.click(screen.getByRole("button", { name: "Create shift & draw paper" }));
    expect(await screen.findByText(/No unused package is available for this exam/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open this shift" })).toHaveAttribute("href", "/examiner/schedule/shared/shift-without-package");
    expect(screen.getByRole("button", { name: "Shift created — resolve package" })).toBeDisabled();
  });

  it("checks the chosen rooms with the Backend before the shift is created", async () => {
    examApi.getExamSubjects.mockResolvedValue(page([{ ...scheduleIdentity, examSubjectId: "exam-subject-1", name: "SWE201 Final", status: "Ready", durationMinutes: 90, requiresSealing: true }]));
    examApi.previewSharedExamShift.mockResolvedValue([{ roomId: "room-1", name: "Lab 1", availableComputerSeats: 30, availableCameraSeats: 28 }]);
    sessionStorage.setItem("learnable:examiner:schedule-preparation-v3", JSON.stringify({
      examSubjectId: "exam-subject-1", examRoomIds: ["room-1"], shiftName: "Morning shift",
      startsAt: "2026-11-20T09:00", endsAt: "2026-11-20T11:00", entryOpensAt: "2026-11-20T09:00", entryClosesAt: "2026-11-20T09:30",
    }));
    renderRoute(<ScheduleDetailsRoute />);
    expect(await screen.findByText("30 computer seats · 28 with camera")).toBeInTheDocument();
    expect(examApi.previewSharedExamShift).toHaveBeenCalledWith(expect.objectContaining({ examSubjectId: "exam-subject-1", roomIds: ["room-1"] }));
  });

  it("shows the Backend reason when the rooms cannot be used", async () => {
    examApi.getExamSubjects.mockResolvedValue(page([{ ...scheduleIdentity, examSubjectId: "exam-subject-1", name: "SWE201 Final", status: "Ready", durationMinutes: 90, requiresSealing: true }]));
    examApi.previewSharedExamShift.mockRejectedValue(new ApiFailure({ kind: "server", status: 409 }, "Room has an overlapping schedule."));
    sessionStorage.setItem("learnable:examiner:schedule-preparation-v3", JSON.stringify({
      examSubjectId: "exam-subject-1", examRoomIds: ["room-1"], shiftName: "Morning shift",
      startsAt: "2026-11-20T09:00", endsAt: "2026-11-20T11:00", entryOpensAt: "2026-11-20T09:00", entryClosesAt: "2026-11-20T09:30",
    }));
    renderRoute(<ScheduleDetailsRoute />);
    expect(await screen.findByText(/Room has an overlapping schedule/)).toBeInTheDocument();
  });

  it("edits an existing shift instead of creating another one", async () => {
    examApi.previewSharedExamShift.mockClear();
    examApi.createSharedExamShift.mockClear();
    examApi.getExamSubject.mockResolvedValue({ ...scheduleIdentity, examSubjectId: "exam-subject-1", subjectId: "subject-1", name: "SWE201 Final", durationMinutes: 90, semesterId: "semester-1" });
    examApi.getExamSubjects.mockResolvedValue(page([{ ...scheduleIdentity, examSubjectId: "exam-subject-1", name: "SWE201 Final", status: "Ready", durationMinutes: 90, requiresSealing: true }]));
    examApi.getSharedExamShift.mockResolvedValue({ shiftId: "shift-9", name: "Old name", startsAt: "2026-11-20T09:00:00", endsAt: "2026-11-20T11:00:00", status: "Draft", eTag: '"s-9"', scheduleIds: ["sch-1"], examSubjectId: "exam-subject-1" });
    examApi.getExamSchedule.mockResolvedValue({ examScheduleId: "sch-1", examRoomId: "room-1", entryOpensAt: "2026-11-20T09:00:00", entryClosesAt: "2026-11-20T09:30:00" });
    examApi.updateSharedExamShift.mockResolvedValue({ shiftId: "shift-9" });
    renderRoute(<Routes>
      <Route path="/examiner/schedule/new/details" element={<ScheduleDetailsRoute />} />
      <Route path="/examiner/schedule/new/candidates" element={<p>Package and people step</p>} />
    </Routes>, ["/examiner/schedule/new/details?edit=shift-9"]);
    expect(await screen.findByRole("heading", { name: "Edit the exam shift" })).toBeInTheDocument();
    const save = await screen.findByRole("button", { name: "Save and continue" });
    await waitFor(() => expect(save).toBeEnabled());
    await waitFor(() => expect(screen.getByRole("textbox", { name: /Shift name/ })).toHaveValue("Old name"));
    fireEvent.click(save);
    await waitFor(() => expect(examApi.updateSharedExamShift).toHaveBeenCalledWith("shift-9", expect.objectContaining({ examSubjectId: "exam-subject-1", name: "Old name", roomIds: ["room-1"] }), '"s-9"'));
    expect(await screen.findByText("Package and people step")).toBeInTheDocument();
    expect(examApi.createSharedExamShift).not.toHaveBeenCalled();
    expect(examApi.previewSharedExamShift).not.toHaveBeenCalled();
  });

  it("keeps the saved subject and exam visible when its package has left the available pool", async () => {
    examApi.getExamSubjects.mockResolvedValue(page([]));
    examApi.getSealedExamPapers.mockResolvedValue([]);
    examApi.getExamSubject.mockResolvedValue({ ...scheduleIdentity, examSubjectId: "saved-exam", subjectId: "subject-1", name: "SWE201 saved configuration", durationMinutes: 90, semesterId: "semester-1" });
    examApi.getSharedExamShift.mockResolvedValue({ shiftId: "shift-9", name: "Existing shift", startsAt: "2026-11-20T09:00:00", endsAt: "2026-11-20T11:00:00", status: "Draft", scheduleIds: ["sch-1"], examSubjectId: "saved-exam" });
    examApi.getExamSchedule.mockResolvedValue({ examScheduleId: "sch-1", examRoomId: "room-1", entryOpensAt: "2026-11-20T09:00:00", entryClosesAt: "2026-11-20T09:30:00" });
    renderRoute(<ScheduleDetailsRoute />, ["/examiner/schedule/new/details?edit=shift-9"]);
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Subject" })).toHaveValue("SWE201 · Software Engineering"));
    expect(screen.getByRole("combobox", { name: "Exam rules" })).toHaveTextContent("90 min");
    expect(screen.getByRole("combobox", { name: "Subject" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Exam rules" })).toBeDisabled();
    expect(screen.getAllByText(/Fall 2026/).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Save and continue" })).toBeEnabled();
    expect(screen.queryByText(/No handed-over exam package is ready/)).not.toBeInTheDocument();
    expect(examApi.getExamSubject).toHaveBeenCalledWith("saved-exam");
  });

  it("blocks saving when the saved exam configuration fails to load and allows retry", async () => {
    examApi.getExamSubject.mockRejectedValue(new Error("Offline"));
    examApi.getSharedExamShift.mockResolvedValue({ shiftId: "shift-9", name: "Existing shift", startsAt: "2026-11-20T09:00:00", endsAt: "2026-11-20T11:00:00", status: "Draft", scheduleIds: ["sch-1"], examSubjectId: "exam-subject-1" });
    examApi.getExamSchedule.mockResolvedValue({ examScheduleId: "sch-1", examRoomId: "room-1", entryOpensAt: "2026-11-20T09:00:00", entryClosesAt: "2026-11-20T09:30:00" });
    renderRoute(<ScheduleDetailsRoute />, ["/examiner/schedule/new/details?edit=shift-9"]);
    const retry = await screen.findByRole("button", { name: "Try again" });
    expect(screen.getByRole("button", { name: "Save and continue" })).toBeDisabled();
    examApi.getExamSubject.mockResolvedValue({ ...scheduleIdentity, examSubjectId: "exam-subject-1", subjectId: "subject-1", name: "SWE201 Final", durationMinutes: 90, semesterId: "semester-1" });
    fireEvent.click(retry);
    await waitFor(() => expect(screen.getByRole("button", { name: "Save and continue" })).toBeEnabled());
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("suggests draft paper details from the exam configuration", async () => {
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({
      subjectId: "subject-1",
      semesterId: "semester-1",
      examTypeId: "type-1",
      paperCode: "",
      paperName: "",
    }));
    renderRoute(<ExamSetupRoute />);
    await waitFor(() => expect(screen.getByLabelText("Paper code")).toHaveValue("SWE201-FINAL-FA26-01"));
    expect(screen.getByLabelText("Paper name")).toHaveValue("SWE201 Final Exam FA26 Paper 1");
  });

  it("keeps development markers out of the suggested paper code and name", async () => {
    examApi.getExamTypes.mockResolvedValue([{ examTypeId: "type-1", code: "DEV_FINAL", name: "Final (development)", isActive: true }]);
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({
      subjectId: "subject-1",
      semesterId: "semester-1",
      examTypeId: "type-1",
      // A draft saved before the fix holds the raw wording and must be cleaned too.
      paperCode: "SWE201-DEV_FINAL-FA26-01",
      paperName: "SWE201 Final (development) FA26 Paper 1",
    }));
    renderRoute(<ExamSetupRoute />);
    await waitFor(() => expect(screen.getByLabelText("Paper code")).toHaveValue("SWE201-FINAL-FA26-01"));
    expect(screen.getByLabelText("Paper name")).toHaveValue("SWE201 Final FA26 Paper 1");
  });

  it("leaves camera and proctoring rules to the Examiner", async () => {
    renderRoute(<ExamSetupRoute />);
    expect(await screen.findByText(/Camera and proctoring rules are configured by the Examiner/)).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: /Require a camera for this exam/ })).not.toBeInTheDocument();
    expect(screen.queryByText("If a camera is unavailable")).not.toBeInTheDocument();
  });

  it("always offers Multiple choice and Diagram even when the loaded bank has only Single", async () => {
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ examPaperId: "paper-1", examTypeId: "type-1", selectedQuestions: [] }));
    renderRoute(<QuestionSelectionRoute />);
    await screen.findByText("Which process is iterative?", { exact: false });
    fireEvent.click(screen.getByRole("combobox", { name: "Filter by question type" }));
    for (const name of ["Multiple choice", "Essay", "Diagram (PlantUML)", "Coding"]) expect(await screen.findByRole("option", { name })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("option", { name: "Multiple choice" }));
    expect(screen.queryByRole("option", { name: "Single choice" })).not.toBeInTheDocument();
    expect(screen.getByText("Which process is iterative?", { exact: false })).toBeInTheDocument();
  });

  it("separates diagram and text essays and includes Multiple questions from later pages", async () => {
    const essay = { ...question, questionId: "essay-text", questionType: "Essay", answerFormat: "Text", content: "Explain a queue", eligible: true, reasons: [] };
    const diagram = { ...essay, questionId: "essay-diagram", answerFormat: "PlantUml", content: "Draw a class diagram" };
    const multiple = { ...question, questionId: "multiple-question", questionType: "Multiple", content: "Select all correct statements", eligible: true, reasons: [] };
    examApi.getAvailableExamQuestions.mockResolvedValueOnce({ ...page([essay, diagram]), totalPages: 2 }).mockResolvedValueOnce({ ...page([multiple]), pageNumber: 2, totalPages: 2 });
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ examPaperId: "paper-1", examTypeId: "type-1", selectedQuestions: [] }));
    renderRoute(<QuestionSelectionRoute />);
    await screen.findByText("Select all correct statements");
    expect(examApi.getAvailableExamQuestions).toHaveBeenCalledWith("paper-1", { EligibleOnly: false, PageNumber: 2, PageSize: 100 });
    const filter = async (name: string) => { fireEvent.click(screen.getByRole("combobox", { name: "Filter by question type" })); fireEvent.click(await screen.findByRole("option", { name })); };
    await filter("Diagram (PlantUML)");
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("article")).toHaveTextContent("Draw a class diagram");
    expect(within(screen.getByRole("article")).getByText("Diagram (PlantUML)")).toBeInTheDocument();
    await filter("Essay");
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("article")).toHaveTextContent("Explain a queue");
    await filter("Multiple choice");
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("article")).toHaveTextContent("Select all correct statements");
  });

  it("uses bank answerFormat metadata when an older available-questions response omits it", async () => {
    const diagram = { ...question, questionType: "Essay", answerFormat: "PlantUml", content: "Draw an activity diagram" };
    const legacy = { ...diagram, answerFormat: undefined };
    examApi.getAvailableExamQuestions.mockResolvedValue(page([{ ...legacy, eligible: true, reasons: [] }]));
    api.getQuestions.mockResolvedValue(page([diagram]));
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ examPaperId: "paper-1", examTypeId: "type-1", subjectId: "subject-1", selectedQuestions: [] }));
    renderRoute(<QuestionSelectionRoute />);
    await screen.findByText("Diagram (PlantUML)");
    fireEvent.click(screen.getByRole("combobox", { name: "Filter by question type" }));
    fireEvent.click(await screen.findByRole("option", { name: "Diagram (PlantUML)" }));
    expect(screen.getByRole("article")).toHaveTextContent("Draw an activity diagram");
  });

  it("does not render fixture candidates when no routed room id is available", async () => {
    renderRoute(<RoomMonitoringRoute />, ["/examiner/monitoring/room-1"]);
    expect(await screen.findByRole("heading", { name: "Room not found" })).toBeInTheDocument();
    expect(screen.queryByText("HE171004")).not.toBeInTheDocument();
  });
  it("keeps scored question selections across pages and resets paging on search", async () => {
    sessionStorage.setItem("learnable:examiner:exam-preparation-v2", JSON.stringify({ examPaperId: "paper-1", examTypeId: "type-1", selectedQuestions: [] }));
    const questions = Array.from({ length: 12 }, (_, i) => ({ ...question, questionId: `paged-${i + 1}`, content: `Paged prompt ${i + 1}`, eligible: true, reasons: [] }));
    examApi.getAvailableExamQuestions.mockResolvedValue(page(questions));
    renderRoute(<QuestionSelectionRoute />);
    await screen.findByText("Paged prompt 1");
    expect(screen.queryByText("Paged prompt 11")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "Select question paged-1" }));
    const paging = screen.getByRole("navigation", { name: "Available question pages" });
    fireEvent.click(within(paging).getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Select question paged-11" }));
    fireEvent.click(within(paging).getByRole("button", { name: "Previous" }));
    expect(screen.getByRole("checkbox", { name: "Select question paged-1" })).toBeChecked();
    const draft = JSON.parse(sessionStorage.getItem("learnable:examiner:exam-preparation-v2") ?? "{}");
    expect(draft.selectedQuestions.map((q: { questionId: string }) => q.questionId)).toEqual(["paged-1", "paged-11"]);
    fireEvent.click(within(paging).getByRole("button", { name: "Next" }));
    fireEvent.change(screen.getByPlaceholderText("Search by content or question ID"), { target: { value: "Paged prompt 1" } });
    expect(screen.getByText("Paged prompt 1")).toBeInTheDocument();
  });

});
