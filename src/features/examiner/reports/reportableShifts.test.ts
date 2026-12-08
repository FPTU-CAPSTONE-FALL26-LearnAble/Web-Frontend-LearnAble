import { beforeEach, describe, expect, it, vi } from "vitest";

const exams = vi.hoisted(() => ({ getExamSchedules: vi.fn() }));
const reports = vi.hoisted(() => ({ getExamReportStudents: vi.fn() }));
vi.mock("@/api/exams", () => exams);
vi.mock("@/api/examOperations", () => reports);

import { getReportableShifts } from "./reportableShifts";

const page = <T>(items: T[]) => ({ items, pageNumber: 1, pageSize: 100, totalCount: items.length, totalPages: 1, hasPreviousPage: false, hasNextPage: false });
const schedule = (examShiftId: string, status: string, examScheduleId = examShiftId) => ({ examShiftId, examSubjectId: "exam-1", examScheduleId, status, examName: "CSD201 Final", startsAt: "2026-12-04T08:00:00Z" });
const student = (gradingStatus: string, scoreEligible = true, attemptStatus = "Submitted") => ({ attemptStatus, gradingStatus, scoreEligible, integrityStatus: "None" });

describe("reportable shifts", () => {
  it("includes a closed all-absent shift only when the server marks its zero results eligible and complete", async () => {
    exams.getExamSchedules.mockResolvedValue(page([schedule("absent", "Closed")]));
    reports.getExamReportStudents.mockResolvedValue({ students: page([{ ...student("Complete", true, ""), attemptId: null, gradingStatus: null, participationStatus: "Absent", totalScore: 0 }]) });
    await expect(getReportableShifts()).resolves.toMatchObject([{ shiftId: "absent" }]);
    reports.getExamReportStudents.mockResolvedValue({ students: page([{ ...student("Complete", false, ""), attemptId: null, participationStatus: "Absent", totalScore: 0 }]) });
    await expect(getReportableShifts()).resolves.toEqual([]);
  });
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("includes a closed shift only after every submitted result is graded and reviewed", async () => {
    exams.getExamSchedules.mockResolvedValue(page([schedule("shift-1", "Closed", "room-1"), schedule("shift-1", "Closed", "room-2")]));
    reports.getExamReportStudents.mockResolvedValue({ students: page([student("Complete"), student("Complete")]) });
    await expect(getReportableShifts()).resolves.toMatchObject([{ shiftId: "shift-1", rooms: 2 }]);
    expect(reports.getExamReportStudents).toHaveBeenCalledWith("exam-1", { ShiftId: "shift-1", Page: 1, PageSize: 100 });
  });

  it("excludes active, unreviewed, ungraded and empty shifts", async () => {
    exams.getExamSchedules.mockResolvedValue(page([
      schedule("open", "Open"), schedule("ungraded", "Closed"), schedule("unreviewed", "Closed"), schedule("empty", "Closed"),
    ]));
    reports.getExamReportStudents.mockImplementation(async (_exam: string, filters: { ShiftId: string }) => ({ students: page(
      filters.ShiftId === "ungraded" ? [student("NeedsManual", false)] :
        filters.ShiftId === "unreviewed" ? [student("Complete", false)] : [],
    ) }));
    await expect(getReportableShifts()).resolves.toEqual([]);
    expect(reports.getExamReportStudents).toHaveBeenCalledTimes(3);
  });
});
