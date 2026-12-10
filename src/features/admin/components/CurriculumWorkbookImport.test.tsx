import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiFailure } from "@/api/client";

const api = vi.hoisted(() => ({ validateCurriculumImport: vi.fn(), importCurriculumWorkbook: vi.fn() }));
vi.mock("@/api/admin", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/admin")>()), ...api }));
const writer = vi.hoisted(() => ({ createWorkbook: vi.fn(async () => new Blob(["rewritten"])) }));
vi.mock("@/lib/excelExport", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/excelExport")>()), ...writer }));

import { CurriculumWorkbookImport } from "./CurriculumWorkbookImport";

const curriculum = (row: number, code: string) => ({
  row,
  code,
  name: `Software Engineering ${code}`,
  majorCode: "SE",
  version: "1.0",
  intakeYear: 2023,
  effectiveFrom: "2023-09-01",
  effectiveTo: "2029-08-31",
});
const mapping = (row: number, curriculumCode: string, subjectCode: string, suggestedSemester: number | null) => ({ row, curriculumCode, subjectCode, suggestedSemester });
const clean = {
  isValid: true,
  curriculumCount: 2,
  mappingCount: 3,
  curriculums: [curriculum(2, "SE19"), curriculum(3, "SE20")],
  mappings: [mapping(2, "SE19", "SWR302", 1), mapping(3, "SE19", "PRF192", 2), mapping(4, "SE20", "HCM202", null)],
  errors: [],
  createdCurriculumIds: [],
};
const workbook = () => new File(["xlsx"], "06_ChuongTrinh.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });

async function openAndChoose(onImported = vi.fn()) {
  const user = userEvent.setup();
  render(<CurriculumWorkbookImport onImported={onImported} />);
  await user.click(screen.getByRole("button", { name: "Import Excel" }));
  await user.upload(screen.getByLabelText("Completed Excel file"), workbook());
  return { user, onImported };
}

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  writer.createWorkbook.mockClear();
});

describe("CurriculumWorkbookImport", () => {
  it("explains both sheets of the workbook", async () => {
    const user = userEvent.setup();
    render(<CurriculumWorkbookImport />);
    await user.click(screen.getByRole("button", { name: "Import Excel" }));
    expect(screen.getByRole("table", { name: "Columns of the Curriculums sheet" })).toHaveTextContent("Intake year");
    expect(screen.getByRole("table", { name: "Columns of the Subject mapping sheet" })).toHaveTextContent("Suggested semester");
    expect(screen.getByRole("button", { name: "Import 0 curriculums" })).toBeDisabled();
  });

  it("checks the workbook, previews each curriculum with its subjects, then imports it", async () => {
    api.validateCurriculumImport.mockResolvedValue(clean);
    api.importCurriculumWorkbook.mockResolvedValue({ ...clean, createdCurriculumIds: ["c1", "c2"] });
    const { user, onImported } = await openAndChoose();

    expect(await screen.findByText("2 curriculums and 3 subject links ready to import.")).toBeInTheDocument();
    expect(api.validateCurriculumImport).toHaveBeenCalledWith(expect.objectContaining({ name: "06_ChuongTrinh.xlsx" }));
    const preview = screen.getByRole("table", { name: "Curriculums in the file" });
    expect(within(preview).getByText("SWR302 (term 1), PRF192 (term 2)")).toBeInTheDocument();
    expect(within(preview).getByText("HCM202")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Import 2 curriculums" }));
    await waitFor(() => expect(api.importCurriculumWorkbook).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/2 curriculums created as Draft with 3 subject links/)).toBeInTheDocument();
    expect(onImported).toHaveBeenCalledTimes(1);
  });

  it("lists the problems by sheet and row and imports nothing", async () => {
    api.validateCurriculumImport.mockResolvedValue({
      ...clean,
      isValid: false,
      errors: [{ sheet: "Subject mapping", row: 2, column: "Curriculum code", code: "CURRICULUM_NOT_FOUND", message: "Curriculum code does not appear in the Curriculums sheet." }],
    });
    await openAndChoose();

    expect(await screen.findByText("1 problem must be fixed in the file before anything is imported.")).toBeInTheDocument();
    const problems = screen.getByRole("table", { name: "Problems in the file" });
    expect(within(problems).getByText("Subject mapping")).toBeInTheDocument();
    expect(within(problems).getByText("Curriculum code does not appear in the Curriculums sheet.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Import 0 curriculums" })).toBeDisabled();
    expect(api.importCurriculumWorkbook).not.toHaveBeenCalled();
  });

  it("says nothing was imported when the server refuses the import", async () => {
    api.validateCurriculumImport.mockResolvedValue(clean);
    api.importCurriculumWorkbook.mockRejectedValue(new ApiFailure({ kind: "server", status: 409 }, "Academic data changed during import. Validate the workbook and retry."));
    const { user, onImported } = await openAndChoose();

    await user.click(await screen.findByRole("button", { name: "Import 2 curriculums" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Nothing was imported/);
    expect(onImported).not.toHaveBeenCalled();
  });

  it("leaves out curriculums whose codes are already in use, with their subject links, and imports the rest", async () => {
    const taken = { sheet: "Curriculums", row: 2, column: "Code", code: "CODE_EXISTS", message: "Curriculum code is already in use." };
    api.validateCurriculumImport
      .mockResolvedValueOnce({ ...clean, isValid: false, errors: [taken] })
      .mockResolvedValueOnce({ ...clean, curriculumCount: 1, mappingCount: 1, curriculums: [curriculum(2, "SE20")], mappings: [mapping(2, "SE20", "HCM202", null)] });
    api.importCurriculumWorkbook.mockResolvedValue({ ...clean, curriculumCount: 1, mappingCount: 1 });
    const { user } = await openAndChoose();

    await user.click(await screen.findByRole("button", { name: "Skip existing and continue" }));
    expect(await screen.findByText("1 curriculum and 1 subject link ready to import.")).toBeInTheDocument();
    expect(screen.getByText("SE19")).toBeInTheDocument();
    expect(screen.getByText(/with 2 subject links/)).toBeInTheDocument();

    const [sheets] = writer.createWorkbook.mock.calls[0] as unknown as [{ sheet: string; rows: { code?: string; curriculumCode?: string }[] }[]];
    expect(sheets.map((sheet) => sheet.sheet)).toEqual(["Curriculums", "Subject mapping"]);
    expect(sheets[0].rows.map((row) => row.code)).toEqual(["SE20"]);
    expect(sheets[1].rows.map((row) => row.curriculumCode)).toEqual(["SE20"]);
    const rechecked = api.validateCurriculumImport.mock.calls[1][0] as File;
    expect(rechecked.name).toBe("06_ChuongTrinh (new curriculums only).xlsx");

    await user.click(screen.getByRole("button", { name: "Import 1 curriculum" }));
    await waitFor(() => expect(api.importCurriculumWorkbook).toHaveBeenCalledWith(rechecked));
  });

  it("does not offer to skip when the file has other problems too", async () => {
    api.validateCurriculumImport.mockResolvedValue({
      ...clean,
      isValid: false,
      errors: [
        { sheet: "Curriculums", row: 2, column: "Code", code: "CODE_EXISTS", message: "Curriculum code is already in use." },
        { sheet: "Subject mapping", row: 4, column: "Subject code", code: "SUBJECT_NOT_FOUND", message: "An active subject in your university is required." },
      ],
    });
    await openAndChoose();
    expect(await screen.findByText("2 problems must be fixed in the file before anything is imported.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Skip existing and continue" })).not.toBeInTheDocument();
  });

  it("refuses a file that is not .xlsx without sending it", async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<CurriculumWorkbookImport />);
    await user.click(screen.getByRole("button", { name: "Import Excel" }));
    await user.upload(screen.getByLabelText("Completed Excel file"), new File(["a,b"], "curriculums.csv", { type: "text/csv" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose an Excel workbook (.xlsx).");
    expect(api.validateCurriculumImport).not.toHaveBeenCalled();
  });
});
