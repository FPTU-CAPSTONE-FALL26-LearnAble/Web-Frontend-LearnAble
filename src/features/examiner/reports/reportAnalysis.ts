import type { z } from "zod";
import type {
  examReportOverviewSchema,
  getExamReportStudents,
  getExamReportIncidents,
} from "@/api/examOperations";
export type ReportOverview = z.infer<typeof examReportOverviewSchema>;
export type ReportStudent = Awaited<
  ReturnType<typeof getExamReportStudents>
>["students"]["items"][number];
export type ReportIncident = Awaited<
  ReturnType<typeof getExamReportIncidents>
>["incidents"]["items"][number];
export type ChartRow = { label: string; count: number; color: string };
export function scoreDistribution(students: ReportStudent[]) {
  const bins = Array.from({ length: 20 }, (_, i) => ({
    label: `${(i / 2).toFixed(1)}–${i === 19 ? "10" : "<" + ((i + 1) / 2).toFixed(1)}`,
    lowerBound: i / 2,
    upperBound: (i + 1) / 2,
    includesUpperBound: i === 19,
    count: 0,
  }));
  let missing = 0;
  for (const student of students) {
    if (!student.scoreEligible) continue;
    const value =
      student.normalizedScore ??
      (student.totalScore != null &&
      student.maxScore != null &&
      student.maxScore > 0
        ? (student.totalScore / student.maxScore) * 10
        : null);
    if (value == null || !Number.isFinite(value) || value < 0 || value > 10) {
      missing++;
      continue;
    }
    bins[Math.min(19, Math.floor(value * 2))].count++;
  }
  return {
    bins,
    missing,
    count: bins.reduce((sum, bin) => sum + bin.count, 0),
  };
}
export function reportChartGroups(
  report: ReportOverview,
  students?: ReportStudent[],
) {
  const s = report.summary;
  const attendance: ChartRow[] = [
    { label: "Present", count: s.present ?? 0, color: "var(--chart-3)" },
    { label: "Absent", count: s.absent ?? 0, color: "var(--destructive)" },
    {
      label: "Not checked in",
      count: s.notCheckedIn ?? 0,
      color: "var(--primary)",
    },
    {
      label: "Unknown",
      count: s.unknownAttendance ?? 0,
      color: "var(--muted-foreground)",
    },
  ];
  const grading: ChartRow[] = [
    { label: "Grading complete", count: 0, color: "var(--chart-3)" },
    { label: "Needs manual grading", count: 0, color: "var(--primary)" },
    { label: "Ungraded / other", count: 0, color: "var(--muted-foreground)" },
  ];
  if (students) {
    for (const student of students) {
      const finalizedWithoutAttempt = !student.attemptId && !student.attemptStatus && student.scoreEligible;
      if (student.attemptStatus !== "Submitted" && !finalizedWithoutAttempt) continue;
      grading[
        finalizedWithoutAttempt || student.gradingStatus === "Complete"
          ? 0
          : student.gradingStatus === "NeedsManual"
            ? 1
            : 2
      ].count++;
    }
  } else {
    grading[0].count = s.gradingComplete ?? 0;
    grading[1].count = s.needsManual ?? 0;
    grading[2].count = s.ungraded ?? 0;
  }
  const integrity: ChartRow[] = [
    {
      label: "Pending reviews",
      count: s.pendingReviews ?? 0,
      color: "var(--primary)",
    },
    {
      label: "Dismissed reviews",
      count: s.dismissedReviews ?? 0,
      color: "var(--chart-3)",
    },
    {
      label: "Invalidated attempts",
      count: s.invalidatedAttempts ?? 0,
      color: "var(--destructive)",
    },
  ];
  const outcome: ChartRow[] = [
    { label: "Passed", count: s.passed ?? 0, color: "var(--chart-3)" },
    { label: "Failed", count: s.failed ?? 0, color: "var(--destructive)" },
  ];
  return { attendance, grading, integrity, outcome };
}
