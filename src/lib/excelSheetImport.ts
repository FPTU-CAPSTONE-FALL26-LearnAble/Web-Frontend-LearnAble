/**
 * Reads the first sheet of an .xlsx workbook in the browser, with no extra dependency:
 * an .xlsx file is a zip of XML parts, the browser can inflate them natively
 * (`DecompressionStream`) and parse them (`DOMParser`).
 */

/** The most rows one file may hold. Rows are created one request at a time. */
export const MAX_IMPORT_ROWS = 500;
/** Larger files are refused before they are read. */
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

export class ImportFileError extends Error {}

const unreadable = () =>
  new ImportFileError("This file could not be read as an Excel workbook. Save it as .xlsx and try again.");

/* --------------------------------------------------------------------- zip */

type ZipEntry = { method: number; packedSize: number; headerOffset: number };

function readDirectory(bytes: Uint8Array): Map<string, ZipEntry> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 22 - 0xffff); at -= 1) {
    if (view.getUint32(at, true) === 0x06054b50) {
      end = at;
      break;
    }
  }
  if (end < 0) throw unreadable();
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const decoder = new TextDecoder();
  const entries = new Map<string, ZipEntry>();
  for (let index = 0; index < count; index += 1) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== 0x02014b50) throw unreadable();
    const nameLength = view.getUint16(at + 28, true);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    entries.set(name, {
      method: view.getUint16(at + 10, true),
      packedSize: view.getUint32(at + 20, true),
      headerOffset: view.getUint32(at + 42, true),
    });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return entries;
}

async function inflate(packed: Uint8Array): Promise<Uint8Array> {
  const inflater = new DecompressionStream("deflate-raw");
  const writer = inflater.writable.getWriter();
  // Errors surface on the reading side; these promises only mirror them.
  writer.write(packed as BufferSource).catch(() => undefined);
  writer.close().catch(() => undefined);
  const reader = inflater.readable.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
  }
  const whole = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    whole.set(chunk, at);
    at += chunk.length;
  }
  return whole;
}

async function readPart(bytes: Uint8Array, entries: Map<string, ZipEntry>, name: string): Promise<string | null> {
  const entry = entries.get(name);
  if (!entry) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const at = entry.headerOffset;
  if (at + 30 > bytes.length || view.getUint32(at, true) !== 0x04034b50) throw unreadable();
  const start = at + 30 + view.getUint16(at + 26, true) + view.getUint16(at + 28, true);
  const packed = bytes.subarray(start, start + entry.packedSize);
  if (entry.method !== 0 && entry.method !== 8) throw unreadable();
  const raw = entry.method === 0 ? packed : await inflate(packed);
  return new TextDecoder().decode(raw);
}

/* --------------------------------------------------------------------- xml */

const parseXml = (text: string) => new DOMParser().parseFromString(text, "application/xml");
const children = (parent: Element | Document, name: string) =>
  Array.from(parent.getElementsByTagName("*")).filter((node) => node.localName === name);
const textOf = (node: Element) => children(node, "t").map((part) => part.textContent ?? "").join("");

/** "A" → 0, "Z" → 25, "AA" → 26. */
const columnIndex = (reference: string) =>
  [...(reference.match(/^[A-Z]+/i)?.[0] ?? "A").toUpperCase()].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;

/** Sheet names in workbook order, each with the zip path of its XML part. */
async function sheetPaths(bytes: Uint8Array, entries: Map<string, ZipEntry>): Promise<{ name: string; path: string }[]> {
  const workbook = await readPart(bytes, entries, "xl/workbook.xml");
  const links = await readPart(bytes, entries, "xl/_rels/workbook.xml.rels");
  if (!workbook || !links) return [{ name: "Sheet1", path: "xl/worksheets/sheet1.xml" }];
  const targets = new Map(children(parseXml(links), "Relationship").map((link) => [link.getAttribute("Id"), link.getAttribute("Target")]));
  return children(parseXml(workbook), "sheet").flatMap((sheet) => {
    const id = sheet.getAttribute("r:id") ?? sheet.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
    const target = targets.get(id);
    return target
      ? [{ name: sheet.getAttribute("name") ?? "", path: target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}` }]
      : [];
  });
}

function sheetGrid(sheetXml: string, shared: string[]): string[][] {
  const rows: string[][] = [];
  for (const row of children(parseXml(sheetXml), "row")) {
    const cells: string[] = [];
    let next = 0;
    for (const cell of children(row, "c")) {
      const reference = cell.getAttribute("r");
      const at = reference ? columnIndex(reference) : next;
      next = at + 1;
      const type = cell.getAttribute("t");
      const raw = children(cell, "v")[0]?.textContent ?? "";
      const value = type === "s" ? shared[Number(raw)] ?? "" : type === "inlineStr" ? textOf(cell) : type === "b" ? (raw === "1" ? "TRUE" : "FALSE") : raw;
      cells[at] = value;
    }
    const rowNumber = Number(row.getAttribute("r")) || rows.length + 1;
    rows[rowNumber - 1] = Array.from(cells, (value) => (value ?? "").trim());
  }
  return Array.from(rows, (row) => row ?? []);
}

/**
 * Every sheet of the workbook, in order, with each cell as text. Numbers and dates come
 * back as Excel stores them (a date is a day count); `excelDate` turns those into a date.
 * A row keeps its place, so `rows[n]` is the sheet's row n + 1.
 */
export async function readWorkbookSheets(source: ArrayBuffer | Uint8Array): Promise<{ name: string; rows: string[][] }[]> {
  const bytes = source instanceof Uint8Array ? source : new Uint8Array(source);
  try {
    const entries = readDirectory(bytes);
    const sharedXml = await readPart(bytes, entries, "xl/sharedStrings.xml");
    const shared = sharedXml ? children(parseXml(sharedXml), "si").map(textOf) : [];
    const sheets: { name: string; rows: string[][] }[] = [];
    for (const { name, path } of await sheetPaths(bytes, entries)) {
      const xml = await readPart(bytes, entries, path);
      if (xml) sheets.push({ name, rows: sheetGrid(xml, shared) });
    }
    if (!sheets.length) throw unreadable();
    return sheets;
  } catch {
    throw unreadable();
  }
}

/** The first sheet's cells; see `readWorkbookSheets`. */
export const readSheetRows = async (source: ArrayBuffer | Uint8Array): Promise<string[][]> =>
  (await readWorkbookSheets(source))[0].rows;

/** The file's bytes; works where `Blob.arrayBuffer` is missing. */
export const readFileBytes = (file: Blob): Promise<ArrayBuffer> =>
  typeof file.arrayBuffer === "function"
    ? file.arrayBuffer()
    : new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.onerror = () => reject(unreadable());
        reader.readAsArrayBuffer(file);
      });

/* ------------------------------------------------------------------ columns */

export type ImportColumn = {
  /** Heading in the template; matched without regard to case or spacing. */
  header: string;
  /** Name the value is read under. */
  key: string;
  required?: boolean;
  /** `date` accepts an Excel date, yyyy-mm-dd or dd/mm/yyyy and yields yyyy-mm-dd. */
  kind?: "text" | "date" | "integer";
  maxLength?: number;
  /** Shown beside the column in the import dialog. */
  note?: string;
  example?: string;
};

export type ImportRow = {
  /** Row number in the sheet, as Excel shows it. */
  rowNumber: number;
  values: Record<string, string>;
  errors: string[];
};

const pad = (value: number) => String(value).padStart(2, "0");
const realDate = (year: number, month: number, day: number) => {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
    ? `${year}-${pad(month)}-${pad(day)}`
    : null;
};

/** yyyy-mm-dd from an Excel day count, an ISO date or dd/mm/yyyy; `null` when it is none of those. */
export function excelDate(value: string): string | null {
  const text = value.trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(text);
  if (iso) return realDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const local = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  if (local) return realDate(Number(local[3]), Number(local[2]), Number(local[1]));
  if (/^\d+(\.\d+)?$/.test(text)) {
    const days = Math.floor(Number(text));
    if (days < 1 || days > 2958465) return null;
    // Excel counts days from 30 Dec 1899.
    const date = new Date(Date.UTC(1899, 11, 30) + days * 86_400_000);
    return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
  }
  return null;
}

const fold = (value: string) => value.toLowerCase().replace(/[\s_*]+/g, "");

/**
 * Matches the sheet's header row to the columns and checks each value's shape.
 * `problems` are about the whole file (no header, a missing column, too many rows);
 * a row's own mistakes are listed on that row.
 */
export function parseImportRows(grid: string[][], columns: ImportColumn[]): { rows: ImportRow[]; problems: string[] } {
  const headerAt = grid.findIndex((row) => row.some(Boolean));
  if (headerAt < 0) return { rows: [], problems: ["The first sheet is empty."] };
  const headers = grid[headerAt].map(fold);
  const places = columns.map((column) => headers.indexOf(fold(column.header)));
  const missing = columns.filter((column, index) => column.required && places[index] < 0);
  if (missing.length) {
    return { rows: [], problems: [`Missing column${missing.length === 1 ? "" : "s"}: ${missing.map((column) => column.header).join(", ")}. Download the template to get the right headings.`] };
  }
  const rows: ImportRow[] = [];
  grid.slice(headerAt + 1).forEach((cells, offset) => {
    if (!cells.some(Boolean)) return;
    const values: Record<string, string> = {};
    const errors: string[] = [];
    columns.forEach((column, index) => {
      const raw = places[index] < 0 ? "" : (cells[places[index]] ?? "").trim();
      let value = raw;
      if (!raw) {
        if (column.required) errors.push(`${column.header} is required.`);
      } else if (column.kind === "date") {
        const date = excelDate(raw);
        if (date) value = date;
        else errors.push(`${column.header} must be a date such as 2026-09-01.`);
      } else if (column.kind === "integer") {
        if (/^-?\d+(\.0+)?$/.test(raw)) value = String(Math.trunc(Number(raw)));
        else errors.push(`${column.header} must be a whole number.`);
      } else if (column.maxLength && raw.length > column.maxLength) {
        errors.push(`${column.header} must be ${column.maxLength} characters or fewer.`);
      }
      values[column.key] = value;
    });
    rows.push({ rowNumber: headerAt + offset + 2, values, errors });
  });
  if (!rows.length) return { rows, problems: ["The sheet has headings but no rows to import."] };
  if (rows.length > MAX_IMPORT_ROWS) {
    return { rows: [], problems: [`The sheet has ${rows.length} rows. Import at most ${MAX_IMPORT_ROWS} rows per file.`] };
  }
  return { rows, problems: [] };
}

/** Rows that repeat an earlier row's key (a code, for example) are marked on the later row. */
export function markDuplicates(rows: ImportRow[], keyOf: (values: Record<string, string>) => string, label: string): void {
  const seen = new Map<string, number>();
  for (const row of rows) {
    const key = keyOf(row.values).trim().toLowerCase();
    if (!key) continue;
    const first = seen.get(key);
    if (first) row.errors.push(`${label} repeats row ${first}.`);
    else seen.set(key, row.rowNumber);
  }
}
