import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ExportExcelButton } from "./ExportExcelButton";

const writer = vi.hoisted(() => ({ downloadTableWorkbook: vi.fn() }));
const toast = vi.hoisted(() => vi.fn());
vi.mock("@/lib/excelExport", () => writer);
vi.mock("@/shared/ui/primitives/toast", () => ({ toast }));

const columns = [{ header: "Code", value: (row: { code: string }) => row.code }];

describe("ExportExcelButton", () => {
  beforeEach(() => {
    writer.downloadTableWorkbook.mockReset().mockResolvedValue(undefined);
    toast.mockReset();
  });

  it("loads every row, saves the workbook and says how many rows went in", async () => {
    const load = vi.fn().mockResolvedValue([{ code: "A" }, { code: "B" }]);
    render(<ExportExcelButton name="rooms" sheet="Rooms" columns={columns} load={load} />);
    await userEvent.click(screen.getByRole("button", { name: "Export Excel" }));
    await waitFor(() => expect(writer.downloadTableWorkbook).toHaveBeenCalledWith({ name: "rooms", sheet: "Rooms", columns, rows: [{ code: "A" }, { code: "B" }] }));
    expect(load).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Excel file saved", description: "2 rows exported with the current filters." })));
    expect(screen.getByRole("button", { name: "Export Excel" })).toBeEnabled();
  });

  it("writes no file when nothing matches the filters", async () => {
    render(<ExportExcelButton name="rooms" sheet="Rooms" columns={columns} load={() => []} />);
    await userEvent.click(screen.getByRole("button", { name: "Export Excel" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Nothing to export" })));
    expect(writer.downloadTableWorkbook).not.toHaveBeenCalled();
  });

  it("reports a failed read instead of saving part of a list", async () => {
    render(<ExportExcelButton name="rooms" sheet="Rooms" columns={columns} load={() => Promise.reject(new Error("offline"))} />);
    await userEvent.click(screen.getByRole("button", { name: "Export Excel" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Export failed", variant: "error" })));
    expect(writer.downloadTableWorkbook).not.toHaveBeenCalled();
  });
});
