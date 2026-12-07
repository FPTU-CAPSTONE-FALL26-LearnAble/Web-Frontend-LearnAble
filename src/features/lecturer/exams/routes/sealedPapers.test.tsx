import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import type { ReactNode } from "react";
import { ShiftPackagePanel } from "@/features/examiner/components/ShiftPackagePanel";
import { SealPaperRoute } from "./SealPaperRoute";
import { SealedPapersRoute } from "./SealedPapersRoute";
import { Toaster } from "@/shared/ui/primitives/toast";
import { useOperationProgress } from "@/features/examiner/workflow/operationProgress";

const exams = vi.hoisted(() => ({
  getExamPaper: vi.fn(),
  sealExamPaper: vi.fn(async () => sealed()),
  getMySealedPapers: vi.fn(),
  getSealedExamPapers: vi.fn(),
  getSealedExamPaper: vi.fn(),
  getExamSubject: vi.fn(),
  getExamTypes: vi.fn(async () => [{ examTypeId: "t", code: "FE" }]),
  handoverSealedPaper: vi.fn(async () => ({})),
  withdrawSealedPaper: vi.fn(async () => ({})),
  getSharedExamShift: vi.fn(),
  getScheduleValidation: vi.fn(),
  getShiftPaperSelection: vi.fn(),
  selectShiftPaper: vi.fn(async () => ({})),
  releaseShiftPaper: vi.fn(async () => ({})),
  publishSharedExamShift: vi.fn(async () => ({})),
  openSharedExamShift: vi.fn(async () => ({})),
}));
const lecturer = vi.hoisted(() => ({ getQuestionAudioGeneration: vi.fn(), getQuestionImages: vi.fn(), describeQuestionImage: vi.fn() }));
vi.mock("@/api/exams", () => exams);
vi.mock("@/api/lecturer", () => lecturer);

const sealed = (overrides: Record<string, unknown> = {}) => ({
  versionId: "v1", paperId: "p1", examSubjectId: "e", subjectId: "s", examTypeId: "t", name: "CSD201 FE", versionNumber: 2, questionCount: 20,
  totalScore: 10, status: "Sealed", sealedAt: "2026-11-13T01:00:00Z", publishedToPoolAt: null, eTag: '"v-1"', semesterId: "m",
  durationMinutes: 90, passScore: 5, cameraRequired: true, scoringPolicy: "Highest", ...overrides,
});
const audio = (total: number, ready: number) => ({ questionId: "q", totalSegments: total, ready, workerEnabled: true, segments: [] });

function show(element: ReactNode, path: string, route = "*") {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[path]}><Routes><Route path={route} element={element} /></Routes><Toaster /></MemoryRouter></QueryClientProvider>);
}

beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = () => false;
  HTMLElement.prototype.scrollIntoView = () => {};
});
beforeEach(() => {
  vi.clearAllMocks();
  exams.getExamSubject.mockResolvedValue({ examSubjectId: "e", subjectId: "s", semesterId: "m", examTypeId: "t" });
  exams.getSealedExamPaper.mockResolvedValue(sealed());
  exams.getScheduleValidation.mockResolvedValue({ isValid: true, errors: [] });
  lecturer.getQuestionImages.mockImplementation(async (questionId: string) => ({ questionId, revision: '"r1"', images: [] }));
  useOperationProgress.setState({ open: false, steps: [], title: "", message: "", phase: "running", minimized: false });
});

describe("SealPaperRoute", () => {
  const paper = { examPaperId: "p1", status: "Draft", name: "CSD201 FE", paperCode: "FE-1", totalScore: 10, eTag: '"p-1"', questions: [
    { questionId: "q1", content: "First question" }, { questionId: "q2", content: "Second question" },
  ] };

  it("blocks sealing while a question has no audio", async () => {
    exams.getExamPaper.mockResolvedValue(paper);
    lecturer.getQuestionAudioGeneration.mockImplementation(async (id: string) => id === "q1" ? audio(5, 5) : audio(0, 0));
    show(<SealPaperRoute />, "/lecturer/exam-papers/p1/seal", "/lecturer/exam-papers/:paperId/seal");
    expect(await screen.findByText("1 of 2 questions still need audio.")).toBeInTheDocument();
    expect(screen.getByText("No audio")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Fix" })).toHaveAttribute("href", "/lecturer/questions/new?purpose=exam&edit=q2");
    expect(screen.getByRole("button", { name: "Seal the paper" })).toBeDisabled();
  });

  it("blocks sealing until every image has a description", async () => {
    exams.getExamPaper.mockResolvedValue(paper);
    lecturer.getQuestionAudioGeneration.mockResolvedValue(audio(5, 5));
    lecturer.getQuestionImages.mockImplementation(async (questionId: string) => ({ questionId, revision: '"r1"', images: questionId === "q1" ? [{ imageId: "img1", originalFileName: "diagram.png", description: null }] : [] }));
    show(<SealPaperRoute />, "/lecturer/exam-papers/p1/seal", "/lecturer/exam-papers/:paperId/seal");
    expect(await screen.findByText("1 image needs a description before sealing.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Seal the paper" })).toBeDisabled();
  });

  it("explains that a paper which is not a draft cannot be sealed", async () => {
    exams.getExamPaper.mockResolvedValue({ ...paper, status: "Published" });
    lecturer.getQuestionAudioGeneration.mockResolvedValue(audio(5, 5));
    show(<SealPaperRoute />, "/lecturer/exam-papers/p1/seal", "/lecturer/exam-papers/:paperId/seal");
    expect(await screen.findByText(/already published. Only a draft paper can be sealed/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Seal the paper" })).toBeDisabled();
  });

  it("seals the paper with its ETag after the lecturer confirms", async () => {
    const user = userEvent.setup();
    exams.getExamPaper.mockResolvedValue(paper);
    lecturer.getQuestionAudioGeneration.mockResolvedValue(audio(5, 5));
    show(<SealPaperRoute />, "/lecturer/exam-papers/p1/seal", "/lecturer/exam-papers/:paperId/seal");
    expect(await screen.findByText("Every question has audio.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Seal the paper" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(exams.sealExamPaper).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Seal in background" }));
    await waitFor(() => expect(exams.sealExamPaper).toHaveBeenCalledWith("p1", '"p-1"'));
    expect(useOperationProgress.getState()).toMatchObject({ open: true, phase: "done", title: "Sealing the paper" });
    expect(useOperationProgress.getState().steps.map((step) => step.status)).toEqual(["done", "done"]);
    expect(await screen.findByText("Paper sealed successfully")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Seal the paper" })).not.toBeInTheDocument());
    expect(exams.getExamPaper).toHaveBeenCalledTimes(1);
  });

  it("closes the confirmation while sealing continues in the background", async () => {
    const user = userEvent.setup();
    let finishSeal!: (value: ReturnType<typeof sealed>) => void;
    exams.sealExamPaper.mockImplementationOnce(() => new Promise((resolve) => { finishSeal = resolve; }));
    exams.getExamPaper.mockResolvedValue(paper);
    lecturer.getQuestionAudioGeneration.mockResolvedValue(audio(5, 5));
    show(<SealPaperRoute />, "/lecturer/exam-papers/p1/seal", "/lecturer/exam-papers/:paperId/seal");

    await user.click(await screen.findByRole("button", { name: "Seal the paper" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Seal in background" }));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sealing…" })).toBeDisabled();
    expect((await screen.findAllByText("Sealing started in the background")).length).toBeGreaterThan(0);
    expect(useOperationProgress.getState()).toMatchObject({ open: true, phase: "running", title: "Sealing the paper" });

    finishSeal(sealed());
    await waitFor(() => expect(useOperationProgress.getState().phase).toBe("done"));
  });
});

describe("SealedPapersRoute", () => {
  it("searches, filters handover status and resets pagination for the lecturer", async () => {
    const user = userEvent.setup();
    exams.getMySealedPapers.mockResolvedValue(Array.from({ length: 12 }, (_, i) => sealed({ versionId: `v${i}`, paperId: `p${i}`, name: `CSD201 Paper ${i + 1}`, publishedToPoolAt: i === 11 ? "2026-11-14T02:00:00Z" : null })));
    show(<SealedPapersRoute />, "/lecturer/sealed-papers");
    expect(await screen.findByText("Showing 1–10 of 12 packages")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Exam usage" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(screen.getByText("Showing 11–12 of 12 packages")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Filters" }));
    await user.selectOptions(screen.getByLabelText("Handover status"), "handed");
    expect(screen.getByText("Showing 1–1 of 1 packages")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "CSD201 Paper 12" })).toBeInTheDocument();
    await user.type(screen.getByRole("searchbox", { name: "Search packages" }), "missing");
    expect(screen.getByText("No matching packages")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getByText("Showing 1–10 of 12 packages")).toBeInTheDocument();
  });

  it("filters received versions and sealed dates without offering examiner mutations", async () => {
    const user = userEvent.setup();
    exams.getSealedExamPapers.mockResolvedValue([
      sealed({ versionId: "old", versionNumber: 1, name: "Old version", sealedAt: "2026-11-10T01:00:00Z", publishedToPoolAt: "2026-11-10T02:00:00Z" }),
      sealed({ versionId: "new", name: "Latest version", publishedToPoolAt: "2026-11-13T02:00:00Z" }),
    ]);
    show(<SealedPapersRoute />, "/examiner/sealed-papers");
    await screen.findByRole("heading", { name: "Old version" });
    expect(screen.getAllByRole("button", { name: "Exam usage" })).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "Filters" }));
    await user.selectOptions(screen.getByLabelText("Versions"), "latest");
    expect(screen.queryByRole("heading", { name: "Old version" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Latest version" })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Sealed from"), "2026-11-14");
    expect(screen.getByText("No matching packages")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create new draft" })).not.toBeInTheDocument();
  });

  it("lets a lecturer hand a package over", async () => {
    const user = userEvent.setup();
    exams.getMySealedPapers.mockResolvedValue([sealed()]);
    show(<SealedPapersRoute />, "/lecturer/sealed-papers");
    expect(await screen.findByText("Not handed over")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Hand over to examiners" }));
    await waitFor(() => expect(exams.handoverSealedPaper).toHaveBeenCalledWith("p1", "v1", '"v-1"'));
  });

  it("lets a lecturer withdraw a handed-over package after confirming", async () => {
    const user = userEvent.setup();
    exams.getMySealedPapers.mockResolvedValue([sealed({ publishedToPoolAt: "2026-11-13T02:00:00Z" })]);
    show(<SealedPapersRoute />, "/lecturer/sealed-papers");
    await user.click(await screen.findByRole("button", { name: "Withdraw" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Withdraw" }));
    await waitFor(() => expect(exams.withdrawSealedPaper).toHaveBeenCalledWith("p1", "v1", '"v-1"'));
  });

  it("only lists handed-over packages for an examiner, with no way to change them", async () => {
    exams.getSealedExamPapers.mockResolvedValue([sealed({ publishedToPoolAt: "2026-11-13T02:00:00Z" })]);
    show(<SealedPapersRoute />, "/examiner/sealed-papers");
    expect(await screen.findByText("Handed over")).toBeInTheDocument();
    expect(exams.getMySealedPapers).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Withdraw" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Hand over to examiners" })).not.toBeInTheDocument();
  });
});

describe("ShiftPackagePanel", () => {
  it("attaches a package using the shift ETag and an idempotency key", async () => {
    const user = userEvent.setup();
    exams.getSharedExamShift.mockResolvedValue({ shiftId: "sh", examSubjectId: "e", eTag: '"s-1"' });
    exams.getShiftPaperSelection.mockResolvedValue(null);
    exams.getSealedExamPapers.mockResolvedValue([]);
    show(<ShiftPackagePanel shiftId="sh" scheduleStatus="Draft" />, "/examiner/schedule/x");
    await user.click(await screen.findByRole("button", { name: "Draw compatible paper" }));
    await waitFor(() => expect(exams.selectShiftPaper).toHaveBeenCalledWith("sh", '"s-1"', expect.stringMatching(/^[0-9a-f-]{36}$/)));
  });

  it("shows the actual attached package without offering a separate release action", async () => {
    exams.getSharedExamShift.mockResolvedValue({ shiftId: "sh", examSubjectId: "e", eTag: '"s-1"' });
    exams.getShiftPaperSelection.mockResolvedValue({ selectionId: "a", shiftId: "sh", versionId: "v1", operationId: "o", selectedAt: "2026-11-13T02:00:00Z", releasedAt: null, consumedAt: null });
    exams.getSealedExamPapers.mockResolvedValue([sealed()]);
    show(<ShiftPackagePanel shiftId="sh" scheduleStatus="Published" />, "/examiner/schedule/x");
    expect(await screen.findByText("CSD201 FE")).toBeInTheDocument();
    expect(screen.getByText("Version 2")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Release package" })).not.toBeInTheDocument();
    expect(exams.getSealedExamPaper).toHaveBeenCalledWith("v1");
  });

  it("publishes the shift once a package is attached, then opens it for every room", async () => {
    const user = userEvent.setup();
    const attached = { selectionId: "a", shiftId: "sh", versionId: "v1", operationId: "o", selectedAt: "2026-11-13T02:00:00Z", releasedAt: null, consumedAt: null };
    exams.getShiftPaperSelection.mockResolvedValue(attached);
    exams.getSealedExamPapers.mockResolvedValue([sealed()]);
    exams.getSharedExamShift.mockResolvedValue({ shiftId: "sh", examSubjectId: "e", eTag: '"s-1"', status: "Draft", scheduleIds: ["room-1"] });
    show(<ShiftPackagePanel shiftId="sh" scheduleStatus="Draft" />, "/examiner/schedule/x");
    await waitFor(() => expect(screen.getByRole("button", { name: "Publish shift" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "Publish shift" }));
    await waitFor(() => expect(exams.publishSharedExamShift).toHaveBeenCalledWith("sh", '"s-1"'));
  });

  it("opens a published shift for every room, which a lecturer cannot do", async () => {
    const user = userEvent.setup();
    exams.getShiftPaperSelection.mockResolvedValue({ selectionId: "a", shiftId: "sh", versionId: "v1", operationId: "o", selectedAt: "2026-11-13T02:00:00Z", releasedAt: null, consumedAt: null });
    exams.getSealedExamPapers.mockResolvedValue([sealed()]);
    exams.getSharedExamShift.mockResolvedValue({ shiftId: "sh", examSubjectId: "e", eTag: '"s-2"', status: "Published" });
    show(<ShiftPackagePanel shiftId="sh" scheduleStatus="Published" />, "/examiner/schedule/x");
    await waitFor(() => expect(screen.getByRole("button", { name: "Open exam for every room" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "Open exam for every room" }));
    await waitFor(() => expect(exams.openSharedExamShift).toHaveBeenCalledWith("sh", '"s-2"'));
    expect(screen.queryByRole("button", { name: "Release package" })).not.toBeInTheDocument();
  });

  it("cannot change the package once the exam has started", async () => {
    exams.getSharedExamShift.mockResolvedValue({ shiftId: "sh", examSubjectId: "e", eTag: '"s-1"' });
    exams.getShiftPaperSelection.mockResolvedValue(null);
    exams.getSealedExamPapers.mockResolvedValue([]);
    show(<ShiftPackagePanel shiftId="sh" scheduleStatus="Open" />, "/examiner/schedule/x");
    expect(await screen.findByText(/can no longer change/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Draw compatible paper" })).not.toBeInTheDocument();
  });
});
