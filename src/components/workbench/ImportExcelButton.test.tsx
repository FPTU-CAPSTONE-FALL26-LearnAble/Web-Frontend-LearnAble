import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ImportExcelButton } from "./ImportExcelButton";

const sheet = vi.hoisted(() => ({ rows: [] as string[][] }));
const toast = vi.hoisted(() => vi.fn());
vi.mock("@/shared/ui/primitives/toast", () => ({ toast }));
vi.mock("@/app/providers", () => ({ describeError: (error: unknown) => (error instanceof Error ? error.message : "Failed") }));
vi.mock("@/lib/excelSheetImport", async (original) => ({
  ...(await original<typeof import("@/lib/excelSheetImport")>()),
  readFileBytes: async () => new ArrayBuffer(0),
  readSheetRows: async () => sheet.rows,
}));

const create = vi.fn();
const onImported = vi.fn();

function open() {
  render(
    <ImportExcelButton<{ code: string; name: string }>
      name="departments"
      sheet="Departments"
      noun="department"
      columns={[
        { header: "Code", key: "code", required: true },
        { header: "Department", key: "name", required: true },
      ]}
      identify={{ label: "Code", of: (values) => values.code }}
      toBody={(values) => (values.code === "BAD" ? { errors: ["Code BAD is reserved."] } : { body: { code: values.code, name: values.name } })}
      create={create}
      onImported={onImported}
    />,
  );
  return userEvent.click(screen.getByRole("button", { name: "Import Excel" }));
}

const choose = (name = "departments.xlsx") =>
  userEvent.upload(screen.getByLabelText("Completed Excel file"), new File(["x"], name), { applyAccept: false });

describe("ImportExcelButton", () => {
  beforeEach(() => {
    create.mockReset().mockResolvedValue(undefined);
    onImported.mockReset();
    toast.mockReset();
  });

  it("creates one record per row and reports the total", async () => {
    sheet.rows = [["Code", "Department"], ["SE", "Software"], ["AI", "Intelligence"]];
    await open();
    await choose();
    expect(await screen.findByText("2 rows ready to import.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Import 2 rows" }));
    await waitFor(() => expect(screen.getByText("2 departments created.")).toBeInTheDocument());
    expect(create.mock.calls).toEqual([[{ code: "SE", name: "Software" }], [{ code: "AI", name: "Intelligence" }]]);
    expect(onImported).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Import finished", description: "2 departments created." }));
  });

  it("sends nothing while any row has a problem, and says which", async () => {
    sheet.rows = [["Code", "Department"], ["SE", "Software"], ["BAD", "Reserved"], ["se", ""]];
    await open();
    await choose();
    expect(await screen.findByText("2 rows of 3 must be fixed in the file before anything is imported.")).toBeInTheDocument();
    const table = screen.getByRole("table", { name: "Rows in the file" });
    expect(within(table).getByText("Fix: Code BAD is reserved.")).toBeInTheDocument();
    expect(within(table).getByText("Fix: Department is required. Code repeats row 2.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Import 1 row" })).toBeDisabled();
    expect(create).not.toHaveBeenCalled();
  });

  it("keeps the rows the server refused and offers to retry them", async () => {
    sheet.rows = [["Code", "Department"], ["SE", "Software"], ["AI", "Intelligence"]];
    create.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("Department code already exists."));
    await open();
    await choose();
    await userEvent.click(await screen.findByRole("button", { name: "Import 2 rows" }));
    expect(await screen.findByText("Not created: Department code already exists.")).toBeInTheDocument();
    expect(screen.getByText("1 department created. 1 row could not be created; the reason is beside each one.")).toBeInTheDocument();
    expect(onImported).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Import finished with problems", variant: "error" }));
    await userEvent.click(screen.getByRole("button", { name: "Retry 1 failed row" }));
    await waitFor(() => expect(create).toHaveBeenCalledTimes(3));
    expect(create.mock.calls[2]).toEqual([{ code: "AI", name: "Intelligence" }]);
  });

  it("refuses a file that is not .xlsx or lacks a required column", async () => {
    sheet.rows = [["Code"], ["SE"]];
    await open();
    await choose("departments.csv");
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose an Excel workbook (.xlsx)");
    await choose();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Missing column: Department."));
    expect(screen.queryByRole("table", { name: "Rows in the file" })).not.toBeInTheDocument();
  });
});
