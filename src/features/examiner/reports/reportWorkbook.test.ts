// @vitest-environment node
import { describe, expect, it } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import { createReportWorkbook } from "./reportWorkbook";
import {
  scoreDistribution,
  reportChartGroups,
  type ReportStudent,
} from "./reportAnalysis";
import { reportFixture } from "./reportFixture.test-helper";
const students = [0, 0.49, 0.5, 9.5, 10].map((normalizedScore, i) => ({
  studentCode: `SE${i}`,
  studentName: i ? "Student" : "=HYPERLINK(test)",
  normalizedScore,
  scoreEligible: true,
  attemptStatus: "Submitted",
  gradingStatus: "Complete",
  passed: normalizedScore >= 5,
  reportCount: 0,
})) as ReportStudent[];
describe("report workbook and score analysis", () => {
  it("counts server-finalized eligible absence zeros without treating unfinished students as zero", () => {
    const finalized = { attemptId: null, attemptStatus: null, gradingStatus: null, participationStatus: "Absent", scoreEligible: true, totalScore: 0, maxScore: 10 } as ReportStudent;
    const pending = { ...finalized, gradingStatus: null, scoreEligible: false, totalScore: null };
    expect(scoreDistribution([finalized, pending]).bins[0].count).toBe(1);
    expect(reportChartGroups(reportFixture(), [finalized, pending]).grading[0].count).toBe(1);
  });
  it("assigns boundaries once, includes score 10, and skips ineligible results", () => {
    const result = scoreDistribution([
      ...students,
      { scoreEligible: false, normalizedScore: 4 } as ReportStudent,
    ]);
    expect(result.bins).toHaveLength(20);
    expect(result.count).toBe(5);
    expect(result.bins[0].count).toBe(2);
    expect(result.bins[1].count).toBe(1);
    expect(result.bins[19].count).toBe(2);
    expect(result.missing).toBe(0);
  });
  it("normalizes raw scores and flags missing eligible scores", () => {
    const result = scoreDistribution([
      { scoreEligible: true, totalScore: 15, maxScore: 20 },
      { scoreEligible: true, normalizedScore: null },
      { scoreEligible: true, normalizedScore: 11 },
    ] as ReportStudent[]);
    expect(result.bins[15].count).toBe(1);
    expect(result.missing).toBe(2);
  });
  it("does not double-count reviewed work in grading percentages", () => {
    const rows = reportChartGroups(reportFixture(), [
      ...students,
      { attemptStatus: "Active", gradingStatus: "Complete" } as ReportStudent,
    ]).grading;
    expect(rows.reduce((sum, row) => sum + row.count, 0)).toBe(students.length);
  });
  it("exports all data tabs and five editable charts linked to their source cells", async () => {
    const blob = await createReportWorkbook(
      reportFixture(),
      students,
      [],
      "CSD201 Final & review",
    );
    const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
    const workbook = strFromU8(files["xl/workbook.xml"]);
    for (const sheet of [
      "Overview",
      "Charts",
      "Students",
      "Incidents",
      "Rooms",
      "Chart data",
    ])
      expect(workbook).toContain(`name="${sheet}"`);
    expect(
      Object.keys(files).filter((path) =>
        /^xl\/charts\/report\d.xml$/.test(path),
      ),
    ).toHaveLength(5);
    const chart = strFromU8(files["xl/charts/report1.xml"]);
    expect(chart).toContain("'Chart data'!$A$8:$A$27");
    expect(chart).toContain('<c:ptCount val="20"/>');
    expect(strFromU8(files["xl/charts/report2.xml"])).toContain(
      "<c:doughnutChart>",
    );
    expect(strFromU8(files["xl/drawings/reportCharts.xml"])).toContain(
      "Score distribution",
    );
    const studentXml = strFromU8(files["xl/worksheets/sheet3.xml"]);
    expect(studentXml).not.toContain("<f>");
    if (process.env.LEARNABLE_REPORT_SAMPLE) {
      const { writeFileSync, mkdirSync } = await import("node:fs");
      mkdirSync("output/playwright", { recursive: true });
      writeFileSync(
        "output/playwright/report-sample.xlsx",
        new Uint8Array(await blob.arrayBuffer()),
      );
    }
  });
});
