import { describe, expect, it } from "vitest";
import writeXlsxFile from "write-excel-file/browser";
import { readFileBytes, readWorkbookSheets } from "@/lib/excelSheetImport";
import { strToU8, unzipSync, zipSync } from "fflate";
import { ACCOUNT_SHEETS, createCombinedAccountTemplate, splitAccountWorkbook, withoutRows } from "./accountImportWorkbook";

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

describe("withoutRows", () => {
  it("empties the skipped rows, keeps the other row numbers and drops their photos", async () => {
    const source = await book({
      Students: [
        headers("Student"),
        ["SE1", "An", "an@fpt.edu.vn", "SE", "K20", 2026, null, null, null],
        ["SE2", "Binh", "not-an-email", "SE", "K20", 2026, null, null, null],
        ["SE3", "Chi", "chi@fpt.edu.vn", "SE", "K20", 2026, null, null, null],
      ],
    });
    const photos = new Blob([zipSync({ "SE1.jpg": strToU8("a"), "photos/se2.PNG": strToU8("b"), "SE3.png": strToU8("c") })]);
    const result = await withoutRows(source, "Student", [3], photos);
    expect(result.skippedCodes).toEqual(["SE2"]);
    const rows = (await read(result.file))[0].rows;
    expect(rows[1][0]).toBe("SE1");
    expect(rows[2]).toEqual([]);
    expect(rows[3][0]).toBe("SE3");
    expect(Object.keys(unzipSync(new Uint8Array(await readFileBytes(result.photos!)))).sort()).toEqual(["SE1.jpg", "SE3.png"]);
  });

  it("refuses a role whose sheet layout is not known", async () => {
    await expect(withoutRows(new Blob(), "Staff", [2])).rejects.toThrow(/cannot be skipped for Staff/);
  });
});
