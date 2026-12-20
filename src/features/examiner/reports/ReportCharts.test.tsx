import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { reportFixture } from "./reportFixture.test-helper";
import { ReportCharts } from "./ReportCharts";
import type { ReportStudent } from "./reportAnalysis";
import { ReportSummary } from "./ReportSummary";
import userEvent from "@testing-library/user-event";


describe("Report analysis", () => {
  afterEach(cleanup);
  it("uses aggregate report data and distinguishes raw thresholds from normalized scores", () => {
    const report = reportFixture();
    render(<ReportCharts report={report} />);
    expect(
      screen.getByRole("img", { name: "15 passed, 5 failed" }),
    ).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Pass and fail" })).getAllByText("75%")).toHaveLength(2);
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

  it("offers the exact plotted score bands as an expandable data table", async () => {
    const report = reportFixture();
    render(<ReportCharts report={report} />);
    await userEvent.click(screen.getByText("View score distribution data"));
    const table = screen.getByRole("table", { name: /Score distribution data/ });
    for (const bin of report.histogram) {
      const row = within(table).getByRole("row", { name: new RegExp(`^${String(bin.label).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} `) });
      expect(within(row).getByRole("cell", { name: String(bin.count) })).toBeInTheDocument();
    }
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
  it("renders 0.5-point score bands and three disjoint donut charts", () => {
    const students = [0, 0.5, 9.5, 10].map(normalizedScore => ({ normalizedScore, scoreEligible: true, attemptStatus: "Submitted", gradingStatus: "Complete" })) as ReportStudent[];
    render(<ReportCharts report={reportFixture()} students={students} />);
    expect(screen.getByRole("img", { name: /Score distribution: 0.0–<0.5: 1, 0.5–<1.0: 1/ })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Score distribution:.*9.5–10: 2/ })).toBeInTheDocument();
    for (const title of ["Attendance", "Grading progress", "Integrity overview"]) expect(within(screen.getByRole("region", { name: title })).getByRole("img")).toBeInTheDocument();
  });

  it("removes summary footnotes and uses an orange shift title", () => {
    render(<ReportSummary report={reportFixture()} shiftName="CSD201 Final" roomCount={2} />);
    expect(screen.getByRole("heading", { name: "CSD201 Final" })).toHaveClass("text-primary");
    expect(screen.queryByText(/eligible scores|present ·|submitted|passed ·|pending reviews/)).not.toBeInTheDocument();
  });

});
