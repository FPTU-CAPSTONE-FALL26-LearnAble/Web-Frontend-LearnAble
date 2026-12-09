import { ImportFileError, excelDate, readFileBytes, readWorkbookSheets } from "@/lib/excelSheetImport";

/**
 * One workbook for every account role. The Backend takes one role per upload and
 * refuses a file with rows on more than one account sheet, so the combined workbook
 * is split here into one single-role workbook per sheet and each is previewed as its
 * own batch. Sheet names and headings must stay exactly what the Backend's
 * `AccountImportWorkbook` expects.
 */
export const ACCOUNT_SHEETS = [
  { role: "Student", sheet: "Students", headers: ["UserCode", "FullName", "Email", "MajorCode", "CurriculumCode", "IntakeYear", "DateOfBirth", "Gender", "Phone"] },
  { role: "Lecturer", sheet: "Lecturers", headers: ["UserCode", "FullName", "Email", "DepartmentCode", "AcademicRank", "OfficeRoom", "HireDate", "DateOfBirth", "Gender", "Phone"] },
  { role: "Examiner", sheet: "Examiners", headers: ["UserCode", "FullName", "Email", "DateOfBirth", "Gender", "Phone"] },
] as const;

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const DATE_FIELDS = new Set(["DateOfBirth", "HireDate"]);
const INSTRUCTIONS = [
  "LEARNABLE | ACCOUNT IMPORT, ALL ROLES",
  "Fill the Students, Lecturers and Examiners sheets as needed. A sheet with no rows is skipped.",
  "Keep row 1 of every sheet unchanged. Maximum 1,000 rows per sheet. No formulas or passwords.",
  "Required on every sheet: UserCode, FullName, Email. Students also need MajorCode, CurriculumCode and IntakeYear.",
  "Dates: yyyy-mm-dd. Gender: Male, Female or Other. Format phone numbers and account codes as Text so leading zeros are kept.",
  "Each sheet is checked and confirmed as its own batch. To pick codes from a list, use the single-role templates instead.",
];

type Cell = { value: string | number; type: StringConstructor | NumberConstructor; fontWeight?: "bold" } | null;

const writeBook = async (sheets: { sheet: string; data: Cell[][]; widths: number[] }[]): Promise<Blob> => {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  return writeXlsxFile(
    sheets.map(({ sheet, data, widths }) => ({ sheet, data, columns: widths.map((width) => ({ width })), stickyRowsCount: 1 })),
    { fontFamily: "Calibri", fontSize: 11 },
  ).toBlob();
};

const heading = (headers: readonly string[]): Cell[] => headers.map((value) => ({ value, type: String, fontWeight: "bold" as const }));

/** The empty workbook staff fill in: instructions, then one sheet per role. */
export const createCombinedAccountTemplate = (): Promise<Blob> =>
  writeBook([
    { sheet: "Instructions", data: INSTRUCTIONS.map((line) => [{ value: line, type: String }]), widths: [120] },
    ...ACCOUNT_SHEETS.map(({ sheet, headers }) => ({ sheet, data: [heading(headers)], widths: headers.map(() => 24) })),
  ]);

/**
 * Writes one account sheet as its own single-role workbook, as the Backend reads it.
 * Rows listed in `skip` (Excel row numbers, the heading being row 1) are left empty
 * rather than removed, so every other row keeps the number staff see in their file.
 */
async function sheetFile(rows: string[][], sheet: string, headers: readonly string[], skip: ReadonlySet<number> = new Set()): Promise<File> {
  const body = rows.slice(1);
  const first = [...(rows[0] ?? [])];
  while (first.length && !first[first.length - 1]) first.pop();
  if (first.length !== headers.length || headers.some((header, index) => first[index] !== header)) {
    throw new ImportFileError(`Sheet "${sheet}": row 1 must hold exactly the template headings (${headers.join(", ")}).`);
  }
  if (body.some((cells) => cells.slice(headers.length).some(Boolean))) {
    throw new ImportFileError(`Sheet "${sheet}": remove the values outside the template columns.`);
  }
  const data: Cell[][] = [
    heading(headers),
    ...body.map((cells, index) =>
      headers.map((field, column): Cell => {
        const raw = skip.has(index + 2) ? "" : (cells[column] ?? "");
        if (!raw) return null;
        // The Backend reads IntakeYear as a number and everything else as text.
        if (field === "IntakeYear" && /^\d+$/.test(raw)) return { value: Number(raw), type: Number };
        // A real Excel date arrives as a day count.
        if (DATE_FIELDS.has(field) && /^\d+(\.\d+)?$/.test(raw)) return { value: excelDate(raw) ?? raw, type: String };
        return { value: raw, type: String };
      }),
    ),
  ];
  const blob = await writeBook([{ sheet, data, widths: headers.map(() => 24) }]);
  return new File([blob], `${sheet}.xlsx`, { type: XLSX });
}

export type AccountImportPart = { role: string; sheet: string; rowCount: number; file: File };

/**
 * Splits the combined workbook into one upload per role that has rows. A row keeps
 * its row number, so the Backend's review points at the row staff see in their file.
 */
export async function splitAccountWorkbook(file: Blob): Promise<AccountImportPart[]> {
  const sheets = await readWorkbookSheets(await readFileBytes(file));
  const parts: AccountImportPart[] = [];
  for (const { role, sheet, headers } of ACCOUNT_SHEETS) {
    const rows = sheets.find((candidate) => candidate.name === sheet)?.rows;
    if (!rows) continue;
    const body = rows.slice(1);
    const rowCount = body.filter((cells) => cells.some(Boolean)).length;
    if (!rowCount) continue;
    const file = await sheetFile(rows, sheet, headers);
    parts.push({ role, sheet, rowCount, file });
  }
  if (!parts.length) {
    throw new ImportFileError("No account rows were found. Fill the Students, Lecturers or Examiners sheet of the all-roles template.");
  }
  return parts;
}

/** Roles whose rows can be skipped: their sheet layout is known here. */
export const canSkipRows = (role: string) => ACCOUNT_SHEETS.some((entry) => entry.role === role);

/**
 * The Backend commits only an error-free batch. To import the valid rows of a file
 * that has errors, the rows with errors are emptied out of the role's sheet and the
 * file is checked again. Photos of skipped students are taken out of the ZIP too:
 * the Backend refuses a photo that no row matches.
 */
export async function withoutRows(
  source: Blob,
  role: string,
  rowNumbers: readonly number[],
  photos?: Blob | null,
): Promise<{ file: File; photos: File | null; skippedCodes: string[] }> {
  const entry = ACCOUNT_SHEETS.find((candidate) => candidate.role === role);
  if (!entry) throw new ImportFileError(`Rows cannot be skipped for ${role} imports.`);
  const sheets = await readWorkbookSheets(await readFileBytes(source));
  const rows = sheets.find((candidate) => candidate.name === entry.sheet)?.rows;
  if (!rows) throw new ImportFileError(`The file has no "${entry.sheet}" sheet.`);
  const skip = new Set(rowNumbers);
  const codeColumn = entry.headers.indexOf("UserCode");
  const skippedCodes = [...skip].map((row) => rows[row - 1]?.[codeColumn]?.trim() ?? "").filter(Boolean);
  const file = await sheetFile(rows, entry.sheet, entry.headers, skip);
  if (!photos) return { file, photos: null, skippedCodes };
  const { unzipSync, zipSync } = await import("fflate");
  const skippedPhoto = new Set(skippedCodes.map((code) => code.toLowerCase()));
  const kept = Object.fromEntries(
    Object.entries(unzipSync(new Uint8Array(await readFileBytes(photos)))).filter(([name]) => {
      const base = name.split("/").pop() ?? name;
      return !skippedPhoto.has(base.replace(/\.[^.]+$/, "").toLowerCase());
    }),
  );
  const zipped = zipSync(kept);
  return { file, photos: new File([zipped], "photos.zip", { type: "application/zip" }), skippedCodes };
}
