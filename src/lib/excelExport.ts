import writeXlsxFile, { type SheetData } from "write-excel-file/browser";

export type ExportValue = string | number | null | undefined;

/** One column of an exported sheet: its heading and how to read it from a row. */
export type ExportColumn<Row> = {
  header: string;
  value: (row: Row) => ExportValue;
};

const HEADER_FILL = "#f26f21";
const HEADER_TEXT = "#0f172a";
const STRIPE = "#f1f5f9";

/** A sheet name Excel accepts: at most 31 characters, none of []:*?/\ . */
const sheetName = (name: string) => name.replace(/[[\]:*?/\\]/g, " ").trim().slice(0, 31) || "Data";

const widthOf = (value: ExportValue) =>
  Math.max(0, ...String(value ?? "").split("\n").map((line) => line.length));

/**
 * One sheet: a bold header row that stays in view, then one row per item.
 * Text is always written as a text cell, so something a user typed (a name starting
 * with "=", for example) can never run as a formula. Only real numbers become numbers.
 */
export async function createTableWorkbook<Row>({
  sheet,
  columns,
  rows,
}: {
  sheet: string;
  columns: ExportColumn<Row>[];
  rows: Row[];
}): Promise<Blob> {
  const values = rows.map((row) => columns.map((column) => column.value(row)));
  const data: SheetData = [
    columns.map((column) => ({
      value: column.header,
      type: String,
      fontWeight: "bold" as const,
      backgroundColor: HEADER_FILL,
      textColor: HEADER_TEXT,
      alignVertical: "center" as const,
      wrap: true,
      height: 24,
    })),
    ...values.map((row, rowIndex) =>
      row.map((value) => {
        const look = {
          wrap: true,
          alignVertical: "top" as const,
          backgroundColor: rowIndex % 2 ? STRIPE : undefined,
        };
        return typeof value === "number" && Number.isFinite(value)
          ? { value, type: Number, ...look }
          : { value: String(value ?? ""), type: String, ...look };
      }),
    ),
  ];
  return writeXlsxFile(
    [
      {
        sheet: sheetName(sheet),
        data,
        columns: columns.map((column, index) => ({
          width: Math.min(60, Math.max(12, column.header.length + 2, ...values.map((row) => widthOf(row[index]) + 2))),
        })),
        stickyRowsCount: 1,
      },
    ],
    { fontFamily: "Calibri", fontSize: 11 },
  ).toBlob();
}

/** `LearnAble-<name>-<yyyy-mm-dd>.xlsx`, safe for any file system. */
export const exportFileName = (name: string, date = new Date()) =>
  `LearnAble-${name.trim().replace(/[^a-z0-9_-]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "data"}-${date.toISOString().slice(0, 10)}.xlsx`;

export async function downloadTableWorkbook<Row>(table: {
  name: string;
  sheet: string;
  columns: ExportColumn<Row>[];
  rows: Row[];
}): Promise<void> {
  const blob = await createTableWorkbook(table);
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = exportFileName(table.name);
    document.body.append(link);
    link.click();
    link.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
