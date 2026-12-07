import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { PracticeSessionsRoute } from "./PracticeSessionsRoute";

const api = vi.hoisted(() => ({ getSubjects: vi.fn(), getExamPaperBank: vi.fn(), getPracticeSessions: vi.fn(), getPracticeSession: vi.fn(), createPracticeSession: vi.fn(), setPracticeStudents: vi.fn(), transitionPracticeSession: vi.fn(), releasePracticeResults: vi.fn() }));
vi.mock("@/api/catalog", () => ({ getSubjects: api.getSubjects }));
vi.mock("@/api/exams", () => ({ getExamPaperBank: api.getExamPaperBank }));
vi.mock("@/api/practiceSessions", () => ({ ...api }));

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  api.getSubjects.mockResolvedValue({ items: [{ subjectId: "swe", subjectCode: "SWE201" }, { subjectId: "csd", subjectCode: "CSD201" }], totalPages: 1 });
});

it("offers a direct path to create a Practice paper before a session", async () => {
  api.getExamPaperBank.mockResolvedValue([]);
  api.getPracticeSessions.mockResolvedValue([]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter><PracticeSessionsRoute /></MemoryRouter></QueryClientProvider>);
  fireEvent.click(screen.getByRole("button", { name: "New session" }));
  expect(await screen.findByText("Publish a Practice paper first.")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Create Practice paper" })).toHaveAttribute("href", "/lecturer/exam-papers/new/setup?purpose=practice&new=1");
});

it("filters published Practice papers by subject and clears the previous paper", async () => {
  api.getPracticeSessions.mockResolvedValue([]);
  api.getExamPaperBank.mockResolvedValue([
    { examPaperId: "swe-paper", name: "SWE practice", status: "Published", examSubject: { subjectId: "swe", purpose: "Practice" } },
    { examPaperId: "csd-paper", name: "CSD practice", status: "Published", examSubject: { subjectId: "csd", purpose: "Practice" } },
    { examPaperId: "official", name: "Official CSD", status: "Published", examSubject: { subjectId: "csd", purpose: "Official" } },
  ]);
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><PracticeSessionsRoute /></MemoryRouter></QueryClientProvider>);
  fireEvent.click(screen.getByRole("button", { name: "New session" }));
  await waitFor(() => expect(screen.getByRole("combobox", { name: "Subject" })).toBeEnabled());
  fireEvent.click(screen.getByRole("combobox", { name: "Subject" }));
  fireEvent.click(await screen.findByRole("option", { name: "SWE201" }));
  fireEvent.click(screen.getByRole("combobox", { name: "Published Practice paper" }));
  expect(screen.getByRole("option", { name: "SWE practice" })).toBeInTheDocument();
  expect(screen.queryByRole("option", { name: "CSD practice" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("option", { name: "SWE practice" }));
  fireEvent.click(screen.getByRole("combobox", { name: "Subject" }));
  fireEvent.click(screen.getByRole("option", { name: "CSD201" }));
  expect(screen.getByRole("combobox", { name: "Published Practice paper" })).toHaveTextContent("Select a paper");
  fireEvent.click(screen.getByRole("combobox", { name: "Published Practice paper" }));
  expect(screen.getByRole("option", { name: "CSD practice" })).toBeInTheDocument();
  expect(screen.queryByRole("option", { name: "Official CSD" })).not.toBeInTheDocument();
});

const exampleSession = { sessionId: "session-1", name: "CSD201 Week 4", status: "Draft", opensAt: "2026-12-03T08:00:00Z", closesAt: "2026-12-03T10:00:00Z", durationMinutes: 60, registered: 1, revision: "rev1" };
function renderPage() {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><PracticeSessionsRoute /></MemoryRouter></QueryClientProvider>);
}
it("keeps creation folded and searches the session list", async () => {
  api.getExamPaperBank.mockResolvedValue([]);
  api.getPracticeSessions.mockResolvedValue([exampleSession]);
  renderPage();
  expect(screen.queryByLabelText("Session name")).not.toBeInTheDocument();
  expect(await screen.findByRole("button", { name: /CSD201 Week 4/ })).toBeInTheDocument();
  fireEvent.change(screen.getByRole("textbox", { name: "Search sessions" }), { target: { value: "unmatched" } });
  expect(screen.getByText("No matching sessions.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "New session" }));
  expect(screen.getByLabelText("Session name")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByLabelText("Session name")).not.toBeInTheDocument();
});
it("shows the chosen session and keeps lifecycle and result actions working", async () => {
  api.getExamPaperBank.mockResolvedValue([]);
  api.getPracticeSessions.mockResolvedValue([exampleSession]);
  api.getPracticeSession.mockResolvedValue({ session: exampleSession, students: [{ studentId: "student-1", studentCode: "SE001", studentName: "Student One", totalScore: 7, maxScore: 10 }] });
  api.transitionPracticeSession.mockResolvedValue(exampleSession);
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: /CSD201 Week 4/ }));
  expect(await screen.findByRole("region", { name: "Session details" })).toBeInTheDocument();
  expect(screen.getByRole("table", { name: "Practice results" })).toHaveTextContent("Student One");
  expect(screen.getByRole("table", { name: "Practice results" })).toHaveTextContent("7 / 10");
  expect(screen.getByRole("button", { name: "Release results" })).toBeDisabled();
  expect(screen.getByLabelText("Student profile IDs")).not.toBeVisible();
  fireEvent.click(screen.getByText("Manage students"));
  expect(screen.getByLabelText("Student profile IDs")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Open now" }));
  await waitFor(() => expect(api.transitionPracticeSession).toHaveBeenCalledWith("session-1", "rev1", "open"));
});

it("creates a session with the selected paper and opens its details", async () => {
  api.getPracticeSessions.mockResolvedValue([]);
  api.getExamPaperBank.mockResolvedValue([{ examPaperId: "paper-1", name: "Practice paper", status: "Published", examSubject: { subjectId: "csd", purpose: "Practice" } }]);
  api.createPracticeSession.mockResolvedValue(exampleSession);
  api.getPracticeSession.mockResolvedValue({ session: exampleSession, students: [] });
  renderPage();
  fireEvent.click(screen.getByRole("button", { name: "New session" }));
  fireEvent.change(screen.getByLabelText("Session name"), { target: { value: "CSD201 Week 4" } });
  await waitFor(() => expect(screen.getByRole("combobox", { name: "Published Practice paper" })).toBeEnabled());
  fireEvent.click(screen.getByRole("combobox", { name: "Published Practice paper" }));
  fireEvent.click(screen.getByRole("option", { name: "Practice paper" }));
  fireEvent.change(screen.getByLabelText("Opens"), { target: { value: "2026-12-05T08:00" } });
  fireEvent.change(screen.getByLabelText("Closes"), { target: { value: "2026-12-05T07:00" } });
  expect(screen.getByRole("button", { name: "Create practice session" })).toBeDisabled();
  expect(screen.getByRole("alert")).toHaveTextContent("Closing time must be after opening time.");
  fireEvent.change(screen.getByLabelText("Closes"), { target: { value: "2026-12-05T10:00" } });
  fireEvent.click(screen.getByRole("button", { name: "Create practice session" }));
  await waitFor(() => expect(api.createPracticeSession).toHaveBeenCalledWith({ examPaperId: "paper-1", name: "CSD201 Week 4", opensAt: new Date("2026-12-05T08:00").toISOString(), closesAt: new Date("2026-12-05T10:00").toISOString(), durationMinutes: 60 }));
  expect(await screen.findByRole("region", { name: "Session details" })).toBeInTheDocument();
  expect(screen.queryByLabelText("Session name")).not.toBeInTheDocument();
});
