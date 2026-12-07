import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { prepareQuestionImportTemplate } from "./questionImportTemplate";

const workbookXml = `<?xml version="1.0"?><x:workbook xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><x:sheets>
<x:sheet name="Exam"/><x:sheet name="Questions"/><x:sheet name="Examples"/><x:sheet name="CodingSettings"/><x:sheet name="CodingStarterCodes"/><x:sheet name="CodingTestCases"/><x:sheet name="Instructions"/><x:sheet name="Lists" state="hidden"/><x:sheet name="_Metadata" state="veryHidden"/>
</x:sheets><x:definedNames><x:definedName name="QuestionTypeChoices">Lists!$E$2:$E$5</x:definedName><x:definedName name="AnswerFormatChoices">Lists!$G$2:$G$3</x:definedName></x:definedNames></x:workbook>`;
const examplesXml = `<x:worksheet xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><x:sheetData>${[1, 2, 3, 4, 5, 6].map((row) => `<x:row r="${row}"/>`).join("")}</x:sheetData></x:worksheet>`;
const questionsXml = `<x:worksheet xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><x:cols><x:col min="1" max="18" width="25"/></x:cols></x:worksheet>`;

function source(): Blob {
  const bytes = zipSync({
    "xl/workbook.xml": strToU8(workbookXml),
    "xl/worksheets/sheet1.xml": strToU8("exam context"),
    "xl/worksheets/sheet2.xml": strToU8(questionsXml),
    "xl/worksheets/sheet3.xml": strToU8(examplesXml),
    "xl/worksheets/sheet9.xml": strToU8("subject metadata"),
  });
  return new Blob([new Uint8Array(bytes)]);
}

async function entries(kind: "general" | "coding" | "plantuml") {
  const blob = await prepareQuestionImportTemplate(source(), kind);
  const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
  return unzipSync(new Uint8Array(bytes));
}

function visibleSheets(workbookXml: string) {
  const workbook = new DOMParser().parseFromString(workbookXml, "application/xml");
  return Array.from(workbook.getElementsByTagNameNS("http://schemas.openxmlformats.org/spreadsheetml/2006/main", "sheet"))
    .filter((sheet) => !sheet.hasAttribute("state"))
    .map((sheet) => sheet.getAttribute("name"));
}

it("keeps the subject metadata and hides Coding sheets in the general template", async () => {
  const files = await entries("general");
  const workbook = strFromU8(files["xl/workbook.xml"]);
  const questions = strFromU8(files["xl/worksheets/sheet2.xml"]);
  const examples = strFromU8(files["xl/worksheets/sheet3.xml"]);
  expect(workbook).toContain("Lists!$E$2:$E$4");
  expect(workbook).toContain("Lists!$G$2:$G$2");
  expect(visibleSheets(workbook)).toEqual(["Exam", "Questions", "Examples", "Instructions"]);
  expect(workbook).toMatch(/name="CodingSettings"[^>]*state="veryHidden"/);
  expect(workbook).toMatch(/name="CodingStarterCodes"[^>]*state="veryHidden"/);
  expect(workbook).toMatch(/name="CodingTestCases"[^>]*state="veryHidden"/);
  expect(workbook).toMatch(/name="Lists"[^>]*state="veryHidden"/);
  expect(workbook).toMatch(/name="_Metadata"[^>]*state="veryHidden"/);
  expect(questions).toMatch(/min="18"[^>]*hidden="1"/);
  expect(examples).toMatch(/r="5"[^>]*hidden="1"/);
  expect(strFromU8(files["xl/worksheets/sheet9.xml"])).toBe("subject metadata");
});

it("shows Coding sheets and only Coding examples in the Coding template", async () => {
  const files = await entries("coding");
  const workbook = strFromU8(files["xl/workbook.xml"]);
  const questions = strFromU8(files["xl/worksheets/sheet2.xml"]);
  const examples = strFromU8(files["xl/worksheets/sheet3.xml"]);
  expect(workbook).toContain("Lists!$E$5:$E$5");
  expect(workbook).toContain("Lists!$G$2:$G$2");
  expect(visibleSheets(workbook)).toEqual(["Exam", "Questions", "Examples", "CodingSettings", "CodingStarterCodes", "CodingTestCases", "Instructions"]);
  expect(workbook).toMatch(/name="CodingSettings"(?![^>]*state="veryHidden")/);
  expect(questions).toMatch(/min="7"[^>]*hidden="1"/);
  expect(questions).not.toMatch(/min="18"[^>]*hidden="1"/);
  expect(examples).toMatch(/r="2"[^>]*hidden="1"/);
  expect(examples).not.toMatch(/r="5"[^>]*hidden="1"/);
});

it("restricts SWR questions to Essay with PlantUML answers and keeps the Exam sheet", async () => {
  const files = await entries("plantuml");
  const workbook = strFromU8(files["xl/workbook.xml"]);
  const questions = strFromU8(files["xl/worksheets/sheet2.xml"]);
  expect(workbook).toContain("Lists!$E$4:$E$4");
  expect(workbook).toContain("Lists!$G$3:$G$3");
  expect(visibleSheets(workbook)).toEqual(["Exam", "Questions", "Examples", "Instructions"]);
  expect(workbook).toMatch(/name="CodingSettings"[^>]*state="veryHidden"/);
  expect(workbook).toMatch(/name="CodingStarterCodes"[^>]*state="veryHidden"/);
  expect(workbook).toMatch(/name="CodingTestCases"[^>]*state="veryHidden"/);
  expect(questions).toMatch(/min="7"[^>]*hidden="1"/);
  expect(questions).not.toMatch(/min="17"[^>]*hidden="1"/);
  expect(strFromU8(files["xl/worksheets/sheet1.xml"])).toBe("exam context");
});
