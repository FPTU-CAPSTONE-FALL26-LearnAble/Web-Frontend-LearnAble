import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { PracticeActivitiesRoute } from "./PracticeActivitiesRoute";

const api = vi.hoisted(() => ({
  getExamPaperBank: vi.fn(),
  getSubjects: vi.fn(),
  listLecturerPracticeActivities: vi.fn(),
  getLecturerPracticeActivity: vi.fn(),
  createLecturerPracticeActivity: vi.fn(),
  updateLecturerPracticeActivity: vi.fn(),
  setLecturerPracticeActivityPublished: vi.fn(),
  listLecturerPracticeActivityAttempts: vi.fn(),
}));
vi.mock("@/api/catalog", () => ({ getSubjects: api.getSubjects }));
vi.mock("@/api/exams", () => ({ getExamPaperBank: api.getExamPaperBank }));
vi.mock("@/api/lecturerPracticeActivities", () => ({ ...api }));
const grading = vi.hoisted(() => ({ getPracticeAttemptGrading: vi.fn(), gradePracticeAttemptQuestion: vi.fn(), getPracticeGrading: vi.fn(), gradePracticeQuestion: vi.fn() }));
vi.mock("@/api/practiceSessions", () => grading);

const draft = {
  activityId: "activity-1", examPaperId: "paper-1", subjectId: "csd", subjectCode: "CSD201", name: "Trees drill",
  status: "Draft", durationMinutes: null, accessScope: "Curriculum", showAnswers: true, questionCount: 5, maxScore: 10, revision: "rev-1",
};
const pageOf = <T,>(items: T[]) => ({ items, pageNumber: 1, pageSize: 10, totalCount: items.length });

function renderPage() {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><PracticeActivitiesRoute /></MemoryRouter></QueryClientProvider>);
}

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  api.getSubjects.mockResolvedValue({ items: [{ subjectId: "csd", subjectCode: "CSD201" }, { subjectId: "swr", subjectCode: "SWR302" }], totalPages: 1 });
  api.listLecturerPracticeActivities.mockResolvedValue(pageOf([draft]));
  api.getLecturerPracticeActivity.mockResolvedValue(draft);
  api.listLecturerPracticeActivityAttempts.mockResolvedValue(pageOf([]));
  api.getExamPaperBank.mockResolvedValue([
    { examPaperId: "paper-1", name: "CSD practice", status: "Published", examSubject: { subjectId: "csd", purpose: "Practice" } },
    { examPaperId: "official", name: "Official CSD", status: "Published", examSubject: { subjectId: "csd", purpose: "Official" } },
    { examPaperId: "unfinished", name: "Draft practice", status: "Draft", examSubject: { subjectId: "csd", purpose: "Practice" } },
  ]);
});

it("creates an untimed activity from a published Practice paper", async () => {
  api.listLecturerPracticeActivities.mockResolvedValue(pageOf([]));
  api.createLecturerPracticeActivity.mockResolvedValue({ ...draft, name: "CSD practice" });
  renderPage();
  expect(await screen.findByText("No activities yet.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "New activity" }));

  fireEvent.click(screen.getByRole("button", { name: "Create activity" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Select a published Practice paper.");
  expect(api.createLecturerPracticeActivity).not.toHaveBeenCalled();

  await waitFor(() => expect(screen.getByRole("combobox", { name: "Published Practice paper" })).toBeEnabled());
  fireEvent.click(screen.getByRole("combobox", { name: "Published Practice paper" }));
  expect(screen.queryByRole("option", { name: "Official CSD" })).not.toBeInTheDocument();
  expect(screen.queryByRole("option", { name: "Draft practice" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("option", { name: "CSD practice" }));
  expect(screen.getByLabelText("Activity name")).toHaveValue("CSD practice");

  fireEvent.click(screen.getByRole("button", { name: "Create activity" }));
  await waitFor(() => expect(api.createLecturerPracticeActivity).toHaveBeenCalledWith({
    examPaperId: "paper-1", name: "CSD practice", durationMinutes: null, showAnswers: true, accessScope: "Curriculum",
  }));
  expect(await screen.findByRole("region", { name: "Activity details" })).toBeInTheDocument();
});

it("refuses a time limit outside 1 to 1,440 minutes", async () => {
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: /Trees drill/ }));
  const limit = await screen.findByLabelText("Time limit (minutes)");
  fireEvent.change(limit, { target: { value: "2000" } });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("1 to 1,440 minutes");
  expect(api.updateLecturerPracticeActivity).not.toHaveBeenCalled();

  fireEvent.change(limit, { target: { value: "45" } });
  api.updateLecturerPracticeActivity.mockResolvedValue({ ...draft, durationMinutes: 45, revision: "rev-2" });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() => expect(api.updateLecturerPracticeActivity).toHaveBeenCalledWith("activity-1", "rev-1", {
    name: "Trees drill", durationMinutes: 45, showAnswers: true, accessScope: "Curriculum",
  }));
});

it("publishes with the current revision, then locks editing until unpublished", async () => {
  api.setLecturerPracticeActivityPublished.mockResolvedValue({ ...draft, status: "Published", revision: "rev-2" });
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: /Trees drill/ }));
  fireEvent.click(await screen.findByRole("button", { name: "Publish" }));
  await waitFor(() => expect(api.setLecturerPracticeActivityPublished).toHaveBeenCalledWith("activity-1", "rev-1", true));
  expect(await screen.findByRole("button", { name: "Unpublish" })).toBeInTheDocument();
  expect(screen.getByText("Unpublish this activity to edit it.")).toBeInTheDocument();
  expect(screen.getByLabelText("Activity name")).toBeDisabled();

  api.setLecturerPracticeActivityPublished.mockResolvedValue({ ...draft, status: "Unpublished", revision: "rev-3" });
  fireEvent.click(screen.getByRole("button", { name: "Unpublish" }));
  await waitFor(() => expect(api.setLecturerPracticeActivityPublished).toHaveBeenLastCalledWith("activity-1", "rev-2", false));
});

it("leaves only the name editable once students have attempted the activity", async () => {
  api.listLecturerPracticeActivityAttempts.mockResolvedValue(pageOf([{
    attemptId: "attempt-1", attemptNumber: 2, status: "Submitted", startedAt: "2026-12-07T08:00:00Z", submittedAt: "2026-12-07T08:20:00Z",
    result: { studentId: "s1", studentCode: "SE123", studentName: "An Nguyen", gradingStatus: "Complete", totalScore: 8, maxScore: 10 },
  }]));
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: /Trees drill/ }));
  expect(await screen.findByText("An Nguyen")).toBeInTheDocument();
  expect(screen.getByText("8 / 10")).toBeInTheDocument();
  expect(screen.getByText("Students have attempted this activity, so only its name can change.")).toBeInTheDocument();
  expect(screen.getByLabelText("Activity name")).toBeEnabled();
  expect(screen.getByLabelText("Time limit (minutes)")).toBeDisabled();

  grading.getPracticeAttemptGrading.mockResolvedValue({ attemptId: "attempt-1", revision: "r1", questions: [] });
  fireEvent.click(screen.getByRole("button", { name: "Grade answers: An Nguyen, attempt 2" }));
  expect(await screen.findByRole("dialog", { name: "Grade practice answers" })).toBeInTheDocument();
  await waitFor(() => expect(grading.getPracticeAttemptGrading).toHaveBeenCalledWith("attempt-1"));
});

it("says so when the list cannot be loaded and offers a retry", async () => {
  api.listLecturerPracticeActivities.mockRejectedValueOnce(new Error("down"));
  renderPage();
  expect(await screen.findByRole("alert")).toHaveTextContent("Activities could not be loaded.");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("button", { name: /Trees drill/ })).toBeInTheDocument();
});

it("pages attempt history so every repeated attempt remains accessible", async () => {
  api.listLecturerPracticeActivityAttempts.mockResolvedValue({ ...pageOf([]), totalCount: 21 });
  renderPage(); fireEvent.click(await screen.findByRole("button", { name: /Trees drill/ }));
  const next = await screen.findByRole("button", { name: "Next attempts page" });
  await waitFor(() => expect(next).toBeEnabled()); fireEvent.click(next);
  await waitFor(() => expect(api.listLecturerPracticeActivityAttempts).toHaveBeenLastCalledWith("activity-1", 2, 20));
});
it("does not allow settings edits until attempt history is known", async () => {
  api.listLecturerPracticeActivityAttempts.mockReturnValue(new Promise(() => {}));
  renderPage(); fireEvent.click(await screen.findByRole("button", { name: /Trees drill/ }));
  expect(await screen.findByLabelText("Time limit (minutes)")).toBeDisabled();
  expect(screen.getByLabelText("Activity name")).toBeDisabled();
});
it("filters published practice papers by subject", async () => {
  api.getExamPaperBank.mockResolvedValue([
    { examPaperId: "paper-1", name: "CSD practice", status: "Published", examSubject: { subjectId: "csd", purpose: "Practice" } },
    { examPaperId: "paper-2", name: "SWR practice", status: "Published", examSubject: { subjectId: "swr", purpose: "Practice" } },
    { examPaperId: "sealed", name: "Needs sealing", status: "Published", examSubject: { subjectId: "swr", purpose: "Practice", requiresSealing: true } },
  ]);
  renderPage(); fireEvent.click(screen.getByRole("button", { name: "New activity" }));
  await waitFor(() => expect(screen.getByRole("combobox", { name: "Subject" })).toBeEnabled());
  fireEvent.click(screen.getByRole("combobox", { name: "Subject" })); fireEvent.click(await screen.findByRole("option", { name: "SWR302" }));
  fireEvent.click(screen.getByRole("combobox", { name: "Published Practice paper" }));
  expect(screen.getByRole("option", { name: "SWR practice" })).toBeInTheDocument();
  expect(screen.queryByRole("option", { name: "CSD practice" })).not.toBeInTheDocument();
  expect(screen.queryByRole("option", { name: "Needs sealing" })).not.toBeInTheDocument();
});
