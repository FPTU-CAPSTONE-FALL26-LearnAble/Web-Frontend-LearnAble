import { zipSync } from "fflate";
import { expect, it } from "vitest";
import { MAX_PHOTO_BYTES, readStudentPhotos } from "./studentPhotoImport";

const students = [
  { userId: "u1", userCode: "SE1184", fullName: "Nguyen Van Muoi" },
  { userId: "u2", userCode: "SE1214", fullName: "Great Alexander" },
  { userId: "u3", userCode: null, fullName: "No code" },
];
const bytes = (size = 4) => new Uint8Array(size).fill(7);
const zip = (files: Record<string, Uint8Array>, name = "photos.zip") =>
  new File([zipSync(files, { level: 0 }) as BlobPart], name, { type: "application/zip" });

it("matches each photo to the student its file is named after, whatever the letter case or folder", async () => {
  const rows = await readStudentPhotos(zip({ "se1184.PNG": bytes(), "class-a/SE1214.jpeg": bytes() }), students);
  expect(rows.map((row) => [row.fileName, row.student?.userId, row.problem])).toEqual([
    ["se1184.PNG", "u1", ""],
    ["SE1214.jpeg", "u2", ""],
  ]);
  expect(rows[0].file).toMatchObject({ name: "se1184.PNG", type: "image/png", size: 4 });
  expect(rows[1].file?.type).toBe("image/jpeg");
});

it("says why a file is skipped instead of uploading it", async () => {
  const rows = await readStudentPhotos(
    zip({
      "SE9999.png": bytes(),
      "SE1184.webp": bytes(),
      "SE1214.png": bytes(MAX_PHOTO_BYTES + 1),
    }),
    students,
  );
  const problems = Object.fromEntries(rows.map((row) => [row.fileName, row.problem]));
  expect(problems).toEqual({
    "SE9999.png": "No student has this code.",
    "SE1184.webp": "Photos must be JPEG or PNG files.",
    "SE1214.png": "The photo is larger than 5 MB.",
  });
  expect(rows.every((row) => row.file === null)).toBe(true);
});

it("uploads neither of two photos named after the same student", async () => {
  const rows = await readStudentPhotos(zip({ "SE1184.png": bytes(), "SE1184.jpg": bytes(), "SE1214.png": bytes() }), students);
  expect(rows.filter((row) => row.file).map((row) => row.fileName)).toEqual(["SE1214.png"]);
  expect(rows.find((row) => row.fileName === "SE1184.jpg")?.problem).toBe("More than one photo is named after this student code.");
});

it("ignores the files a Mac or Windows adds to an archive", async () => {
  const rows = await readStudentPhotos(
    zip({ "SE1184.png": bytes(), "__MACOSX/._SE1184.png": bytes(), ".DS_Store": bytes(), "Thumbs.db": bytes() }),
    students,
  );
  expect(rows.map((row) => row.fileName)).toEqual(["SE1184.png"]);
});

it("refuses a file that is not a readable ZIP with photos", async () => {
  await expect(readStudentPhotos(new File(["x"], "photos.rar"), students)).rejects.toThrow("Choose a .zip file.");
  await expect(readStudentPhotos(new File(["not a zip"], "photos.zip"), students)).rejects.toThrow("could not be read");
  await expect(readStudentPhotos(zip({ ".DS_Store": bytes() }), students)).rejects.toThrow("holds no photos");
});
