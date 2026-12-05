import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

export type QuestionImportTemplateKind = "general" | "coding" | "plantuml";

const spreadsheetNamespace = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const xlsxMimeType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function readXml(files: Record<string, Uint8Array>, path: string): Document {
  const bytes = files[path];
  if (!bytes) throw new Error("The downloaded template is missing a required sheet. Try again later.");
  const document = new DOMParser().parseFromString(strFromU8(bytes), "application/xml");
  if (document.getElementsByTagName("parsererror").length) {
    throw new Error("The downloaded template could not be opened. Try again later.");
  }
  return document;
}

function writeXml(files: Record<string, Uint8Array>, path: string, document: Document) {
  files[path] = strToU8(new XMLSerializer().serializeToString(document));
}

async function readBlob(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === "function") return blob.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

/** Narrows the server's v6 workbook without changing its import metadata. */
export async function prepareQuestionImportTemplate(blob: Blob, kind: QuestionImportTemplateKind): Promise<Blob> {
  const files = unzipSync(new Uint8Array(await readBlob(blob)));
  const workbookPath = "xl/workbook.xml";
  const workbook = readXml(files, workbookPath);
  const sheets = Array.from(workbook.getElementsByTagNameNS(spreadsheetNamespace, "sheet"));
  const required = ["Exam", "Questions", "Examples", "CodingSettings", "CodingStarterCodes", "CodingTestCases", "Instructions", "Lists", "_Metadata"];
  if (required.some((name) => !sheets.some((sheet) => sheet.getAttribute("name") === name))) {
    throw new Error("The question template has changed. Download it again later.");
  }

  for (const sheet of sheets) {
    const name = sheet.getAttribute("name");
    if (name === "_Metadata" || name === "Lists" || (kind !== "coding" && name?.startsWith("Coding"))) {
      sheet.setAttribute("state", "veryHidden");
    } else {
      sheet.removeAttribute("state");
    }
  }
  const typeChoices = Array.from(workbook.getElementsByTagNameNS(spreadsheetNamespace, "definedName"))
    .find((entry) => entry.getAttribute("name") === "QuestionTypeChoices");
  if (!typeChoices) throw new Error("The question template has changed. Download it again later.");
  typeChoices.textContent = kind === "coding" ? "Lists!$E$5:$E$5" : kind === "plantuml" ? "Lists!$E$4:$E$4" : "Lists!$E$2:$E$4";
  const answerChoices = Array.from(workbook.getElementsByTagNameNS(spreadsheetNamespace, "definedName"))
    .find((entry) => entry.getAttribute("name") === "AnswerFormatChoices");
  if (!answerChoices) throw new Error("The question template has changed. Download it again later.");
  answerChoices.textContent = kind === "plantuml" ? "Lists!$G$3:$G$3" : "Lists!$G$2:$G$2";
  writeXml(files, workbookPath, workbook);

  const questionsPath = `xl/worksheets/sheet${sheets.findIndex((sheet) => sheet.getAttribute("name") === "Questions") + 1}.xml`;
  const questions = readXml(files, questionsPath);
  const columns = questions.getElementsByTagNameNS(spreadsheetNamespace, "cols")[0];
  if (!columns) throw new Error("The question template has changed. Download it again later.");
  for (const column of Array.from(columns.getElementsByTagNameNS(spreadsheetNamespace, "col"))) {
    const first = Number(column.getAttribute("min"));
    const last = Number(column.getAttribute("max"));
    for (let index = first; index <= last; index++) {
      const individual = column.cloneNode(true) as Element;
      individual.setAttribute("min", String(index));
      individual.setAttribute("max", String(index));
      if (kind === "coding" ? index >= 7 && index <= 17 : kind === "plantuml" ? index >= 7 && index <= 16 || index === 18 : index === 18) individual.setAttribute("hidden", "1");
      columns.insertBefore(individual, column);
    }
    columns.removeChild(column);
  }
  writeXml(files, questionsPath, questions);

  // The server puts three general rows first, then two coding rows.
  const examplesPath = `xl/worksheets/sheet${sheets.findIndex((sheet) => sheet.getAttribute("name") === "Examples") + 1}.xml`;
  const examples = readXml(files, examplesPath);
  const hiddenRows = kind === "coding" ? new Set([2, 3, 4]) : kind === "plantuml" ? new Set([2, 3, 5, 6]) : new Set([5, 6]);
  for (const row of Array.from(examples.getElementsByTagNameNS(spreadsheetNamespace, "row"))) {
    if (hiddenRows.has(Number(row.getAttribute("r")))) row.setAttribute("hidden", "1");
    if (kind === "plantuml" && row.getAttribute("r") === "4") {
      for (const cell of Array.from(row.getElementsByTagNameNS(spreadsheetNamespace, "c"))) {
        if (!/^[AB]4$/.test(cell.getAttribute("r") ?? "")) row.removeChild(cell);
      }
      const values: Record<string, string> = {
        C: "Draw a PlantUML use case diagram showing how a student searches a library catalogue and borrows an available book.",
        D: "Essay", E: "Medium", F: "5",
        N: "@startuml\nactor Student\nusecase \"Search catalogue\" as Search\nusecase \"Borrow book\" as Borrow\nStudent --> Search\nStudent --> Borrow\n@enduml",
        O: "Show the student actor, both use cases, and their associations.", Q: "PlantUml",
      };
      for (const [column, value] of Object.entries(values)) {
        const cell = examples.createElementNS(spreadsheetNamespace, "c");
        cell.setAttribute("r", `${column}4`);
        cell.setAttribute("t", "inlineStr");
        const inline = examples.createElementNS(spreadsheetNamespace, "is");
        const content = examples.createElementNS(spreadsheetNamespace, "t");
        content.textContent = value;
        inline.appendChild(content);
        cell.appendChild(inline);
        row.appendChild(cell);
      }
    }
  }
  writeXml(files, examplesPath, examples);

  const output = zipSync(files);
  return new Blob([new Uint8Array(output)], { type: xlsxMimeType });
}
