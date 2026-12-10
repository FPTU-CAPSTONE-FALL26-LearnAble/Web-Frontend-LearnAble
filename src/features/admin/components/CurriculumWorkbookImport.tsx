import { useId, useRef, useState } from "react";
import { Download, FileSpreadsheet, Upload } from "lucide-react";
import { importCurriculumWorkbook, validateCurriculumImport, type CurriculumImportCheck } from "@/api/admin";
import { describeError } from "@/app/providers";
import { MAX_IMPORT_BYTES } from "@/lib/excelSheetImport";
import { Button } from "@/shared/ui/primitives/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/shared/ui/primitives/dialog";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/primitives/table";
import { toast } from "@/shared/ui/primitives/toast";

type Guide = { header: string; required: boolean; note: string };

const CURRICULUM_SHEET = "Curriculums";
const MAPPING_SHEET = "Subject mapping";

const CURRICULUM_COLUMNS: Guide[] = [
  { header: "Code", required: true, note: "Unique curriculum code. Example: SE19" },
  { header: "Curriculum", required: true, note: "Curriculum name. Example: Software Engineering SE19" },
  { header: "Major code", required: true, note: "Code of an active major. Example: SE" },
  { header: "Version", required: true, note: "Example: 1.0" },
  { header: "Intake year", required: true, note: "Four-digit year. Example: 2023" },
  { header: "Effective from", required: false, note: "An Excel date or yyyy-mm-dd. Example: 2023-09-01" },
  { header: "Effective to", required: false, note: "After the effective-from date. Example: 2029-08-31" },
];

const MAPPING_COLUMNS: Guide[] = [
  { header: "Curriculum code", required: true, note: "A code from the Curriculums sheet. Example: SE19" },
  { header: "Subject code", required: true, note: "Code of an active subject. Example: PRF192" },
  { header: "Suggested semester", required: false, note: "The term the subject is usually taken in, from 1. Example: 2" },
];

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

function GuideTable({ label, columns }: { label: string; columns: Guide[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <Table aria-label={label}>
        <TableHeader>
          <TableRow>
            <TableHead>Column</TableHead>
            <TableHead>Needed</TableHead>
            <TableHead>What to enter</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {columns.map((column) => (
            <TableRow key={column.header}>
              <TableCell>{column.header}</TableCell>
              <TableCell>{column.required ? "Required" : "Optional"}</TableCell>
              <TableCell className="min-w-64 whitespace-normal">{column.note}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/**
 * Imports curriculums and their subjects from one workbook with two sheets,
 * "Curriculums" and "Subject mapping". The Backend checks the whole workbook
 * first; the import then creates every curriculum (as Draft) with its subjects
 * in one transaction, so one bad row means nothing is created.
 */
export function CurriculumWorkbookImport({ onImported, disabled = false }: { onImported?: () => void; disabled?: boolean }) {
  const fileId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [check, setCheck] = useState<CurriculumImportCheck | null>(null);
  const [problem, setProblem] = useState("");
  const [phase, setPhase] = useState<"idle" | "checking" | "review" | "importing" | "done">("idle");
  /** Curriculum codes left out because they are already in use. */
  const [skipped, setSkipped] = useState<{ codes: string[]; links: number } | null>(null);

  const clear = () => {
    setFile(null);
    setCheck(null);
    setSkipped(null);
    setProblem("");
    setPhase("idle");
    if (input.current) input.current.value = "";
  };

  const read = async (chosen: File | undefined) => {
    clear();
    if (!chosen) return;
    setFile(chosen);
    if (!/\.xlsx$/i.test(chosen.name)) {
      setProblem("Choose an Excel workbook (.xlsx). Older .xls and .csv files are not supported.");
      return;
    }
    if (chosen.size > MAX_IMPORT_BYTES) {
      setProblem("This file is larger than 5 MB. Split it into smaller files.");
      return;
    }
    setPhase("checking");
    try {
      setCheck(await validateCurriculumImport(chosen));
      setPhase("review");
    } catch (error) {
      setProblem(describeError(error));
      setPhase("idle");
    }
  };

  const template = async () => {
    try {
      const writer = await import("@/lib/excelExport");
      const sheet = (name: string, columns: Guide[]) => ({
        sheet: name,
        columns: columns.map((column) => ({ header: column.header, value: () => "" })),
        rows: [],
      });
      await writer.downloadWorkbook("curriculums-import-template", [
        sheet(CURRICULUM_SHEET, CURRICULUM_COLUMNS),
        sheet(MAPPING_SHEET, MAPPING_COLUMNS),
      ]);
    } catch {
      toast({ title: "Template failed", description: "The template could not be prepared. Please try again.", variant: "error" });
    }
  };

  /**
   * The Backend imports a workbook whole or not at all, so rows whose code is
   * already in use are left out by writing a new workbook without them (and
   * without their subject links), which is then checked again.
   */
  const skipExisting = async () => {
    if (!file || !check) return;
    const taken = new Set(check.errors.filter((error) => error.code === "CODE_EXISTS").map((error) => error.row));
    const keep = check.curriculums.filter((row) => !taken.has(row.row));
    const dropped = check.curriculums.filter((row) => taken.has(row.row)).map((row) => row.code);
    const droppedKeys = new Set(dropped.map((code) => code.toLowerCase()));
    const links = check.mappings.filter((row) => !droppedKeys.has(row.curriculumCode.toLowerCase()));
    if (!keep.length) {
      setProblem("Every curriculum in this file already exists, so there is nothing new to import.");
      return;
    }
    setPhase("checking");
    try {
      const { createWorkbook } = await import("@/lib/excelExport");
      type Row = CurriculumImportCheck["curriculums"][number];
      type Link = CurriculumImportCheck["mappings"][number];
      const column = <Item,>(header: string, value: (item: Item) => string | number | null | undefined) => ({
        header,
        value: (item: unknown) => value(item as Item),
      });
      const blob = await createWorkbook([
        {
          sheet: CURRICULUM_SHEET,
          rows: keep,
          columns: [
            column<Row>("Code", (row) => row.code),
            column<Row>("Curriculum", (row) => row.name),
            column<Row>("Major code", (row) => row.majorCode),
            column<Row>("Version", (row) => row.version),
            column<Row>("Intake year", (row) => row.intakeYear),
            column<Row>("Effective from", (row) => row.effectiveFrom ?? ""),
            column<Row>("Effective to", (row) => row.effectiveTo ?? ""),
          ],
        },
        {
          sheet: MAPPING_SHEET,
          rows: links,
          columns: [
            column<Link>("Curriculum code", (row) => row.curriculumCode),
            column<Link>("Subject code", (row) => row.subjectCode),
            column<Link>("Suggested semester", (row) => row.suggestedSemester ?? ""),
          ],
        },
      ]);
      const trimmed = new File([blob], file.name.replace(/\.xlsx$/i, "") + " (new curriculums only).xlsx", {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const next = await validateCurriculumImport(trimmed);
      setFile(trimmed);
      setCheck(next);
      setSkipped({ codes: dropped, links: check.mappings.length - links.length });
      setPhase("review");
    } catch (error) {
      setProblem(describeError(error));
      setPhase("review");
    }
  };

  const run = async () => {
    if (!file || !check) return;
    setPhase("importing");
    try {
      const result = await importCurriculumWorkbook(file);
      setCheck(result);
      setPhase("done");
      onImported?.();
      toast({
        title: "Import finished",
        description: `${plural(result.curriculumCount, "curriculum")} created as Draft with ${plural(result.mappingCount, "subject link")}.`,
        variant: "success",
      });
    } catch (error) {
      // Someone may have created a code since the check: nothing was created, so check again.
      setProblem(`Nothing was imported. ${describeError(error)}`);
      setPhase("review");
      // Lets the same file be chosen again once it is fixed.
      if (input.current) input.current.value = "";
    }
  };

  const errors = check?.errors ?? [];
  // Offered only when the codes already in use are the file's sole problem.
  const existing = errors.filter((error) => error.code === "CODE_EXISTS");
  const canSkip = phase === "review" && existing.length > 0 && existing.length === errors.length;
  const ready = phase === "review" && check?.isValid === true && !problem;
  const busy = phase === "checking" || phase === "importing";
  const subjectsOf = (code: string) =>
    (check?.mappings ?? [])
      .filter((row) => row.curriculumCode.toLowerCase() === code.toLowerCase())
      .map((row) => (row.suggestedSemester ? `${row.subjectCode} (term ${row.suggestedSemester})` : row.subjectCode));
  const status =
    phase === "checking" ? "Checking the workbook…"
    : phase === "importing" ? "Importing…"
    : phase === "done" && check ? `${plural(check.curriculumCount, "curriculum")} created as Draft with ${plural(check.mappingCount, "subject link")}. Approve them in the setup guide or on Curriculums.`
    : phase === "review" && check
      ? errors.length
        ? `${plural(errors.length, "problem")} must be fixed in the file before anything is imported.`
        : `${plural(check.curriculumCount, "curriculum")} and ${plural(check.mappingCount, "subject link")} ready to import.`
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
          if (phase === "importing") return;
          setOpen(next);
          if (!next) clear();
        }}
      >
        {open ? (
          <DialogContent className="max-h-[92vh] w-[min(94vw,1040px)] overflow-y-auto sm:max-w-[min(94vw,1040px)]">
            <DialogHeader>
              <DialogTitle>Import curriculums from Excel</DialogTitle>
              <DialogDescription>
                One workbook with two sheets: <strong>{CURRICULUM_SHEET}</strong>, one row per curriculum, and{" "}
                <strong>{MAPPING_SHEET}</strong>, one row per subject in a curriculum. The whole workbook is checked
                first; then every curriculum is created as Draft with its subjects, or nothing is created.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-semibold">Sheet "{CURRICULUM_SHEET}"</h3>
                <Button type="button" variant="outline" onClick={() => void template()}>
                  <Download aria-hidden />
                  Download template
                </Button>
              </div>
              <GuideTable label={`Columns of the ${CURRICULUM_SHEET} sheet`} columns={CURRICULUM_COLUMNS} />
              <h3 className="text-sm font-semibold">Sheet "{MAPPING_SHEET}"</h3>
              <GuideTable label={`Columns of the ${MAPPING_SHEET} sheet`} columns={MAPPING_COLUMNS} />

              <div className="space-y-2 border-t border-border pt-4">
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

              {problem ? (
                <div role="alert" className="rounded-lg border border-destructive p-3 text-sm text-destructive">
                  <p className="font-medium">{file ? `${file.name} cannot be imported.` : "This file cannot be imported."}</p>
                  <p className="mt-1">{problem}</p>
                </div>
              ) : null}

              <p role="status" className="text-sm font-medium">{status}</p>

              {skipped ? (
                <p className="rounded-lg border border-border p-3 text-sm">
                  Left out because their codes are already in use: <strong>{skipped.codes.join(", ")}</strong>
                  {skipped.links ? `, with ${plural(skipped.links, "subject link")}` : ""}. Give those curriculums
                  their subjects on Curriculums.
                </p>
              ) : null}

              {canSkip ? (
                <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3 text-sm">
                  <p className="min-w-0 flex-1">
                    {plural(existing.length, "curriculum")} in the file already exist. You can leave them and their
                    subject links out and import the rest.
                  </p>
                  <Button type="button" variant="outline" onClick={() => void skipExisting()}>
                    Skip existing and continue
                  </Button>
                </div>
              ) : null}

              {errors.length ? (
                <div className="max-h-80 overflow-auto rounded-lg border border-destructive">
                  <Table aria-label="Problems in the file">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Sheet</TableHead>
                        <TableHead>Row</TableHead>
                        <TableHead>Column</TableHead>
                        <TableHead>Problem</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {errors.map((error, index) => (
                        <TableRow key={`${error.sheet}-${error.row}-${error.code}-${index}`}>
                          <TableCell>{error.sheet}</TableCell>
                          <TableCell>{error.row}</TableCell>
                          <TableCell>{error.column || "—"}</TableCell>
                          <TableCell className="min-w-64 whitespace-normal">{error.message}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : null}

              {check && check.curriculums.length && !errors.length ? (
                <div className="max-h-80 overflow-auto rounded-lg border border-border">
                  <Table aria-label="Curriculums in the file">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Row</TableHead>
                        <TableHead>Code</TableHead>
                        <TableHead>Curriculum</TableHead>
                        <TableHead>Major</TableHead>
                        <TableHead>Intake</TableHead>
                        <TableHead>Subjects</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {check.curriculums.map((row) => {
                        const subjects = subjectsOf(row.code);
                        return (
                          <TableRow key={row.row}>
                            <TableCell>{row.row}</TableCell>
                            <TableCell>{row.code}</TableCell>
                            <TableCell className="whitespace-normal">{row.name}</TableCell>
                            <TableCell>{row.majorCode}</TableCell>
                            <TableCell>{row.intakeYear}</TableCell>
                            <TableCell className="min-w-64 whitespace-normal">
                              {subjects.length ? subjects.join(", ") : "No subjects yet"}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              ) : null}

              <div className="flex flex-wrap justify-end gap-3">
                <Button type="button" variant="outline" disabled={phase === "importing"} onClick={() => { setOpen(false); clear(); }}>
                  {phase === "done" ? "Close" : "Cancel"}
                </Button>
                {phase !== "done" ? (
                  <Button type="button" disabled={!ready} onClick={() => void run()}>
                    <FileSpreadsheet aria-hidden />
                    {phase === "importing" ? "Importing…" : `Import ${plural(ready && check ? check.curriculumCount : 0, "curriculum")}`}
                  </Button>
                ) : null}
              </div>
            </div>
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  );
}
