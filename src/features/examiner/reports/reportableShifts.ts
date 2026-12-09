import { getExamReportStudents } from "@/api/examOperations";
import { getExamSchedules, type ExamSchedule } from "@/api/exams";
import { fetchAllPages } from "@/api/pagination";

export type ReportableShift = {
  id: string;
  examSubjectId: string;
  shiftId: string;
  examName: string;
  startsAt: string;
  rooms: number;
};

export async function getReportableShifts(): Promise<ReportableShift[]> {
  const schedules = await fetchAllPages((Page, PageSize) => getExamSchedules({ Page, PageSize }));
  const groups = new Map<string, ExamSchedule[]>();
  for (const schedule of schedules.items) {
    if (schedule.status === "Draft" || schedule.status === "Cancelled") continue;
    const key = `${schedule.examSubjectId}:${schedule.examShiftId}`;
    groups.set(key, [...(groups.get(key) ?? []), schedule]);
  }

  const candidates = [...groups.values()].filter((group) => group.every((schedule) => schedule.status === "Closed"));
  const available: ReportableShift[] = [];
  // Keep report reads bounded when a university has many past shifts.
  for (let index = 0; index < candidates.length; index += 4) {
    const batch = await Promise.all(candidates.slice(index, index + 4).map(async (group) => {
      const first = group[0];
      const report = await fetchAllPages((Page, PageSize) =>
        getExamReportStudents(first.examSubjectId, { ShiftId: first.examShiftId, Page, PageSize })
          .then((response) => response.students),
      );
      const results = report.items.filter((student) => student.integrityStatus !== "Invalidated" &&
        (student.attemptStatus === "Submitted" || !student.attemptId && !student.attemptStatus && student.scoreEligible));
      if (!results.length || report.items.some((student) => student.attemptStatus === "Active") ||
        results.some((student) => !student.scoreEligible || student.attemptStatus === "Submitted" && student.gradingStatus !== "Complete")) return null;
      return {
        id: `${first.examSubjectId}:${first.examShiftId}`,
        examSubjectId: first.examSubjectId,
        shiftId: first.examShiftId,
        examName: first.examName ?? first.examSubjectId,
        startsAt: first.startsAt,
        rooms: group.length,
      };
    }));
    available.push(...batch.filter((shift): shift is ReportableShift => shift !== null));
  }
  return available.sort((a, b) => b.startsAt.localeCompare(a.startsAt));
}
