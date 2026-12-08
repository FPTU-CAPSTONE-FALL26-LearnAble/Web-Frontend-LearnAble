import { useState } from "react";
import { Download } from "lucide-react";
import type { ExportColumn } from "@/lib/excelExport";
import { Button } from "@/shared/ui/primitives/button";
import { toast } from "@/shared/ui/primitives/toast";

/**
 * Saves a list as an Excel workbook. `load` reads every row that matches the filters on
 * screen, across all pages, so the file is the whole result and not only the page shown.
 * The Excel writer is loaded when the button is first used.
 */
export function ExportExcelButton<Row>({
  name,
  sheet,
  columns,
  load,
  disabled = false,
  size = "default",
}: {
  /** Goes in the file name, e.g. "departments". */
  name: string;
  /** The sheet's name, e.g. "Departments". */
  sheet: string;
  columns: ExportColumn<Row>[];
  load: () => Promise<Row[]> | Row[];
  disabled?: boolean;
  size?: "default" | "exam" | "exam-compact";
}) {
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const [rows, writer] = await Promise.all([load(), import("@/lib/excelExport")]);
      if (!rows.length) {
        toast({ title: "Nothing to export", description: "No rows match the current filters.", variant: "info" });
        return;
      }
      await writer.downloadTableWorkbook({ name, sheet, columns, rows });
      toast({
        title: "Excel file saved",
        description: `${rows.length} row${rows.length === 1 ? "" : "s"} exported with the current filters.`,
        variant: "success",
      });
    } catch {
      toast({ title: "Export failed", description: "The Excel file could not be prepared. Please try again.", variant: "error" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button type="button" variant="outline" size={size} disabled={disabled || busy} onClick={() => void save()}>
      <Download aria-hidden />
      {busy ? "Preparing Excel…" : "Export Excel"}
    </Button>
  );
}
