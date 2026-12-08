import { describe, expect, it } from "vitest";
import writeXlsxFile from "write-excel-file/browser";
import { readFileBytes, readWorkbookSheets } from "@/lib/excelSheetImport";
import { ACCOUNT_SHEETS, createCombinedAccountTemplate, splitAccountWorkbook } from "./accountImportWorkbook";

type Value = string | number | null;
const book = (sheets: Record<string, Value[][]>) =>
  writeXlsxFile(
    Object.entries(sheets).map(([sheet, rows]) => ({
      sheet,
      data: rows.map((row) => row.map((value) => (value === null ? null : typeof value === "number" ? { value, type: Number } : { value, type: String }))),
    })),
  ).toBlob();
const headers = (role: string) => [...ACCOUNT_SHEETS.find((entry) => entry.role === role)!.headers];
const read = async (file: Blob) => readWorkbookSheets(await readFileBytes(file));

describe("createCombinedAccountTemplate", () => {
  it("has instructions and one headed sheet per role", async () => {
    const sheets = await read(await createCombinedAccountTemplate());
    expect(sheets.map((sheet) => sheet.name)).toEqual(["Instructions", "Students", "Lecturers", "Examiners"]);
    expect(sheets[1].rows).toEqual([headers("Student")]);
    expect(sheets[3].rows).toEqual([headers("Examiner")]);
  });
});

describe("splitAccountWorkbook", () => {
  it("makes one single-role workbook per filled sheet and keeps row numbers", async () => {
    const parts = await splitAccountWorkbook(
      await book({
        Instructions: [["Read me"]],
        Students: [headers("Student"), ["SE1", "An", "an@fpt.edu.vn", "SE", "K20", 2026, 38000, "Male", "0900000001"]],
        Lecturers: [headers("Lecturer")],
        Examiners: [headers("Examiner"), [null, null, null, null, null, null], ["EX1", "Binh", "binh@fpt.edu.vn", "1990-05-01", "Female", null]],
      }),
    );
    expect(parts.map((part) => [part.role, part.sheet, part.rowCount, part.file.name])).toEqual([
      ["Student", "Students", 1, "Students.xlsx"],
      ["Examiner", "Examiners", 1, "Examiners.xlsx"],
    ]);
    const students = await read(parts[0].file);
    expect(students.map((sheet) => sheet.name)).toEqual(["Students"]);
    // IntakeYear stays a number; a real Excel date becomes yyyy-mm-dd text.
    expect(students[0].rows[1]).toEqual(["SE1", "An", "an@fpt.edu.vn", "SE", "K20", "2026", "2004-01-14", "Male", "0900000001"]);
    const examiners = await read(parts[1].file);
    expect(examiners[0].rows).toEqual([headers("Examiner"), [], ["EX1", "Binh", "binh@fpt.edu.vn", "1990-05-01", "Female"]]);
  });

  it("refuses changed headings, stray columns and a workbook with no rows", async () => {
    await expect(splitAccountWorkbook(await book({ Students: [["Code", "Name"], ["SE1", "An"]] }))).rejects.toThrow(/Sheet "Students": row 1 must hold exactly the template headings/);
    await expect(splitAccountWorkbook(await book({ Examiners: [headers("Examiner"), ["EX1", "B", "b@x.vn", null, null, null, "extra"]] }))).rejects.toThrow(/remove the values outside the template columns/);
    await expect(splitAccountWorkbook(await createCombinedAccountTemplate())).rejects.toThrow(/No account rows were found/);
  });
});
