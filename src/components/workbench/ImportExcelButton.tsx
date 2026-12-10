import { useId, useRef, useState } from "react";
import { Download, FileSpreadsheet, Upload } from "lucide-react";
import { describeError } from "@/app/providers";
import {
  ImportFileError,
  MAX_IMPORT_BYTES,
  MAX_IMPORT_ROWS,
  markDuplicates,
  parseImportRows,
  readFileBytes,
  readSheetRows,
  type ImportColumn,
  type ImportRow,
} from "@/lib/excelSheetImport";
import { Button } from "@/shared/ui/primitives/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/primitives/dialog";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/primitives/table";
import { toast } from "@/shared/ui/primitives/toast";

/** What one sheet row becomes: a request body, or the reasons it cannot be imported. */
export type ImportOutcome<Body> = { body: Body } | { errors: string[] };

type Checked<Body> = ImportRow & { body?: Body; state: "ready" | "invalid" | "created" | "failed"; failure?: string };

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/**
 * Creates many records from an Excel sheet. The file is read and checked in the
 * browser, every row is shown with its problems, and nothing is sent until the whole
 * file is clean. Rows are then created one at a time, so a row the server refuses
 * (a code that already exists, for example) is reported without losing the others.
 */
export function ImportExcelButton<Body, Context = undefined>({
  name,
  sheet,
  noun,
  columns,
  identify,
  prepare,
  toBody,
  create,
  onImported,
  disabled = false,
}: {
  /** Goes in the template's file name, e.g. "departments". */
  name: string;
  /** The template's sheet name and the dialog title, e.g. "Departments". */
  sheet: string;
  /** One record, lower case, e.g. "department". */
  noun: string;
  columns: ImportColumn[];
  /** The value that names a row in the review table and must not repeat, e.g. its code. */
  identify: { label: string; of: (values: Record<string, string>) => string };
  /** Reads what the rows refer to (departments by code, for example) once per file. */
  prepare?: () => Promise<Context>;
  toBody: (values: Record<string, string>, context: Context) => ImportOutcome<Body>;
  create: (body: Body) => Promise<unknown>;
  /** Called once after at least one record was created. */
  onImported?: () => void;
  disabled?: boolean;
}) {
  const fileId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<Checked<Body>[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [phase, setPhase] = useState<"idle" | "reading" | "review" | "importing" | "done">("idle");
  const [progress, setProgress] = useState(0);
  const [total, setTotal] = useState(0);

  const clear = () => {
    setFileName("");
    setRows([]);
    setProblems([]);
    setPhase("idle");
    setProgress(0);
    if (input.current) input.current.value = "";
  };

  const read = async (file: File | undefined) => {
    clear();
    if (!file) return;
    setFileName(file.name);
    if (!/\.xlsx$/i.test(file.name)) {
      setProblems(["Choose an Excel workbook (.xlsx). Older .xls and .csv files are not supported."]);
      return;
    }
    if (file.size > MAX_IMPORT_BYTES) {
      setProblems(["This file is larger than 5 MB. Split it into smaller files."]);
      return;
    }
    setPhase("reading");
    try {
      const parsed = parseImportRows(await readSheetRows(await readFileBytes(file)), columns);
      if (parsed.problems.length) {
        setProblems(parsed.problems);
        setPhase("idle");
        return;
      }
      const context = (prepare ? await prepare() : undefined) as Context;
      markDuplicates(parsed.rows, identify.of, identify.label);
      setRows(
        parsed.rows.map((row) => {
          // A row with a missing or malformed value is not resolved further.
          const outcome = row.errors.length ? { errors: [] } : toBody(row.values, context);
          const errors = "errors" in outcome ? [...row.errors, ...outcome.errors] : row.errors;
          return errors.length || !("body" in outcome)
            ? { ...row, errors, state: "invalid" as const }
            : { ...row, body: outcome.body, state: "ready" as const };
        }),
      );
      setPhase("review");
    } catch (error) {
      setProblems([error instanceof ImportFileError ? error.message : describeError(error)]);
      setPhase("idle");
    }
  };

  const template = async () => {
    try {
      const writer = await import("@/lib/excelExport");
      await writer.downloadTableWorkbook({
        name: `${name}-import-template`,
        sheet,
        columns: columns.map((column) => ({ header: column.header, value: () => "" })),
        rows: [],
      });
    } catch {
      toast({ title: "Template failed", description: "The template could not be prepared. Please try again.", variant: "error" });
    }
  };

  const invalid = rows.filter((row) => row.state === "invalid").length;
  const waiting = rows.filter((row) => row.state === "ready" || row.state === "failed");
  const created = rows.filter((row) => row.state === "created").length;
  const failed = rows.filter((row) => row.state === "failed").length;

  const run = async () => {
    setPhase("importing");
    setProgress(0);
    setTotal(waiting.length);
    let done = 0;
    let made = 0;
    for (const row of waiting) {
      let next: Pick<Checked<Body>, "state" | "failure">;
      try {
        await create(row.body as Body);
        next = { state: "created", failure: undefined };
        made += 1;
      } catch (error) {
        next = { state: "failed", failure: describeError(error) };
      }
      done += 1;
      setProgress(done);
      setRows((old) => old.map((item) => (item.rowNumber === row.rowNumber ? { ...item, ...next } : item)));
    }
    setPhase("done");
    if (made) onImported?.();
    const missed = waiting.length - made;
    toast({
      title: missed ? "Import finished with problems" : "Import finished",
      description: `${plural(made, noun)} created${missed ? `, ${plural(missed, "row")} not created` : ""}.`,
      variant: missed ? "error" : "success",
    });
  };

  const busy = phase === "reading" || phase === "importing";
  const status =
    phase === "reading" ? "Reading the file…"
    : phase === "importing" ? `Creating ${noun}s: ${progress} of ${total}…`
    : phase === "done" ? `${plural(created, noun)} created${failed ? `. ${plural(failed, "row")} could not be created; the reason is beside each one.` : "."}`
    : phase === "review" ? (invalid ? `${plural(invalid, "row")} of ${rows.length} must be fixed in the file before anything is imported.` : `${plural(rows.length, "row")} ready to import.`)
    : "";

  return (
    <>
      <Button type="button" variant="outline" disabled={disabled} onClick={() => setOpen(true)}>
        <Upload aria-hidden />
        Import Excel
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          // Closing mid-import would hide which rows were created.
          if (phase === "importing") return;
          setOpen(next);
          if (!next) clear();
        }}
      >
        {open ? (
          <DialogContent className="max-h-[92vh] w-[min(94vw,1040px)] overflow-y-auto sm:max-w-[min(94vw,1040px)]">
            <DialogHeader>
              <DialogTitle>Import {sheet.toLowerCase()} from Excel</DialogTitle>
              <DialogDescription>
                Download the template, add one row per {noun}, then choose the file. Every row is checked before anything is created. Up to {MAX_IMPORT_ROWS} rows per file.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              {/* Step 1, apart from the file picker below so the two are not mistaken for each other. */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-semibold">Columns of the template</h3>
                <Button type="button" variant="outline" onClick={() => void template()}>
                  <Download aria-hidden />
                  Download template
                </Button>
              </div>
              <div className="overflow-x-auto rounded-lg border border-border">
                <Table aria-label="Template columns">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Column</TableHead>
                      <TableHead>Needed</TableHead>
                      <TableHead>What to enter</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {columns.map((column) => (
                      <TableRow key={column.key}>
                        <TableCell>{column.header}</TableCell>
                        <TableCell>{column.required ? "Required" : "Optional"}</TableCell>
                        <TableCell className="min-w-64 whitespace-normal">
                          {[column.note, column.example ? `Example: ${column.example}` : ""].filter(Boolean).join(" ") || "Free text."}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="space-y-2 border-t border-border pt-4">
                <div className="space-y-2">
                  <Label htmlFor={fileId}>Completed Excel file</Label>
                  <Input
                    id={fileId}
                    ref={input}
                    type="file"
                    accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    disabled={busy}
                    onChange={(event) => void read(event.target.files?.[0])}
                  />
                </div>
              </div>

              {problems.length ? (
                <div role="alert" className="rounded-lg border border-destructive p-3 text-sm text-destructive">
                  <p className="font-medium">{fileName ? `${fileName} cannot be imported.` : "This file cannot be imported."}</p>
                  <ul className="mt-1 list-disc pl-5">
                    {problems.map((problem) => <li key={problem}>{problem}</li>)}
                  </ul>
                </div>
              ) : null}

              <p role="status" className="text-sm font-medium">{status}</p>

              {rows.length ? (
                <div className="max-h-80 overflow-auto rounded-lg border border-border">
                  <Table aria-label="Rows in the file">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Row</TableHead>
                        <TableHead>{identify.label}</TableHead>
                        <TableHead>Result</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((row) => (
                        <TableRow key={row.rowNumber}>
                          <TableCell>{row.rowNumber}</TableCell>
                          <TableCell>{identify.of(row.values) || "—"}</TableCell>
                          <TableCell>
                            {row.state === "invalid" ? `Fix: ${row.errors.join(" ")}`
                              : row.state === "created" ? "Created"
                              : row.state === "failed" ? `Not created: ${row.failure}`
                              : "Ready"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : null}

              <div className="flex flex-wrap justify-end gap-3">
                <Button type="button" variant="outline" disabled={phase === "importing"} onClick={() => { setOpen(false); clear(); }}>
                  {phase === "done" ? "Close" : "Cancel"}
                </Button>
                <Button
                  type="button"
                  disabled={busy || !waiting.length || invalid > 0 || (phase !== "review" && !(phase === "done" && failed > 0))}
                  onClick={() => void run()}
                >
                  <FileSpreadsheet aria-hidden />
                  {phase === "importing" ? "Importing…" : phase === "done" && failed ? `Retry ${plural(failed, "failed row")}` : `Import ${plural(waiting.length, "row")}`}
                </Button>
              </div>
            </div>
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  );
}
