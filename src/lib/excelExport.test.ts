// @vitest-environment node
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { createTableWorkbook, createWorkbook, exportFileName, type ExportColumn } from "./excelExport";

type Row = { code: string; name: string | null; seats: number };
const columns: ExportColumn<Row>[] = [
  { header: "Code", value: (row) => row.code },
  { header: "Name", value: (row) => row.name },
  { header: "Seats", value: (row) => row.seats },
];

async function sheetXml(rows: Row[], sheet = "Rooms") {
  const blob = await createTableWorkbook({ sheet, columns, rows });
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const text = (path: string) => (files[path] ? strFromU8(files[path]) : "");
  return { sheet: text("xl/worksheets/sheet1.xml"), strings: text("xl/sharedStrings.xml"), workbook: text("xl/workbook.xml") };
}

describe("createTableWorkbook", () => {
  it("writes a header row and one row per item, with numbers as numbers", async () => {
    const xml = await sheetXml([
      { code: "R101", name: "Lab A", seats: 40 },
      { code: "R102", name: null, seats: 25 },
    ]);
    const all = xml.sheet + xml.strings;
    for (const text of ["Code", "Name", "Seats", "R101", "Lab A", "R102"]) expect(all).toContain(text);
    expect(xml.sheet.match(/<row /g)).toHaveLength(3);
    expect(xml.sheet).toMatch(/<v>40<\/v>/);
    expect(xml.workbook).toContain('name="Rooms"');
  });

  it("never turns typed text into a formula", async () => {
    const xml = await sheetXml([{ code: "=HYPERLINK(\"http://evil\")", name: "+1+1", seats: 1 }]);
    expect(xml.sheet).not.toContain("<f>");
    expect(xml.sheet + xml.strings).toContain("=HYPERLINK(");
  });

  it("gives the sheet a name Excel accepts", async () => {
    const xml = await sheetXml([{ code: "A", name: "B", seats: 1 }], "Exam rooms: Hall [A/B] with a very long name indeed");
    const name = /<sheet name="([^"]*)"/.exec(xml.workbook)?.[1] ?? "";
    expect(name.length).toBeLessThanOrEqual(31);
    expect(name).not.toMatch(/[[\]:*?/\\]/);
  });
});

describe("createWorkbook", () => {
  it("writes several sheets that read back with their names and values", async () => {
    const blob = await createWorkbook([
      { sheet: "Curriculums", columns: [{ header: "Code", value: () => "SE20" }, { header: "Version", value: () => "1.0" }, { header: "Intake year", value: () => 2023 }], rows: [{}] },
      { sheet: "Subject mapping", columns: [{ header: "Curriculum code", value: () => "SE20" }, { header: "Suggested semester", value: () => 2 }], rows: [{}] },
    ]);
    const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
    const text = (path: string) => strFromU8(files[path]);
    expect(text("xl/workbook.xml")).toMatch(/name="Curriculums".*name="Subject mapping"/s);
    // "1.0" stays text: as a number it would read back as 1.
    expect(text("xl/sharedStrings.xml")).toContain("<t>1.0</t>");
    expect(text("xl/worksheets/sheet1.xml")).toContain("<v>2023</v>");
    expect(text("xl/worksheets/sheet2.xml")).toContain("<v>2</v>");
  });
});

describe("exportFileName", () => {
  it("is safe for a file system and carries the date", () => {
    expect(exportFileName("Student profiles / K18", new Date("2026-12-07T10:00:00Z"))).toBe("LearnAble-Student-profiles-K18-2026-12-07.xlsx");
    expect(exportFileName("  ", new Date("2026-01-02T00:00:00Z"))).toBe("LearnAble-data-2026-01-02.xlsx");
  });
});
