import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Download, FileSpreadsheet, Upload } from "lucide-react";
import { describeError } from "@/app/providers";
import {
  commitAccountImport, downloadAccountImportCredentials, getAccountImport, getAccountImportPhoto, getAccountImportResult,
  getAccountImportTemplate, MAX_PHOTOS_ZIP_BYTES, previewAccountImport, type AccountImportBatch,
} from "@/api/accountImports";
import { PageHeading } from "@/components/workbench/Workbench";
import { Button } from "@/shared/ui/primitives/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/primitives/card";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
import { ImportFileError } from "@/lib/excelSheetImport";
import { StudentPhotoImport } from "../components/StudentPhotoImport";
import { ACCOUNT_SHEETS, createCombinedAccountTemplate, splitAccountWorkbook } from "../accountImportWorkbook";

function saveFile(file: { blob: Blob; fileName: string | null }, fallback: string) {
  const url = URL.createObjectURL(file.blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.fileName ?? fallback;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const staffImportRoles = ["Student", "Lecturer", "Examiner"];
/** One workbook with a sheet per role; offered when the actor may import more than one role. */
const ALL_ROLES = "All";
const sheetOf = (role: string) => ACCOUNT_SHEETS.find((entry) => entry.role === role)?.sheet ?? role;
const explain = (error: unknown) => (error instanceof ImportFileError ? error.message : describeError(error));

const PHOTO_STATUS: Record<string, string> = {
  Ready: "Ready", Attached: "Attached", Pending: "Uploading", Missing: "No photo", Invalid: "Invalid photo",
};

/** The photo staged for one row, fetched only when asked for: its link is short-lived. */
function RowPhoto({ batchId, rowNumber, status, account }: { batchId: string; rowNumber: number; status: string; account: string }) {
  const [shown, setShown] = useState(false);
  const photo = useQuery({ queryKey: ["staff-account-import", batchId, "photo", rowNumber], queryFn: () => getAccountImportPhoto(batchId, rowNumber),
    enabled: shown, staleTime: 60_000, retry: false, meta: { silent: true } });
  const label = PHOTO_STATUS[status] ?? status;
  if (status !== "Ready" && status !== "Attached") return <>{label}</>;
  return <div className="flex flex-wrap items-center gap-3">
    <span>{label}</span>
    {shown && photo.data ? <img src={photo.data.url} alt={`Portrait of ${account}`} className="size-16 rounded-md border border-border object-cover" /> : null}
    {shown && photo.isPending ? <span role="status">Loading photo…</span> : null}
    {shown && photo.isError ? <span role="alert" className="text-destructive">{describeError(photo.error)}</span> : null}
    <Button variant="outline" aria-label={`${shown ? "Hide" : "View"} photo of ${account}`} onClick={() => setShown((value) => !value)}>{shown ? "Hide" : "View"}</Button>
  </div>;
}

type AccountImportsRouteProps = {
  /** Roles this actor may import. Admins import only Staff. */
  roles?: readonly string[];
  title?: string;
  /** Admins choose which university the imported accounts belong to. */
  universitySlot?: (props: { value: string; onChange: (value: string) => void }) => ReactNode;
  backTo?: { label: string; to: string };
};

/** One batch: its rows, the confirm step and the result files. */
function BatchReview({ batchId, label }: { batchId: string; label?: string }) {
  const [operationId, setOperationId] = useState("");
  const [message, setMessage] = useState("");
  const batchQuery = useQuery({ queryKey: ["staff-account-import", batchId], queryFn: () => getAccountImport(batchId),
    refetchInterval: (query) => ["Queued", "Processing"].includes(query.state.data?.status ?? "") ? 3000 : false });
  const batch = batchQuery.data;
  const commit = useMutation({ mutationFn: ({ current, key }: { current: AccountImportBatch; key: string }) => commitAccountImport(current, key),
    onSuccess: () => { setMessage("Import started. The result will update automatically."); void batchQuery.refetch(); },
    onError: (error) => setMessage(describeError(error)) });
  const download = async (kind: "result" | "credentials") => {
    try {
      saveFile(kind === "result" ? await getAccountImportResult(batchId) : await downloadAccountImportCredentials(batchId), `learnable-${kind}.xlsx`);
      if (kind === "credentials") void batchQuery.refetch();
      setMessage(kind === "credentials" ? "Credentials downloaded. This file can only be downloaded once; store it securely." : "File downloaded.");
    } catch (error) { setMessage(describeError(error)); }
  };
  const named = label ? `${label} · ` : "";
  const withPhotos = batch?.role === "Student";
  const photoCount = (batch?.rows ?? []).filter((row) => row.photoStatus === "Ready" || row.photoStatus === "Attached").length;
  return <>
    {message ? <p role="status" className="rounded-lg border border-border p-3 text-sm">{named}{message}</p> : null}
    {batchQuery.isPending ? <p role="status">Loading the import…</p> : null}
    {batchQuery.isError ? <div role="alert">{describeError(batchQuery.error)} <Button variant="outline" onClick={() => void batchQuery.refetch()}>Retry</Button></div> : null}
    {batch ? <Card><CardHeader><CardTitle>Import review · {named}{batch.status ?? "Unknown"}</CardTitle></CardHeader><CardContent className="space-y-4">
      <p className="text-sm">{batch.totalRows} rows · {batch.errorRows} with errors · {withPhotos ? `${photoCount} with a photo · ` : ""}Preview expires {new Date(batch.expiresAt).toLocaleString()}</p>
      {batch.failureCode ? <p role="alert" className="text-sm text-destructive">Import failed: {batch.failureCode}</p> : null}
      <div className="max-h-96 overflow-auto rounded-lg border border-border"><table className="w-full text-left text-sm"><thead className="sticky top-0 bg-muted"><tr><th className="p-3">Row</th><th className="p-3">Account</th><th className="p-3">Status</th>{withPhotos ? <th className="p-3">Photo</th> : null}<th className="p-3">Issues</th></tr></thead><tbody>{(batch.rows ?? []).map((row) => <tr key={row.rowNumber} className="border-t border-border"><td className="p-3">{row.rowNumber}</td><td className="p-3">{row.values?.UserCode ?? row.values?.Email ?? "—"}</td><td className="p-3">{row.status ?? "—"}</td>{withPhotos ? <td className="p-3">{row.photoStatus ? <RowPhoto batchId={batchId} rowNumber={row.rowNumber} status={row.photoStatus} account={row.values?.UserCode ?? `row ${row.rowNumber}`} /> : "—"}</td> : null}<td className="p-3">{row.errors?.map((error) => `${error.field ?? "Row"}: ${error.code ?? "Invalid"}`).join("; ") || "—"}</td></tr>)}</tbody></table></div>
      <div className="flex flex-wrap gap-3">
        <Button disabled={batch.status !== "Preview" || batch.errorRows > 0 || commit.isPending} onClick={() => { const key = operationId || crypto.randomUUID(); setOperationId(key); commit.mutate({ current: batch, key }); }}><FileSpreadsheet aria-hidden />{commit.isPending ? "Starting…" : label ? `Create ${label.toLowerCase()} accounts` : "Create accounts"}</Button>
        <Button variant="outline" onClick={() => void batchQuery.refetch()}>Refresh status</Button>
        {batch.status === "Committed" || batch.status === "Failed" ? <Button variant="outline" onClick={() => void download("result")}><Download aria-hidden />Download results</Button> : null}
        {batch.credentialsAvailable ? <Button onClick={() => void download("credentials")}><Download aria-hidden />Download passwords once</Button> : null}
      </div>
      {batch.credentialsAvailable ? <p className="text-sm text-muted-foreground">Temporary passwords are available for a single download until {batch.credentialsExpiresAt ? new Date(batch.credentialsExpiresAt).toLocaleString() : "they expire"}. Keep the file secure.</p> : null}
    </CardContent></Card> : null}
  </>;
}

export function AccountImportsRoute({ roles = staffImportRoles, title = "Import accounts", universitySlot, backTo }: AccountImportsRouteProps = {}) {
  const [role, setRole] = useState(roles[0]);
  const [universityId, setUniversityId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [photos, setPhotos] = useState<File | null>(null);
  const [photosError, setPhotosError] = useState("");
  const [batches, setBatches] = useState<{ batchId: string; label?: string }[]>([]);
  const [message, setMessage] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const everyRole = role === ALL_ROLES;
  // The Backend accepts photos for Student imports only.
  const takesPhotos = role === "Student" || (everyRole && roles.includes("Student"));
  const choosePhotos = (chosen: File | null) => {
    const problem = !chosen ? "" : !/\.zip$/i.test(chosen.name) ? "Choose a .zip file." : chosen.size > MAX_PHOTOS_ZIP_BYTES ? "The photos ZIP must not exceed 50 MB." : "";
    setPhotosError(problem);
    setPhotos(problem ? null : chosen);
  };
  const target = universitySlot ? universityId : undefined;
  const forget = () => { setBatches([]); setProblems([]); };
  const preview = useMutation({
    mutationFn: async (): Promise<{ made: { batchId: string; label?: string }[]; failed: string[] }> => {
      if (!everyRole) return { made: [{ batchId: (await previewAccountImport(role, file!, target, takesPhotos ? photos : null)).batchId }], failed: [] };
      // The Backend takes one role per upload, so each filled sheet becomes its own batch.
      const made: { batchId: string; label?: string }[] = [];
      const failed: string[] = [];
      for (const part of await splitAccountWorkbook(file!)) {
        try { made.push({ batchId: (await previewAccountImport(part.role, part.file, target, part.role === "Student" ? photos : null)).batchId, label: part.sheet }); }
        catch (error) { failed.push(`${part.sheet}: ${describeError(error)}`); }
      }
      return { made, failed };
    },
    onSuccess: ({ made, failed }) => {
      setBatches(made);
      setProblems(failed);
      setMessage(everyRole && made.length ? `${made.map((entry) => entry.label).join(", ")} checked. Review and confirm each role below.` : "");
    },
    onError: (error) => { forget(); setMessage(explain(error)); },
  });
  const downloadTemplate = async () => {
    try {
      saveFile(everyRole ? { blob: await createCombinedAccountTemplate(), fileName: "LearnAble_All_Roles_Import_Template_EN.xlsx" } : await getAccountImportTemplate(role, target), "learnable-template.xlsx");
      setMessage("File downloaded.");
    } catch (error) { setMessage(explain(error)); }
  };

  return <div className="space-y-6">
    <PageHeading title={title}>{backTo ? <Button asChild variant="outline"><Link to={backTo.to}>{backTo.label}</Link></Button> : null}</PageHeading>
    <Card><CardHeader><CardTitle>Prepare an Excel file</CardTitle></CardHeader><CardContent className="space-y-4">
      <p className="text-sm text-muted-foreground">{everyRole ? `Download the all-roles template, fill the ${roles.map(sheetOf).join(", ")} sheets you need, then upload the .xlsx file. Each sheet is checked and confirmed as its own batch.` : roles.length > 1 ? "Download the template for one role, complete the rows, then upload the .xlsx file to check every account before creating it. Choose All roles to import every role from one workbook." : `Download the ${roles[0]} template, complete the rows, then upload the .xlsx file to check every account before creating it.`}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {roles.length > 1 ? <div className="space-y-2"><Label htmlFor="import-role">Account role</Label><select id="import-role" className="flex min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm" value={role} onChange={(event) => { setRole(event.target.value); setFile(null); choosePhotos(null); forget(); setMessage(""); }}>{roles.map((value) => <option key={value} value={value}>{value}</option>)}<option value={ALL_ROLES}>All roles (one workbook)</option></select></div> : null}
        {universitySlot ? <div>{universitySlot({ value: universityId, onChange: (value) => { setUniversityId(value); forget(); } })}</div> : null}
        <div className="space-y-2"><Label htmlFor="import-file">Completed Excel file</Label><Input key={role} id="import-file" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => { setFile(event.target.files?.[0] ?? null); forget(); }} /></div>
        {takesPhotos ? <div className="space-y-2"><Label htmlFor="import-photos">Student photos (.zip, optional)</Label><Input key={role} id="import-photos" type="file" accept=".zip,application/zip,application/x-zip-compressed" aria-describedby="import-photos-hint" aria-invalid={Boolean(photosError)} onChange={(event) => { choosePhotos(event.target.files?.[0] ?? null); forget(); }} />
          <p id="import-photos-hint" className="text-sm text-muted-foreground">JPEG or PNG, one per student, named after the student code (for example SE123.jpg). Up to 5 MB per photo and 50 MB for the ZIP. Students without a photo are still imported.</p>
          {photosError ? <p role="alert" className="text-sm text-destructive">{photosError}</p> : null}</div> : null}
      </div>
      <div className="flex flex-wrap gap-3"><Button variant="outline" disabled={Boolean(universitySlot && !universityId)} onClick={() => void downloadTemplate()}><Download aria-hidden />Download template</Button><Button disabled={!file || preview.isPending || Boolean(universitySlot && !universityId)} onClick={() => preview.mutate()}><Upload aria-hidden />{preview.isPending ? "Checking…" : "Preview import"}</Button></div>
    </CardContent></Card>
    {message ? <p role="status" className="rounded-lg border border-border p-3 text-sm">{message}</p> : null}
    {problems.length ? <div role="alert" className="rounded-lg border border-destructive p-3 text-sm text-destructive"><p className="font-medium">These sheets could not be checked:</p><ul className="mt-1 list-disc pl-5">{problems.map((problem) => <li key={problem}>{problem}</li>)}</ul></div> : null}
    {batches.map((entry) => <BatchReview key={entry.batchId} batchId={entry.batchId} label={entry.label} />)}
    {/* Photos for students who already have an account. Only Staff may change a student's photo. */}
    {!universitySlot && roles.includes("Student") ? <StudentPhotoImport /> : null}
  </div>;
}
