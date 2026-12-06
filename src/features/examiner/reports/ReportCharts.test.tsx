import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { examReportOverviewSchema } from "@/api/examOperations";
import { ReportCharts } from "./ReportCharts";
import { ReportSummary } from "./ReportSummary";

function reportFixture() {
  return examReportOverviewSchema.parse({
    metadata: {
      reportId: "report",
      examSubjectId: "exam",
      examName: "Final",
      subjectName: "CSD201",
      semesterName: "Fall 2026",
      passScore: 15,
      generatedAt: "2026-12-06T08:00:00Z",
      releaseStatus: "Released",
      scheduleCount: 2,
      releasedScheduleCount: 2,
    },
    summary: {
      registered: 24,
      distinctStudents: 24,
      present: 20,
      absent: 4,
      notCheckedIn: 0,
      unknownAttendance: 0,
      notStarted: 4,
      active: 0,
      submitted: 20,
      cancelled: 0,
      gradingComplete: 20,
      needsManual: 0,
      ungraded: 0,
      unreviewedResults: 0,
      unconfirmedMarking: 0,
      eligibleScores: 20,
      passed: 15,
      failed: 5,
      participationRate: 20 / 24,
      passRate: 0.75,
      averageScore: 6.5,
      medianScore: 7,
      minimumScore: 0,
      maximumScore: 10,
      flaggedAttempts: 2,
      reportCount: 3,
      pendingReviews: 0,
      dismissedReviews: 2,
      invalidatedAttempts: 1,
      manualReports: 1,
      systemReports: 2,
    },
    histogram: [
      {
        label: "0–<5",
        lowerBound: 0,
        upperBound: 5,
        includesUpperBound: false,
        count: 5,
      },
      {
        label: "5–10",
        lowerBound: 5,
        upperBound: 10,
        includesUpperBound: true,
        count: 15,
      },
    ],
    rooms: [
      {
        id: "a",
        name: "Room A",
        registered: 12,
        present: 10,
        eligibleScores: 10,
        averageScore: 0,
        flaggedAttempts: 1,
      },
      {
        id: "b",
        name: "Room B",
        registered: 12,
        present: 10,
        eligibleScores: 10,
        averageScore: null,
        flaggedAttempts: 1,
      },
    ],
    shifts: [],
  });
}

describe("Report analysis", () => {
  afterEach(cleanup);
  it("uses aggregate report data and distinguishes raw thresholds from normalized scores", () => {
    const report = reportFixture();
    render(<ReportCharts report={report} />);
    expect(
      screen.getByRole("img", { name: "15 passed, 5 failed" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("75%")).toHaveLength(2);
    expect(
      screen.getByText("Raw pass threshold: 15 points"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /Score distribution:.*5.*15/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Attendance" }),
    ).toBeInTheDocument();
    expect(screen.getByText("83.3%")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Grading progress" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Integrity overview" }),
    ).toBeInTheDocument();
  });

  it("preserves zero room averages and distinguishes missing room averages", () => {
    render(<ReportCharts report={reportFixture()} />);
    expect(
      within(screen.getByRole("row", { name: /^Room A / })).getByText("0.0"),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("row", { name: /^Room B / })).getByText("—"),
    ).toBeInTheDocument();
  });

  it("shows honest empty states without NaN or misleading zero averages", () => {
    const report = reportFixture();
    Object.assign(report.summary, {
      eligibleScores: 0,
      passed: 0,
      failed: 0,
      averageScore: null,
      medianScore: null,
      minimumScore: null,
      maximumScore: null,
      passRate: null,
    });
    report.rooms = [];
    report.histogram = [];
    const { container } = render(
      <>
        <ReportSummary report={report} shiftName="Final" roomCount={2} />
        <ReportCharts report={report} />
      </>,
    );
    expect(
      screen.getByText("No reviewed scores are available yet."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "No reviewed scores" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Room-level statistics are not available for this report.",
      ),
    ).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/NaN|Infinity/);
    expect(screen.getByText("Average /10").parentElement).toHaveTextContent(
      "—",
    );
  });
});
