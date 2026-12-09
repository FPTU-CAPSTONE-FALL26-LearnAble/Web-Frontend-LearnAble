import { approveAndReleaseResults } from "@/features/examiner/workflow/approveResults";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { ResultReview, GradeReleaseRoute } from "./GradeReleaseRoute";
import { MemoryRouter, Routes, Route } from "react-router";
import { autoGradeExamSchedule, getAttemptGrading, getExamGradebook } from "@/api/grading";

vi.mock("@/features/examiner/workflow/approveResults", async (original) => ({ ...await original<typeof import("@/features/examiner/workflow/approveResults")>(), approveAndReleaseResults: vi.fn(async () => ({ submittedResults: 1 })) }));
vi.mock("@/features/examiner/components/GradingScheduleQueue", () => ({ GradingScheduleQueue: ({ onSelect }: { onSelect: (id: string) => void }) => <button onClick={() => onSelect("schedule-1")}>Open gradebook</button> }));
vi.mock("@/features/examiner/components/AttemptActivityPanel", () => ({ AttemptActivityPanel: ({ attemptId }: { attemptId: string }) => <section aria-label="Candidate activity log">Activity for {attemptId}</section> }));
vi.mock("@/features/examiner/components/ShiftGraderAssignmentPanel", () => ({ ShiftGraderAssignmentPanel: ({ scheduleId }: { scheduleId: string }) => <section aria-label="Shift grader assignment">Whole-shift assignment for {scheduleId}</section> }));

vi.mock("@/api/exams", () => ({
  getExamSchedule: vi.fn(async (id: string) => ({ examScheduleId: id, examShiftId: "shift-1", examName: "CSD_PLANTUML", roomName: "Room 201", startsAt: "2026-12-01T00:10:00Z", endsAt: "2026-12-01T01:20:00Z" })),
  getSharedExamShift: vi.fn(async () => ({ name: "Morning shift" })),
}));

vi.mock("@/api/grading", async (original) => ({
  ...await original<typeof import("@/api/grading")>(),
  getExamGradebook: vi.fn(async () => ({ revision: "revision-1", registered: 1, submitted: 1, needsManual: 0, unreviewed: 1, pendingIntegrityReviews: 0, invalidated: 0, blockingReasons: ["REVIEW_INCOMPLETE"], canRelease: false, results: { items: [{ enrollmentId: "e1", attemptId: "a1", attemptStatus: "Submitted", fullName: "Student", userCode: "SE01", gradingStatus: "Complete" }] } })),
  autoGradeExamSchedule: vi.fn(async () => ({ graded: 1, unchanged: 0 })),
  getGraderCandidates: vi.fn(async () => ({ items: [] })),
  getScheduleGradingAssignments: vi.fn(async () => ({ items: [] })),
  getAttemptGrading: vi.fn(async () => ({
    studentName: "Demo student", totalScore: null, maxScore: 2, autoScore: 1, manualScore: null,
    questions: [
      { attemptQuestionId: "q1", position: 1, content: "Choose a data structure", questionType: "Single", score: 1, maxScore: 1, options: [{ optionId: "a", content: "Stack", isCorrect: true }], selectedOptionIds: ["a"] },
      { attemptQuestionId: "q2", position: 2, content: "Explain a queue", questionType: "Essay", score: null, maxScore: 1, answerText: "FIFO", options: [], selectedOptionIds: [], referenceAnswer: "First in, first out" },
    ],
  })),
}));

describe("Attempt answer review", () => {
  it("allows server finalization without a sample submission and preserves absent zero versus pending null", async () => {
    vi.mocked(getExamGradebook).mockResolvedValueOnce({ revision: "revision-absent", registered: 2, submitted: 0, active: 0, needsManual: 0, unreviewed: 0, pendingIntegrityReviews: 0, invalidated: 0, blockingReasons: [], canRelease: false, canApproveAndRelease: false, results: { items: [
      { enrollmentId: "absent", attemptId: null, attemptStatus: null, fullName: "Absent student", userCode: "SE02", attendanceStatus: "Absent", participationStatus: "Absent", participationLabel: "Absent", totalScore: 0, maxScore: 10, gradingStatus: "Complete" },
      { enrollmentId: "waiting", attemptId: null, attemptStatus: null, fullName: "Not started student", userCode: "SE03", attendanceStatus: "Present", participationStatus: "NotStarted", participationLabel: "Not started", totalScore: null, maxScore: 10, gradingStatus: null },
    ] } } as never);
    render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={["/examiner/results/schedule-absent"]}><Routes><Route path="/examiner/results/:scheduleId" element={<GradeReleaseRoute />} /></Routes></MemoryRouter></QueryClientProvider>);
    const action = await screen.findByRole("button", { name: "Run automatic grading" });
    const absent = screen.getByText("Absent student").closest("tr")!;
    expect(within(absent).getAllByText("Absent")).toHaveLength(2);
    expect(within(absent).getByText("0 / 10")).toBeInTheDocument();
    expect(within(absent).getByRole("button", { name: "Review" })).toBeDisabled();
    expect(within(screen.getByText("Not started student").closest("tr")!).getByText("— / 10")).toBeInTheDocument();
    fireEvent.click(action);
    await waitFor(() => expect(autoGradeExamSchedule).toHaveBeenCalledWith("schedule-absent", "revision-absent"));
  });
  it("opens a dedicated gradebook page and returns to the queue", async () => {
    render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={["/examiner/results"]}><Routes><Route path="/examiner/results" element={<GradeReleaseRoute />} /><Route path="/examiner/results/:scheduleId" element={<GradeReleaseRoute />} /></Routes></MemoryRouter></QueryClientProvider>);
    expect(screen.queryByText("Student results")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open gradebook" }));
    expect(await screen.findByRole("heading", { name: "CSD_PLANTUML" })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Student results" })).toBeInTheDocument();
    expect(screen.getByText("Complete")).toHaveClass("bg-success", "text-success-foreground");
    expect(screen.queryByRole("heading", { name: "Exam gradebook" })).not.toBeInTheDocument();
    const context = await screen.findByLabelText("Gradebook exam information");
    expect(context).toHaveTextContent("CSD_PLANTUML");
    expect(context).toHaveTextContent("Morning shift");
    expect(context).toHaveTextContent("Room 201");
    expect(context).toHaveTextContent("01/12/2026");
    expect(screen.getByRole("region", { name: "Shift grader assignment" })).toHaveTextContent("schedule-1");
    expect(screen.queryByText("Assign attempts to a grader")).not.toBeInTheDocument();
    expect(screen.queryByText("Assign a Lecturer")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open gradebook" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Back to grading queue" }));
    expect(await screen.findByRole("button", { name: "Open gradebook" })).toBeInTheDocument();
  });
  it("distinguishes pending essay marks from scored objective answers and reveals reference guidance", async () => {
    render(<QueryClientProvider client={new QueryClient()}><ResultReview attemptId="attempt-1" onClose={() => {}} /></QueryClientProvider>);
    expect(await screen.findByText("Demo student · Answer review")).toBeInTheDocument();
    expect(screen.queryByText("2 questions · 1 scored · 1 awaiting a score")).not.toBeInTheDocument();
    expect(screen.getByText("Awaiting score")).toBeInTheDocument();
    expect(screen.getByText("Student selected · Correct answer")).toBeInTheDocument();
    expect(screen.getByText("FIFO")).toBeInTheDocument();
    const reference = screen.getByText("Reference answer & marking guidance");
    fireEvent.click(reference);
    expect(reference.closest("details")).toHaveAttribute("open");
    expect(screen.getByText("First in, first out")).toBeInTheDocument();
  });
  it("opens a student's review with the activity log action", async () => {
    render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={["/examiner/results/schedule-1"]}><Routes><Route path="/examiner/results/:scheduleId" element={<GradeReleaseRoute />} /></Routes></MemoryRouter></QueryClientProvider>);
    fireEvent.click(await screen.findByRole("button", { name: "Review" }));
    const review = await screen.findByRole("region", { name: "Attempt review" });
    expect(within(review).getByRole("button", { name: "View log" })).toBeInTheDocument();
  });
  it("runs automatic grading from the page header using the current revision", async () => {
    render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={["/examiner/results/schedule-1"]}><Routes><Route path="/examiner/results/:scheduleId" element={<GradeReleaseRoute />} /></Routes></MemoryRouter></QueryClientProvider>);
    const button = await screen.findByRole("button", { name: "Run automatic grading" });
    const header = (await screen.findByRole("heading", { name: "CSD_PLANTUML" })).closest("header")!;
    expect(within(header).getByRole("button", { name: "Run automatic grading" })).toBe(button);
    expect(screen.queryByText("Calculate objective-question scores for submitted attempts.")).not.toBeInTheDocument();
    fireEvent.click(button);
    await waitFor(() => expect(autoGradeExamSchedule).toHaveBeenCalledWith("schedule-1", "revision-1"));
  });
});

it("approves and publishes from one action when only review is pending", async () => {
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={["/examiner/results/schedule-1"]}><Routes><Route path="/examiner/results/:scheduleId" element={<GradeReleaseRoute />} /></Routes></MemoryRouter></QueryClientProvider>);
  const action = await screen.findByRole("button", { name: "Approve & release results" });
  expect(action).toBeEnabled();
  expect(screen.queryByRole("button", { name: "Save review" })).not.toBeInTheDocument();
  fireEvent.click(action);
  await waitFor(() => expect(approveAndReleaseResults).toHaveBeenCalledWith("schedule-1", expect.any(Function)));
});

it("hides automatic grading for an initialized PlantUML-only paper", async () => {
  vi.mocked(getAttemptGrading).mockResolvedValueOnce({ questions: [{ questionType: "Essay", answerFormat: "PlantUml" }] } as never);
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={["/examiner/results/schedule-1"]}><Routes><Route path="/examiner/results/:scheduleId" element={<GradeReleaseRoute />} /></Routes></MemoryRouter></QueryClientProvider>);
  await screen.findByRole("button", { name: "Approve & release results" });
  await waitFor(() => expect(getAttemptGrading).toHaveBeenCalledWith("a1"));
  expect(screen.queryByRole("button", { name: "Run automatic grading" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Prepare manual grading" })).not.toBeInTheDocument();
});
it("keeps manual grading initialization available without calling it automatic marking", async () => {
  vi.mocked(getExamGradebook).mockResolvedValueOnce({ revision: "revision-1", blockingReasons: ["UNGRADED_ATTEMPTS"], results: { items: [{ enrollmentId: "e1", attemptId: "a1", attemptStatus: "Submitted", gradingStatus: "Pending" }] } } as never);
  vi.mocked(getAttemptGrading).mockResolvedValueOnce({ questions: [{ questionType: "Essay", answerFormat: "PlantUml" }] } as never);
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={["/examiner/results/schedule-1"]}><Routes><Route path="/examiner/results/:scheduleId" element={<GradeReleaseRoute />} /></Routes></MemoryRouter></QueryClientProvider>);
  expect(await screen.findByRole("button", { name: "Prepare manual grading" })).toBeEnabled();
  expect(screen.queryByRole("button", { name: "Run automatic grading" })).not.toBeInTheDocument();
});

it("opens the selected student's activity log from the gradebook Review action", async () => {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={["/examiner/results/schedule-1"]}><Routes><Route path="/examiner/results/:scheduleId" element={<GradeReleaseRoute />} /></Routes></MemoryRouter></QueryClientProvider>);
  fireEvent.click(await screen.findByRole("button", { name: "Review" }));
  const viewLog = await screen.findByRole("button", { name: "View log" });
  expect(screen.queryByRole("region", { name: "Candidate activity log" })).not.toBeInTheDocument();
  fireEvent.click(viewLog);
  expect(await screen.findByRole("region", { name: "Candidate activity log" })).toHaveTextContent("Activity for a1");
  expect(screen.getByRole("button", { name: "Hide log" })).toHaveAttribute("aria-expanded", "true");
  fireEvent.click(screen.getByRole("button", { name: "Hide log" }));
  expect(screen.queryByRole("region", { name: "Candidate activity log" })).not.toBeInTheDocument();
});

it("keeps review and activity logs accessible after results have been published", async () => {
  vi.mocked(getExamGradebook).mockResolvedValueOnce({ revision: "revision-1", registered: 1, submitted: 1, needsManual: 0, unreviewed: 0, pendingIntegrityReviews: 0, invalidated: 0, blockingReasons: [], canRelease: false, releasedAt: "2026-12-05T06:00:00Z", results: { items: [{ enrollmentId: "e1", attemptId: "a1", attemptStatus: "Submitted", fullName: "Student", userCode: "SE01", gradingStatus: "Complete" }] } } as never);
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={["/examiner/results/schedule-1"]}><Routes><Route path="/examiner/results/:scheduleId" element={<GradeReleaseRoute />} /></Routes></MemoryRouter></QueryClientProvider>);
  expect(await screen.findByRole("button", { name: "Results released" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Review" }));
  fireEvent.click(await screen.findByRole("button", { name: "View log" }));
  expect(await screen.findByRole("region", { name: "Candidate activity log" })).toHaveTextContent("Activity for a1");
  expect(screen.queryByRole("button", { name: "Run automatic grading" })).not.toBeInTheDocument();
});

it("reviews SWR diagrams one question at a time with shared scenario and read-only scores", async () => {
  vi.mocked(getAttemptGrading).mockResolvedValueOnce({ studentName: "Student", attemptStatus: "Submitted", maxScore: 10, scenario: { content: "Clinic shared scenario" }, questions: [
    { attemptQuestionId: "uml", position: 1, questionType: "Essay", answerFormat: "PlantUml", content: "Draw the model", answerText: "@startuml\nclass Clinic\n@enduml", score: 4, maxScore: 5, options: [], feedback: "Good model" },
    { attemptQuestionId: "essay", position: 2, questionType: "Essay", content: "Explain requirements", answerText: "Patient requirements", score: 3, maxScore: 5, options: [] },
  ] } as never);
  render(<QueryClientProvider client={new QueryClient()}><ResultReview attemptId="swr" onClose={() => {}} /></QueryClientProvider>);
  expect(await screen.findByText("Clinic shared scenario")).toBeVisible();
  expect(screen.getByText("View PlantUML code")).toBeInTheDocument();
  expect(screen.getByText("Feedback: Good model")).toBeInTheDocument();
  expect(screen.queryByText("Patient requirements")).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Score")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Next question" }));
  expect(screen.getByText("Patient requirements")).toBeVisible();
});

it("loads later student result pages from the server without changing schedule totals", async () => {
  const original = await getExamGradebook("paged-schedule");
  vi.mocked(getExamGradebook).mockImplementation(async (_id, page = 1) => ({
    ...original, registered: 11, submitted: 11,
    results: { items: [{ enrollmentId: `e${page}`, attemptId: `a${page}`, attemptStatus: "Submitted", fullName: `Page ${page} student`, userCode: `SE0${page}`, gradingStatus: "Complete" }], pageNumber: page, pageSize: 10, totalCount: 11, totalPages: 2, hasPreviousPage: page > 1, hasNextPage: page < 2 },
  }) as never);
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={["/examiner/results/paged-schedule"]}><Routes><Route path="/examiner/results/:scheduleId" element={<GradeReleaseRoute />} /></Routes></MemoryRouter></QueryClientProvider>);
  expect(await screen.findByText("Page 1 student")).toBeInTheDocument();
  fireEvent.click(within(screen.getByRole("navigation", { name: "Student result pages" })).getByRole("button", { name: "Next" }));
  expect(await screen.findByText("Page 2 student")).toBeInTheDocument();
  expect(getExamGradebook).toHaveBeenCalledWith("paged-schedule", 2, 10);
  expect(screen.queryByText("Page 1 student")).not.toBeInTheDocument();
});
