import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { ApiFailure } from "@/api/client";
import type { CodingReview } from "@/api/codingReview";

const api = vi.hoisted(() => ({ detail: vi.fn(), coding: vi.fn(), save: vi.fn(), gradebook: vi.fn(), autoGrade: vi.fn(), recordings: vi.fn(), playback: vi.fn() }));
vi.mock("@/api/proctoring", () => ({
  getAttemptRecordings: api.recordings,
  getProctoringPlayback: api.playback,
  downloadProctoringSegmentContent: vi.fn(),
}));
vi.mock("@/api/grading", async (original) => ({
  ...await original<typeof import("@/api/grading")>(), getAttemptGrading: api.detail, reviewAttemptResult: api.save,
  getExamGradebook: api.gradebook, autoGradeExamSchedule: api.autoGrade,
  getGraderCandidates: vi.fn(async () => ({ items: [] })),
  getScheduleGradingAssignments: vi.fn(async () => ({ items: [] })),
}));
vi.mock("@/api/codingReview", async (original) => ({
  ...await original<typeof import("@/api/codingReview")>(), getAttemptCodingReview: api.coding,
}));
import { GradeReleaseRoute, ResultReview } from "./GradeReleaseRoute";
Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect ??= () => new DOMRect();
vi.mock("@/features/examiner/components/ShiftGraderAssignmentPanel", () => ({ ShiftGraderAssignmentPanel: () => <section aria-label="Shift grader assignment" /> }));

const question = {
  attemptQuestionId: "q1", position: 1, content: "Solve the problem\nProgramming language and public example:\nStarter code: example only",
  questionType: "Coding", score: 3.33, maxScore: 5, options: [], selectedOptionIds: [],
};
const detail = { attemptId: "a1", attemptStatus: "Submitted", studentName: "An", revision: "rev1", reviewedAt: null, reviewNote: null,
  questions: [question], autoScore: 3.33, manualScore: 0, totalScore: 3.33, maxScore: 5 };
const coding: CodingReview = { attemptId: "a1", questions: [{
  questionId: "q1", position: 1, content: "Problem", maxScore: 5, recordedScore: 3.33,
  gradedSubmission: { submissionId: "s1", sequence: 1, isRun: false, status: "Completed", score: 3.33, languageCode: "c", errorCode: null, createdAt: "2026-12-01T00:00:00Z", answerRevision: 1 },
}] };
const makeClient = () => new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
function view() {
  const client = makeClient();
  const renderReview = (attemptId: string) => <QueryClientProvider client={client}><ResultReview key={attemptId} attemptId={attemptId} onClose={() => {}} /></QueryClientProvider>;
  const rendered = render(renderReview("a1"));
  return { client, ...rendered, switchAttempt: (id: string) => rendered.rerender(renderReview(id)) };
}

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  api.detail.mockResolvedValue(detail);
  api.coding.mockResolvedValue(coding);
  api.save.mockResolvedValue(undefined);
  api.recordings.mockResolvedValue({ items: [] });
});
afterEach(() => vi.useRealTimers());

it("shows the problem beside the graded submission and preserves the recorded total", async () => {
  view();
  expect(await screen.findByText("Submission #1 · C")).toBeInTheDocument();
  expect(screen.getByLabelText("Question 1 score")).toHaveTextContent("3.33 / 5");
  expect(screen.getByRole("region", { name: "Coding problem" })).toHaveTextContent("Starter code: example only");
  expect(screen.getByRole("region", { name: "Code and grading results" })).toHaveTextContent("Coding review");
});

it("lets an Examiner review stored video after the exam", async () => {
  api.recordings.mockResolvedValue({ items: [{
    recordingId: "r1", startedAt: "2026-12-01T00:00:00Z", status: "Completed",
    missingSequenceNumbers: [], segments: { items: [{ sequenceNumber: 1, status: "Ready", canDeleteLocalFile: false }] },
  }] });
  api.playback.mockResolvedValue({ url: "https://example.test/recording.webm", requiresAuthentication: false });
  view();
  fireEvent.click(await screen.findByRole("button", { name: "Play segment 1" }));
  expect(api.recordings).toHaveBeenCalledWith("a1");
  await waitFor(() => expect(screen.getByLabelText("Attempt review").querySelector("video")).toHaveAttribute("src", "https://example.test/recording.webm"));
  fireEvent.click(screen.getByRole("button", { name: "Refresh recordings" }));
  await waitFor(() => expect(api.recordings).toHaveBeenCalledTimes(2));
});

it("keeps the real question score when the optional API is unavailable", async () => {
  api.coding.mockResolvedValue(null);
  view();
  expect(await screen.findByText(/Coding review is currently unavailable/)).toBeInTheDocument();
  expect(screen.getByLabelText("Question 1 score")).toHaveTextContent("3.33 / 5");
  expect(api.coding).toHaveBeenCalledTimes(1);
});

it("does not request Coding details for objective or Essay-only papers", async () => {
  api.detail.mockResolvedValue({ ...detail, questions: [{ ...question, questionType: "Essay", answerText: "student answer" }] });
  view();
  expect(await screen.findByText("student answer")).toBeInTheDocument();
  expect(api.coding).not.toHaveBeenCalled();
});

it("shows a recoverable error and replaces it after retry", async () => {
  api.coding.mockRejectedValueOnce(new ApiFailure({ kind: "server", status: 500 }));
  view();
  fireEvent.click(await screen.findByRole("button", { name: "Retry coding review" }));
  expect(await screen.findByText("Submission #1 · C")).toBeInTheDocument();
});

it("does not expose the previous student's evidence while a new attempt loads", async () => {
  const rendered = view();
  await screen.findByText("Submission #1 · C");
  api.detail.mockResolvedValue({ ...detail, attemptId: "a2", studentName: "Binh" });
  api.coding.mockReturnValue(new Promise(() => {}));
  rendered.switchAttempt("a2");
  await screen.findByText("Binh · Answer review");
  expect(screen.queryByText("Submission #1 · C")).not.toBeInTheDocument();
  expect(screen.queryByText("student solution")).not.toBeInTheDocument();
});

it("leaves approval to the combined gradebook action", async () => {
  view();
  await screen.findByText("Submission #1 · C");
  expect(screen.queryByLabelText("Mark reviewed")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Save review" })).not.toBeInTheDocument();
  expect(api.save).not.toHaveBeenCalled();
});

it("polls pending jobs, updates scores on completion, and stops polling", async () => {
  vi.useFakeTimers();
  api.coding.mockResolvedValueOnce({ ...coding, questions: [{ ...coding.questions[0], gradedSubmission: { ...coding.questions[0].gradedSubmission, status: "Running" } }] });
  const rendered = view();
  await act(async () => { await vi.advanceTimersByTimeAsync(25); });
  expect(screen.getByText("Grading in progress")).toBeInTheDocument();
  await act(async () => { await vi.advanceTimersByTimeAsync(3100); });
  expect(screen.getByText("Grading complete")).toBeInTheDocument();
  expect(api.detail).toHaveBeenCalledTimes(2);
  await act(async () => { await vi.advanceTimersByTimeAsync(9000); });
  expect(api.coding).toHaveBeenCalledTimes(2);
  rendered.unmount();
});

it("invalidates the open review after automatic grading", async () => {
  api.gradebook.mockResolvedValue({ registered: 1, submitted: 1, needsManual: 0, unreviewed: 1,
    revision: "rev1", pendingIntegrityReviews: 0, invalidated: 0, blockingReasons: [], canRelease: false,
    results: { items: [{ enrollmentId: "e1", attemptId: "a1", fullName: "An", attemptStatus: "Submitted" }] } });
  api.autoGrade.mockResolvedValue({ graded: 1, unchanged: 0 });
  render(<QueryClientProvider client={makeClient()}><MemoryRouter initialEntries={["/examiner/results/sc1"]}><Routes>
    <Route path="/examiner/results/:scheduleId" element={<GradeReleaseRoute />} />
  </Routes></MemoryRouter></QueryClientProvider>);
  fireEvent.click(await screen.findByRole("button", { name: "Review" }));
  await screen.findByText("Submission #1 · C");
  const before = api.coding.mock.calls.length;
  fireEvent.click(screen.getByRole("button", { name: "Run automatic grading" }));
  await waitFor(() => expect(api.coding.mock.calls.length).toBeGreaterThan(before));
  expect(within(screen.getByLabelText("Attempt review")).getByLabelText("Question 1 score")).toHaveTextContent("3.33 / 5");
});

it.each([
  ["Present", "Present"],
  ["CheckedOut", "Checked out"],
  ["Absent", "Absent"],
  ["NotCheckedIn", "Not checked in"],
  [null, "Not available"],
])("shows attendance %s separately from the submitted attempt", async (attendanceStatus, expected) => {
  api.gradebook.mockResolvedValue({ registered: 1, submitted: 1, needsManual: 0, unreviewed: 1,
    revision: "rev1", pendingIntegrityReviews: 0, invalidated: 0, blockingReasons: [], canRelease: false,
    results: { items: [{ enrollmentId: "e1", attemptId: "a1", fullName: "An", attemptStatus: "Submitted",
      participationStatus: "Submitted", participationLabel: "Đã nộp bài", attendanceStatus }] } });
  render(<QueryClientProvider client={makeClient()}><MemoryRouter initialEntries={["/examiner/results/sc1"]}><Routes>
    <Route path="/examiner/results/:scheduleId" element={<GradeReleaseRoute />} />
  </Routes></MemoryRouter></QueryClientProvider>);
  expect(await screen.findByRole("columnheader", { name: "Attendance" })).toBeInTheDocument();
  const row = screen.getByRole("cell", { name: "An" }).closest("tr")!;
  expect(within(row).getByRole("cell", { name: "Submitted" })).toBeInTheDocument();
  expect(within(row).getByRole("cell", { name: expected! })).toBeInTheDocument();
  expect(screen.queryByText("Đã nộp bài")).not.toBeInTheDocument();
  expect(screen.queryByRole("columnheader", { name: "Participation" })).not.toBeInTheDocument();
});

it("does not request coding review until the attempt is submitted", async () => {
  api.detail.mockResolvedValue({ ...detail, attemptStatus: "InProgress" });
  view();
  expect(await screen.findByText(/Code and submission history will be available after/)).toBeInTheDocument();
  expect(api.coding).not.toHaveBeenCalled();
  expect(screen.queryByText("Loading coding review…")).not.toBeInTheDocument();
});
