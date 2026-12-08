import { unzipSync } from "fflate";
import { MAX_PHOTOS_ZIP_BYTES } from "@/api/accountImports";
import { ImportFileError, readFileBytes } from "@/lib/excelSheetImport";

/**
 * Photos for students who already have an account. The Backend takes a photos
 * ZIP only while it creates accounts, so here the ZIP is opened in the browser
 * and each photo is sent to its student's own photo endpoint.
 */

/** The Backend's own limits for one photo and for one batch. */
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const MAX_PHOTOS = 1000;

/** A student account a photo can be attached to. */
export type PhotoStudent = { userId: string; userCode: string | null; fullName: string | null };

/** One file of the ZIP: the student it belongs to, or why it cannot be uploaded. */
export type PhotoRow = {
  fileName: string;
  /** The student code the file is named after. */
  code: string;
  student: PhotoStudent | null;
  file: File | null;
  problem: string;
};

const TYPES: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png" };

/** Finder and Explorer add their own files to an archive; they are not photos. */
const isClutter = (path: string) =>
  path.endsWith("/") || path.split("/").some((part) => part === "__MACOSX" || part.startsWith(".")) || /(^|\/)Thumbs\.db$/i.test(path);

const key = (code: string) => code.trim().toLowerCase();

/**
 * Opens the ZIP and matches every file to a student by its name (SE123.jpg is
 * the photo of the student with code SE123). Nothing is uploaded here.
 */
export async function readStudentPhotos(zip: File, students: PhotoStudent[]): Promise<PhotoRow[]> {
  if (!/\.zip$/i.test(zip.name)) throw new ImportFileError("Choose a .zip file.");
  if (zip.size > MAX_PHOTOS_ZIP_BYTES) throw new ImportFileError("The photos ZIP must not exceed 50 MB.");

  // Files that are too large are listed, but never unpacked into memory.
  const oversized: string[] = [];
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(new Uint8Array(await readFileBytes(zip)), {
      filter: (entry) => {
        if (isClutter(entry.name)) return false;
        if (entry.originalSize > MAX_PHOTO_BYTES) {
          oversized.push(entry.name);
          return false;
        }
        return true;
      },
    });
  } catch {
    throw new ImportFileError("The ZIP file could not be read. Create it again and retry.");
  }

  const names = [...Object.keys(entries), ...oversized];
  if (names.length === 0) throw new ImportFileError("The ZIP holds no photos.");
  if (names.length > MAX_PHOTOS) throw new ImportFileError(`Use at most ${MAX_PHOTOS} photos in one ZIP.`);

  const byCode = new Map<string, PhotoStudent>();
  for (const student of students) if (student.userCode?.trim()) byCode.set(key(student.userCode), student);

  const rows = names.map((path): PhotoRow => {
    const fileName = path.split("/").pop() ?? path;
    const dot = fileName.lastIndexOf(".");
    const code = (dot > 0 ? fileName.slice(0, dot) : fileName).trim();
    const type = TYPES[dot > 0 ? fileName.slice(dot + 1).toLowerCase() : ""];
    const student = byCode.get(key(code)) ?? null;
    const bytes = entries[path];
    const problem = !bytes
      ? "The photo is larger than 5 MB."
      : !type
        ? "Photos must be JPEG or PNG files."
        : !student
          ? "No student has this code."
          : "";
    return {
      fileName,
      code,
      student,
      file: problem || !bytes ? null : new File([bytes as BlobPart], fileName, { type }),
      problem,
    };
  });

  // Two files for one student: neither is uploaded, so the choice stays with staff.
  const seen = new Map<string, number>();
  for (const row of rows) seen.set(key(row.code), (seen.get(key(row.code)) ?? 0) + 1);
  for (const row of rows) {
    if (!row.problem && (seen.get(key(row.code)) ?? 0) > 1) {
      row.problem = "More than one photo is named after this student code.";
      row.file = null;
    }
  }
  return rows.sort((a, b) => a.fileName.localeCompare(b.fileName));
}
