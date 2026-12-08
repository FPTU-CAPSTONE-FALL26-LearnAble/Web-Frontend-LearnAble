import writeXlsxFile, {
  type CellObject,
  type SheetData,
} from "write-excel-file/browser";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import {
  reportChartGroups,
  scoreDistribution,
  type ReportOverview,
  type ReportStudent,
  type ReportIncident,
} from "./reportAnalysis";

const C = {
  navy: "#0f172a",
  orange: "#f26f21",
  blue: "#176eb4",
  green: "#16a34a",
  red: "#dc2626",
  grey: "#64748b",
  line: "#e2e8f0",
  white: "#ffffff",
};
const palette = [C.blue, C.orange, C.grey, C.red, C.green];
const xml = (value: unknown) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
const timestamp = (value: string | null | undefined) =>
  value
    ? new Date(value).toLocaleString("en-GB", {
        timeZone: "Asia/Ho_Chi_Minh",
        hour12: false,
      })
    : "—";
const cell = (value: string | number | null | undefined): CellObject => ({
  value: value ?? "—",
  type: typeof value === "number" ? Number : String,
  textColor: C.navy,
  format:
    typeof value === "number"
      ? Number.isInteger(value)
        ? "0"
        : "0.00"
      : undefined,
  wrap: true,
  alignVertical: "top",
});
function table(
  title: string,
  description: string,
  headers: string[],
  rows: (string | number | null | undefined)[][],
): SheetData {
  const banner = (text: string, title = false): SheetData[number] => [
    {
      value: text,
      columnSpan: headers.length,
      height: title ? 30 : 24,
      fontSize: title ? 14 : 10,
      fontWeight: title ? "bold" : undefined,
      textColor: title ? C.white : C.grey,
      backgroundColor: title ? C.navy : undefined,
      wrap: true,
    },
    ...Array<null>(headers.length - 1).fill(null),
  ];
  return [
    [],
    banner(title, true),
    banner(description),
    [],
    [],
    headers.map((value) => ({
      value,
      fontWeight: "bold",
      backgroundColor: C.orange,
      textColor: C.navy,
      height: 25,
      align: "center",
      alignVertical: "center",
      wrap: true,
    })),
    ...rows.map((row, i) =>
      row.map((value) => ({
        ...cell(value),
        backgroundColor: i % 2 ? C.line : C.white,
        height: Math.min(
          400,
          Math.max(
            28,
            ...row.map((v) =>
              typeof v === "string" ? Math.ceil(v.length / 65) * 14 : 28,
            ),
          ),
        ),
      })),
    ),
  ];
}

type ChartSpec = {
  title: string;
  kind: "bar" | "doughnut";
  start: number;
  rows: { label: string; count: number }[];
  colors?: string[];
  from: [number, number];
  to: [number, number];
};
const NS = "http://schemas.openxmlformats.org";
function nativeChart(spec: ChartSpec) {
  const n = spec.rows.length,
    last = spec.start + n - 1;
  const cache = (numeric: boolean) =>
    `<c:${numeric ? "numRef" : "strRef"}><c:f>'Chart data'!$${numeric ? "B" : "A"}$${spec.start}:$${numeric ? "B" : "A"}$${last}</c:f><c:${numeric ? "numCache" : "strCache"}>${numeric ? "<c:formatCode>0</c:formatCode>" : ""}<c:ptCount val="${n}"/>${spec.rows.map((r, i) => `<c:pt idx="${i}"><c:v>${xml(numeric ? r.count : r.label)}</c:v></c:pt>`).join("")}</c:${numeric ? "numCache" : "strCache"}></c:${numeric ? "numRef" : "strRef"}>`;
  const series = `<c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>Students</c:v></c:tx>${spec.kind === "bar" ? `<c:spPr><a:solidFill><a:srgbClr val="${C.blue.slice(1)}"/></a:solidFill></c:spPr>` : spec.rows.map((_, i) => `<c:dPt><c:idx val="${i}"/><c:spPr><a:solidFill><a:srgbClr val="${(spec.colors?.[i] ?? palette[i % palette.length]).slice(1)}"/></a:solidFill></c:spPr></c:dPt>`).join("")}<c:cat>${cache(false)}</c:cat><c:val>${cache(true)}</c:val></c:ser>`;
  const labels = "";
  const chart =
    spec.kind === "bar"
      ? `<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>${series}${labels}<c:gapWidth val="55"/><c:axId val="1"/><c:axId val="2"/></c:barChart><c:catAx><c:axId val="1"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:axPos val="b"/><c:tickLblPos val="nextTo"/><c:txPr><a:bodyPr rot="-2700000"/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900"/></a:pPr><a:endParaRPr lang="en-GB"/></a:p></c:txPr><c:crossAx val="2"/><c:crosses val="autoZero"/><c:lblOffset val="100"/></c:catAx><c:valAx><c:axId val="2"/><c:scaling><c:orientation val="minMax"/><c:min val="0"/></c:scaling><c:axPos val="l"/><c:majorGridlines/><c:numFmt formatCode="0" sourceLinked="0"/><c:tickLblPos val="nextTo"/><c:crossAx val="1"/><c:crosses val="autoZero"/><c:crossBetween val="between"/><c:majorUnit val="${Math.max(1, Math.ceil(Math.max(0, ...spec.rows.map((row) => row.count)) / 5))}"/></c:valAx>`
      : `<c:doughnutChart><c:varyColors val="1"/>${series}${labels}<c:firstSliceAng val="270"/><c:holeSize val="65"/></c:doughnutChart>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><c:chartSpace xmlns:c="${NS}/drawingml/2006/chart" xmlns:a="${NS}/drawingml/2006/main"><c:lang val="en-GB"/><c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1200" b="1"/></a:pPr><a:r><a:t>${xml(spec.title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>${chart}</c:plotArea>${spec.kind === "doughnut" ? '<c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend>' : ""}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>`;
}

export async function createReportWorkbook(
  report: ReportOverview,
  students: ReportStudent[],
  incidents: ReportIncident[],
  shiftName: string,
): Promise<Blob> {
  const s = report.summary,
    m = report.metadata,
    groups = reportChartGroups(report, students),
    distribution = scoreDistribution(students);
  if (distribution.missing)
    throw new Error(
      `${distribution.missing} eligible scores are missing valid normalized values.`,
    );
  const specs: ChartSpec[] = [];
  const chartRows: (string | number)[][] = [];
  const add = (
    title: string,
    kind: ChartSpec["kind"],
    rows: ChartSpec["rows"],
    from: ChartSpec["from"],
    to: ChartSpec["to"],
    colors?: string[],
  ) => {
    const total = rows.reduce((sum, row) => sum + row.count, 0);
    const chartValues = rows.map((row) => ({
      ...row,
      label:
        kind === "doughnut"
          ? `${row.label} · ${row.count} (${total ? ((row.count / total) * 100).toFixed(0) + "%" : "—"})`
          : row.label,
    }));
    chartRows.push([title, "Count"]);
    specs.push({
      title,
      kind,
      rows: chartValues,
      start: 7 + chartRows.length,
      from,
      to,
      colors,
    });
    chartRows.push(...chartValues.map((row) => [row.label, row.count]), [
      "",
      "",
    ]);
  };
  add(
    "Score distribution · 0.5-point bands",
    "bar",
    distribution.bins,
    [0, 4],
    [12, 23],
  );
  add(
    "Pass and fail",
    "doughnut",
    groups.outcome,
    [0, 24],
    [6, 41],
    [C.green, C.red],
  );
  add(
    "Attendance",
    "doughnut",
    groups.attendance,
    [6, 24],
    [12, 41],
    [C.green, C.red, C.orange, C.grey],
  );
  add(
    "Grading progress",
    "doughnut",
    groups.grading,
    [0, 42],
    [6, 59],
    [C.green, C.orange, C.grey],
  );
  add(
    "Integrity review outcomes",
    "doughnut",
    groups.integrity,
    [6, 42],
    [12, 59],
    [C.orange, C.green, C.red],
  );
  const overview = [
    ["Shift", shiftName],
    ["Subject", m.subjectName],
    ["Semester", m.semesterName],
    ["Result release", m.releaseStatus],
    ["Generated (UTC+07)", timestamp(m.generatedAt)],
    ["Registered", s.registered],
    ["Present", s.present],
    ["Absent", s.absent],
    ["Submitted", s.submitted],
    ["Grading complete", s.gradingComplete],
    ["Eligible scores", s.eligibleScores],
    ["Average /10", s.averageScore],
    ["Median /10", s.medianScore],
    ["Lowest /10", s.minimumScore],
    ["Highest /10", s.maximumScore],
    [
      "Pass rate (%)",
      s.passRate == null ? null : Math.round(s.passRate * 10000) / 100,
    ],
    ["Passed", s.passed],
    ["Failed", s.failed],
    ["Raw pass threshold", m.passScore],
    ["Flagged attempts", s.flaggedAttempts],
    ["Pending reviews", s.pendingReviews],
    ["Dismissed reviews", s.dismissedReviews],
    ["Invalidated", s.invalidatedAttempts],
    ["Exported student rows", students.length],
    ["Exported incidents", incidents.length],
    [
      "Scope",
      "All rooms and students of this shift. Page search filters do not limit the export.",
    ],
    [
      "Score basis",
      "Only score-eligible results; normalized score = raw score / maximum score × 10. Bands include lower bounds; the final band includes 10.",
    ],
    [
      "Chart interpretation",
      "Attendance uses registered students. Grading includes submitted students only. Integrity uses review outcomes; manual/system report counts are not mixed with attempts.",
    ],
  ];
  const source = `/api/v1/exam-subjects/${m.examSubjectId}/report · Shift ${students[0]?.shiftId ?? "selected shift"}`;
  const blankCharts: SheetData = [
    [],
    [
      {
        value: `LearnAble | ${shiftName}`,
        columnSpan: 12,
        fontSize: 14,
        fontWeight: "bold",
        height: 30,
        textColor: C.navy,
      },
      ...Array<null>(11).fill(null),
    ],
    [
      {
        value: "Exam analysis · Scores normalized to 10 · Native Excel charts",
        columnSpan: 12,
        height: 24,
      },
      ...Array<null>(11).fill(null),
    ],
    ...Array.from({ length: 59 }, () => [{ value: "", height: 20 }]),
  ];
  const sheets = [
    {
      sheet: "Overview",
      data: table(
        "LearnAble | Exam report",
        source,
        ["Metric", "Value"],
        overview,
      ),
      columns: [{ width: 30 }, { width: 100 }],
    },
    {
      sheet: "Charts",
      data: blankCharts,
      columns: Array.from({ length: 12 }, () => ({ width: 12 })),
    },
    {
      sheet: "Students",
      data: table(
        "Student results",
        source,
        [
          "Student code",
          "Student name",
          "Room",
          "Seat",
          "Attendance",
          "Attempt status",
          "Grading status",
          "Raw score",
          "Maximum",
          "Score /10",
          "Score eligible",
          "Result",
          "Integrity",
          "Reports",
          "Participation",
        ],
        students.map((r) => [
          r.studentCode,
          r.studentName,
          r.roomName,
          r.seatCode,
          r.attendanceStatus,
          r.attemptStatus,
          r.gradingStatus,
          r.totalScore,
          r.maxScore,
          r.normalizedScore ??
            (r.totalScore != null && r.maxScore
              ? (r.totalScore / r.maxScore) * 10
              : null),
          r.scoreEligible ? "Yes" : "No",
          !r.scoreEligible || r.passed == null
            ? "Not eligible"
            : r.passed
              ? "Passed"
              : "Failed",
          r.integrityStatus,
          r.reportCount,
          r.participationStatus,
        ]),
      ),
      columns: [18, 28, 20, 10, 18, 18, 20, 12, 12, 12, 16, 16, 20, 10, 20].map(
        (width) => ({ width }),
      ),
    },
    {
      sheet: "Incidents",
      data: table(
        "Integrity incidents",
        source,
        [
          "Recorded (UTC+07)",
          "Student code",
          "Student name",
          "Room",
          "Source",
          "Kind",
          "Reason",
          "Signal status",
          "Duration (seconds)",
          "Integrity",
          "Decision reason",
        ],
        incidents.map((r) => [
          timestamp(r.createdAt),
          r.studentCode,
          r.studentName,
          r.roomName,
          r.source,
          r.reportKind,
          r.reason ?? r.reasonCode,
          r.signalStatus,
          r.durationSeconds,
          r.integrityStatus,
          r.decisionReason,
        ]),
      ),
      columns: [24, 18, 28, 20, 18, 18, 70, 18, 18, 20, 65].map((width) => ({
        width,
      })),
    },
    {
      sheet: "Rooms",
      data: table(
        "Room comparison",
        source,
        [
          "Room",
          "Registered",
          "Present",
          "Eligible scores",
          "Average /10",
          "Flagged attempts",
        ],
        report.rooms.map((r) => [
          r.name,
          r.registered,
          r.present,
          r.eligibleScores,
          r.averageScore,
          r.flaggedAttempts,
        ]),
      ),
      columns: [28, 18, 18, 20, 20, 22].map((width) => ({ width })),
    },
    {
      sheet: "Chart data",
      data: table(
        "Chart source data",
        "Derived from this report snapshot; each chart links to the corresponding rows below.",
        ["Category / score band", "Count"],
        chartRows,
      ),
      columns: [{ width: 45 }, { width: 18 }],
    },
  ];
  const blob = await writeXlsxFile(
    sheets.map((sheet) => ({
      ...sheet,
      stickyRowsCount: sheet.sheet === "Charts" ? 3 : 6,
      showGridLines: false,
      orientation: "landscape" as const,
    })),
    { fontFamily: "Calibri", fontSize: 10 },
  ).toBlob();
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  // Place filters before mergeCells/page setup, preserving worksheet schema order.
  for (const [number, column, length] of [
    [3, "N", students.length],
    [4, "K", incidents.length],
    [5, "F", report.rooms.length],
  ] as const) {
    const path = `xl/worksheets/sheet${number}.xml`;
    files[path] = strToU8(
      strFromU8(files[path]).replace(
        "</sheetData>",
        `</sheetData><autoFilter ref="A6:${column}${6 + length}"/>`,
      ),
    );
  }
  files["xl/worksheets/sheet2.xml"] = strToU8(
    strFromU8(files["xl/worksheets/sheet2.xml"]).replace(
      "</worksheet>",
      `<drawing xmlns:r="${NS}/officeDocument/2006/relationships" r:id="rIdCharts"/></worksheet>`,
    ),
  );
  files["xl/worksheets/_rels/sheet2.xml.rels"] = strToU8(
    `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rIdCharts" Type="${NS}/officeDocument/2006/relationships/drawing" Target="../drawings/reportCharts.xml"/></Relationships>`,
  );
  const position = (tag: string, pos: [number, number]) =>
    `<xdr:${tag}><xdr:col>${pos[0]}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${pos[1]}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:${tag}>`;
  files["xl/drawings/reportCharts.xml"] = strToU8(
    `<?xml version="1.0" encoding="UTF-8"?><xdr:wsDr xmlns:xdr="${NS}/drawingml/2006/spreadsheetDrawing" xmlns:a="${NS}/drawingml/2006/main">${specs.map((spec, i) => `<xdr:twoCellAnchor>${position("from", spec.from)}${position("to", spec.to)}<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 1}" name="${xml(spec.title)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="${NS}/drawingml/2006/chart"><c:chart xmlns:c="${NS}/drawingml/2006/chart" xmlns:r="${NS}/officeDocument/2006/relationships" r:id="rId${i + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`).join("")}</xdr:wsDr>`,
  );
  files["xl/drawings/_rels/reportCharts.xml.rels"] = strToU8(
    `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="${NS}/package/2006/relationships">${specs.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${NS}/officeDocument/2006/relationships/chart" Target="../charts/report${i + 1}.xml"/>`).join("")}</Relationships>`,
  );
  let types = strFromU8(files["[Content_Types].xml"]);
  const additions = [
    `<Override PartName="/xl/drawings/reportCharts.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`,
  ];
  specs.forEach((spec, i) => {
    files[`xl/charts/report${i + 1}.xml`] = strToU8(nativeChart(spec));
    additions.push(
      `<Override PartName="/xl/charts/report${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`,
    );
  });
  types = types.replace("</Types>", `${additions.join("")}</Types>`);
  files["[Content_Types].xml"] = strToU8(types);
  // Keep user-controlled text as string cells; it must never become an Excel formula.
  return new Blob([zipSync(files) as Uint8Array<ArrayBuffer>], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

export async function downloadReportWorkbook(
  report: ReportOverview,
  students: ReportStudent[],
  incidents: ReportIncident[],
  shiftName: string,
) {
  const blob = await createReportWorkbook(
    report,
    students,
    incidents,
    shiftName,
  );
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = `LearnAble-${shiftName.replace(/[^a-z0-9_-]/gi, "-").slice(0, 80)}-report.xlsx`;
    document.body.append(link);
    link.click();
    link.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
