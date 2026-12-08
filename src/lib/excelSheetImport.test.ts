import { describe, expect, it } from "vitest";
import { createTableWorkbook } from "./excelExport";
import {
  MAX_IMPORT_ROWS,
  excelDate,
  markDuplicates,
  parseImportRows,
  readFileBytes,
  readSheetRows,
  type ImportColumn,
} from "./excelSheetImport";

const columns: ImportColumn[] = [
  { header: "Code", key: "code", required: true },
  { header: "Name", key: "name", required: true, maxLength: 10 },
  { header: "Start date", key: "start", kind: "date" },
  { header: "Floor", key: "floor", kind: "integer" },
];

describe("readSheetRows", () => {
  it("reads back the text and numbers of a workbook written by the exporter", async () => {
    type Row = { code: string; name: string; seats: number };
    const blob = await createTableWorkbook<Row>({
      sheet: "Rooms",
      columns: [
        { header: "Code", value: (row) => row.code },
        { header: "Name", value: (row) => row.name },
        { header: "Seats", value: (row) => row.seats },
      ],
      rows: [
        { code: "R101", name: "Phòng máy & <Lab>", seats: 40 },
        { code: "R102", name: "", seats: 25 },
      ],
    });
    expect(await readSheetRows(await readFileBytes(blob))).toEqual([
      ["Code", "Name", "Seats"],
      ["R101", "Phòng máy & <Lab>", "40"],
      ["R102", "", "25"],
    ]);
  });

  it("refuses a file that is not a workbook", async () => {
    await expect(readSheetRows(new TextEncoder().encode("code,name\nA,B"))).rejects.toThrow(/could not be read as an Excel workbook/);
  });
});

describe("excelDate", () => {
  it("reads Excel day counts, ISO dates and day-first dates", () => {
    expect(excelDate("46272")).toBe("2026-09-07");
    expect(excelDate("2026-9-7")).toBe("2026-09-07");
    expect(excelDate("07/09/2026")).toBe("2026-09-07");
  });

  it("rejects dates that do not exist and plain words", () => {
    expect(excelDate("31/02/2026")).toBeNull();
    expect(excelDate("next week")).toBeNull();
  });
});

describe("parseImportRows", () => {
  it("matches headings loosely, skips blank rows and keeps sheet row numbers", () => {
    const result = parseImportRows(
      [
        [" code ", "NAME", "start_date", "Floor", "Ignored"],
        ["SE", "Software", "46272", "2.0", "x"],
        [],
        ["AI", "AI", "", "", ""],
      ],
      columns,
    );
    expect(result.problems).toEqual([]);
    expect(result.rows).toEqual([
      { rowNumber: 2, values: { code: "SE", name: "Software", start: "2026-09-07", floor: "2" }, errors: [] },
      { rowNumber: 4, values: { code: "AI", name: "AI", start: "", floor: "" }, errors: [] },
    ]);
  });

  it("lists every mistake on the row that has it", () => {
    const { rows } = parseImportRows([["Code", "Name", "Start date", "Floor"], ["", "A very long name", "soon", "two"]], columns);
    expect(rows[0].errors).toEqual([
      "Code is required.",
      "Name must be 10 characters or fewer.",
      "Start date must be a date such as 2026-09-01.",
      "Floor must be a whole number.",
    ]);
  });

  it("stops at a missing required column, an empty sheet or too many rows", () => {
    expect(parseImportRows([["Code"], ["SE"]], columns).problems[0]).toMatch(/^Missing column: Name\./);
    expect(parseImportRows([], columns).problems).toEqual(["The first sheet is empty."]);
    expect(parseImportRows([["Code", "Name"]], columns).problems).toEqual(["The sheet has headings but no rows to import."]);
    const many = [["Code", "Name"], ...Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, index) => [`C${index}`, "N"])];
    expect(parseImportRows(many, columns).problems[0]).toMatch(/Import at most 500 rows/);
  });
});

describe("markDuplicates", () => {
  it("marks the later row, ignoring case", () => {
    const { rows } = parseImportRows([["Code", "Name"], ["SE", "A"], ["se", "B"]], columns);
    markDuplicates(rows, (values) => values.code, "Code");
    expect(rows.map((row) => row.errors)).toEqual([[], ["Code repeats row 2."]]);
  });
});
