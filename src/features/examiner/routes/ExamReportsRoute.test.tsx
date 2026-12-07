import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const shifts = vi.hoisted(() => ({ getReportableShifts: vi.fn() }));
const reports = vi.hoisted(() => ({
  getExamReportOverview: vi.fn(),
  getExamReportStudents: vi.fn(),
  getExamReportIncidents: vi.fn(),
  downloadReportWorkbook: vi.fn(),
}));

vi.mock("@/features/examiner/reports/reportableShifts", () => shifts);
vi.mock("@/api/examOperations", () => reports);
vi.mock("@/features/examiner/reports/reportWorkbook", () => reports);

import { ExamReportsRoute } from "./ExaminerWorkflowRoutes";

function renderRoute() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><ExamReportsRoute /></QueryClientProvider>);
}

describe("Exam reports", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    reports.getExamReportOverview.mockResolvedValue({
      metadata: { releaseStatus: "Provisional", generatedAt: "2026-12-04T00:00:00Z" },
      summary: { registered: 1, gradingComplete: 1, averageScore: 8, eligibleScores: 1, passed: 1, failed: 0, passRate: 1, flaggedAttempts: 0 },
      histogram: [{ label: "8-10", count: 1 }],
    });
    reports.getExamReportStudents.mockResolvedValue({ students: { items: [], totalCount: 0 } });
    reports.getExamReportIncidents.mockResolvedValue({ incidents: { items: [], totalCount: 0 } });
  });

  it("opens a graded shift and scopes every report request", async () => {
    shifts.getReportableShifts.mockResolvedValue([{ id: "exam-1:shift-1", shiftId: "shift-1", examSubjectId: "exam-1", examName: "CSD201 Final", startsAt: "2026-12-04T08:00:00Z", rooms: 2 }]);
    renderRoute();
    await waitFor(() => expect(reports.getExamReportOverview).toHaveBeenCalledWith("exam-1", { ShiftId: "shift-1" }));
    expect(reports.getExamReportStudents).toHaveBeenCalledWith("exam-1", expect.objectContaining({ ShiftId: "shift-1" }));
    expect(reports.getExamReportIncidents).toHaveBeenCalledWith("exam-1", expect.objectContaining({ ShiftId: "shift-1" }));
    expect(await screen.findByRole("combobox", { name: "Graded shift" })).toHaveValue("CSD201 Final · 4 Dec 2026, 15:00");
    expect(screen.getByRole("heading", { name: "Score distribution" })).toBeInTheDocument();
    expect(screen.getByText("100.0%")).toBeInTheDocument();
    expect(screen.getByText(/Provisional report/)).toBeInTheDocument();
  });

  it("explains when no graded shifts are available", async () => {
    shifts.getReportableShifts.mockResolvedValue([]);
    renderRoute();
    expect(await screen.findByRole("heading", { name: "No graded shifts yet" })).toBeInTheDocument();
    expect(reports.getExamReportOverview).not.toHaveBeenCalled();
  });

  it("exports the selected shift only", async () => {
    shifts.getReportableShifts.mockResolvedValue([{ id: "exam-1:shift-1", shiftId: "shift-1", examSubjectId: "exam-1", examName: "CSD201 Final", startsAt: "2026-12-04T08:00:00Z", rooms: 1 }]);
    reports.downloadReportWorkbook.mockResolvedValue(undefined);
    renderRoute();
    const exportButton = await screen.findByRole("button", { name: "Export XLSX" });
    await waitFor(() => expect(exportButton).toBeEnabled());
    fireEvent.click(exportButton);
    await waitFor(() => expect(reports.downloadReportWorkbook).toHaveBeenCalledWith(expect.objectContaining({ summary: expect.anything() }), [], [], "CSD201 Final"));
  });

  it("shows a retry action if the shift list fails", async () => {
    shifts.getReportableShifts.mockRejectedValue(new Error("Unavailable"));
    renderRoute();
    expect(await screen.findByRole("alert")).toHaveTextContent("Graded shifts could not be loaded.");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
  it("keeps aggregate charts visible when the student list fails", async () => {
    shifts.getReportableShifts.mockResolvedValue([{ id: "exam-1:shift-1", shiftId: "shift-1", examSubjectId: "exam-1", examName: "CSD201 Final", startsAt: "2026-12-04T08:00:00Z", rooms: 2 }]);
    reports.getExamReportStudents.mockRejectedValue(new Error("Unavailable"));
    renderRoute();
    expect(await screen.findByText("Student results could not be loaded.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Score distribution" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry students" })).toBeInTheDocument();
  });

  it("exports every student and incident page without applying the student search", async () => {
    shifts.getReportableShifts.mockResolvedValue([{ id: "exam-1:shift-1", shiftId: "shift-1", examSubjectId: "exam-1", examName: "CSD201 Final", startsAt: "2026-12-04T08:00:00Z", rooms: 1 }]);
    const fullPage = (items: unknown[], number: number) => ({ items, totalCount: 2, totalPages: 2, pageNumber: number, pageSize: 100, hasPreviousPage: number > 1, hasNextPage: number < 2 });
    reports.getExamReportStudents.mockImplementation(async (_id: string, filter: { PageSize: number; Page: number }) => ({ students: filter.PageSize === 100 ? fullPage([{ studentId: `student-${filter.Page}` }], filter.Page) : { items: [], totalCount: 0 } }));
    reports.getExamReportIncidents.mockImplementation(async (_id: string, filter: { PageSize: number; Page: number }) => ({ incidents: filter.PageSize === 100 ? fullPage([{ eventId: `incident-${filter.Page}` }], filter.Page) : { items: [], totalCount: 0 } }));
    reports.downloadReportWorkbook.mockResolvedValue(undefined);
    renderRoute();
    const button = await screen.findByRole("button", { name: "Export XLSX" });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.change(screen.getByLabelText("Find a student"), { target: { value: "Student One" } });
    fireEvent.click(button);
    await waitFor(() => expect(reports.downloadReportWorkbook).toHaveBeenCalledWith(expect.anything(), [{ studentId: "student-1" }, { studentId: "student-2" }], [{ eventId: "incident-1" }, { eventId: "incident-2" }], "CSD201 Final"));
    expect(reports.getExamReportStudents).toHaveBeenCalledWith("exam-1", { ShiftId: "shift-1", Page: 2, PageSize: 100 });
    expect(reports.getExamReportIncidents).toHaveBeenCalledWith("exam-1", { ShiftId: "shift-1", Page: 2, PageSize: 100 });
  });

});
