import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, MonitorDown, Upload } from "lucide-react";
import {
  currentDesktopRelease,
  desktopReleaseDownloadUrl,
  getDesktopReleases,
  publishDesktopRelease,
  uploadDesktopRelease,
  type DesktopRelease,
} from "@/api/desktopReleases";
import { Button } from "@/shared/ui/primitives/button";
import { Checkbox } from "@/shared/ui/primitives/checkbox";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/primitives/table";
import { PageHeading, StatusBadge } from "@/components/workbench/Workbench";
import { RequiredMark, TextField } from "@/components/workbench/Fields";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { describeError } from "@/app/providers";
import { adminKeys, useAdminWrite, useExpiredAdminSession } from "../api/useAdminData";
import { ConfirmAction, EmptyRow, FormDialog, TablePanel } from "../components/AdminSurfaces";
import { formatBytes, formatDateTime } from "../components/SystemSurfaces";

/**
 * The LearnAble exam app for computers. Students sit exams in the desktop app,
 * so the admin uploads each installer here. An upload is stored as a draft;
 * publishing makes it the version the public Download page offers.
 */

const resource = "desktop-releases";
const INSTALLER_TYPES = ".exe,.msi,.zip";
const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;

type Draft = { version: string; releaseNotes: string; isRequired: boolean; file: File | null };
const emptyDraft: Draft = { version: "", releaseNotes: "", isRequired: false, file: null };

/** "LearnAble-0.1.0-portable.exe" → "0.1.0", so the admin rarely types it. */
export const versionFromFileName = (name: string) =>
  name.replace(/(\.(exe|msi|zip))+$/i, "").match(/\d+\.\d+\.\d+(?:-(?!portable|setup|win|x64)[0-9A-Za-z.]+)?/i)?.[0] ?? "";

export function validateRelease(draft: Draft, existing: readonly DesktopRelease[]): string[] {
  const found: string[] = [];
  const version = draft.version.trim();
  if (!version) found.push("Version is required, for example 0.1.0.");
  else if (!VERSION_PATTERN.test(version)) found.push("Version must look like 0.1.0: three numbers separated by dots.");
  else if (existing.some((release) => release.version === version))
    found.push(`Version ${version} is already uploaded. Use a new version number.`);
  if (!draft.file) found.push("Installer file: choose the file to upload.");
  else if (!/\.(exe|msi|zip)$/i.test(draft.file.name))
    found.push("Installer file must be an .exe, .msi or .zip file.");
  else if (draft.file.size === 0) found.push("Installer file is empty. Choose the file again.");
  if (draft.releaseNotes.length > 4000) found.push("Release notes can be at most 4,000 characters.");
  return found;
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-semibold break-words">{children}</dd>
    </div>
  );
}

function CurrentRelease({ release }: { release: DesktopRelease | null }) {
  return (
    <section aria-labelledby="current-release" className="rounded-2xl border border-border p-5">
      <h2 id="current-release" className="flex items-center gap-2 text-lg font-bold">
        <MonitorDown aria-hidden className="size-5" />
        Version people download now
      </h2>
      {release ? (
        <>
          <dl className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Detail label="Version">{release.version}</Detail>
            <Detail label="Platform">{release.platform}</Detail>
            <Detail label="File">
              {release.fileName ?? "Not given"} · {formatBytes(release.fileSize)}
            </Detail>
            <Detail label="Published">{release.publishedAt ? formatDateTime(release.publishedAt) : "Not given"}</Detail>
          </dl>
          {release.releaseNotes ? <p className="mt-4 whitespace-pre-line">{release.releaseNotes}</p> : null}
          <Button asChild variant="outline" className="mt-4">
            <a href={desktopReleaseDownloadUrl(release)} download>
              <Download aria-hidden />
              Download version {release.version}
            </a>
          </Button>
        </>
      ) : (
        <p className="mt-3 text-muted-foreground">
          Nothing is published yet, so the public Download page has no file to offer. Upload the installer, then
          publish it.
        </p>
      )}
    </section>
  );
}

export function ExamAppReleasesRoute() {
  useRouteAnnouncer("Exam app · LearnAble Admin", "Exam app");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState("10");
  const [uploading, setUploading] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [errors, setErrors] = useState<string[]>([]);
  const [publishing, setPublishing] = useState<DesktopRelease | null>(null);

  const list = useQuery({ queryKey: adminKeys.list(resource), queryFn: getDesktopReleases });
  useExpiredAdminSession(list.error);
  const all = list.data ?? [];
  const current = currentDesktopRelease(all);
  const pages = Math.max(1, Math.ceil(all.length / Number(size)));
  const rows = all.slice((page - 1) * Number(size), page * Number(size));

  const close = () => {
    setUploading(false);
    setDraft(emptyDraft);
    setErrors([]);
  };
  const upload = useAdminWrite({
    resource,
    action: "Upload exam app",
    mutationFn: () =>
      uploadDesktopRelease({
        platform: "Windows",
        version: draft.version,
        releaseNotes: draft.releaseNotes,
        isRequired: draft.isRequired,
        file: draft.file!,
      }).then(() => undefined),
    onSuccess: close,
    // The dialog stays open with the chosen file, and the server's reason stays in it, not only in a toast.
    onError: (error) => setErrors([`Upload failed: ${describeError(error)} Nothing was saved; check the details and upload again.`]),
  });
  const publish = useAdminWrite<DesktopRelease>({
    resource,
    action: "Publish exam app",
    mutationFn: (release) => publishDesktopRelease(release.id),
    onSuccess: () => setPublishing(null),
    onError: () => setPublishing(null),
  });

  const submit = () => {
    const found = validateRelease(draft, all);
    setErrors(found);
    if (!found.length) upload.mutate();
  };
  const chooseFile = (file: File | null) =>
    setDraft((old) => ({
      ...old,
      file,
      version: old.version || (file ? versionFromFileName(file.name) : ""),
    }));
  const fieldError = (prefix: string) => errors.find((error) => error.startsWith(prefix));
  const fileError = fieldError("Installer file");

  return (
    <div className="space-y-6">
      <PageHeading
        title="Exam app"
        description="Students take exams in the LearnAble app for Windows. Upload each new installer here, then publish it to offer it on the public Download page."
      >
        <Button
          onClick={() => {
            setDraft(emptyDraft);
            setErrors([]);
            setUploading(true);
          }}
        >
          <Upload aria-hidden />
          Upload new version
        </Button>
      </PageHeading>

      {list.isPending || list.error ? null : <CurrentRelease release={current} />}

      <TablePanel
        heading="Uploaded versions"
        shown={rows.length}
        total={all.length}
        noun="versions"
        tableLabel="Uploaded versions of the exam app"
        read={list}
        page={page}
        pages={pages}
        size={size}
        onPage={setPage}
        onSize={(value) => {
          setSize(value);
          setPage(1);
        }}
        tableClassName="min-w-[920px]"
      >
        <TableHeader>
          <TableRow>
            <TableHead>Version</TableHead>
            <TableHead>File</TableHead>
            <TableHead>Uploaded</TableHead>
            <TableHead>Update</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <EmptyRow columns={6} title="No versions uploaded yet" hint="Choose Upload new version to add the first installer." />
          ) : (
            rows.map((release) => {
              const live = release.id === current?.id;
              return (
                <TableRow key={release.id}>
                  <TableCell>
                    <p className="font-bold">{release.version}</p>
                    <p className="text-sm text-muted-foreground">{release.platform}</p>
                  </TableCell>
                  <TableCell>
                    <p className="break-all">{release.fileName ?? "Not given"}</p>
                    <p className="text-sm text-muted-foreground">{formatBytes(release.fileSize)}</p>
                  </TableCell>
                  <TableCell>{release.uploadedAt ? formatDateTime(release.uploadedAt) : "Not given"}</TableCell>
                  <TableCell>{release.isRequired ? "Required" : "Optional"}</TableCell>
                  <TableCell>
                    <StatusBadge value={live ? "Published · current" : release.published ? "Published" : "Draft"} />
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-2">
                      {!live ? (
                        <Button variant="outline" onClick={() => setPublishing(release)}>
                          Publish<span className="sr-only"> version {release.version}</span>
                        </Button>
                      ) : null}
                      <Button asChild variant="ghost">
                        <a href={desktopReleaseDownloadUrl(release)} download>
                          <Download aria-hidden />
                          Download<span className="sr-only"> version {release.version}</span>
                        </a>
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </TablePanel>

      <FormDialog
        open={uploading}
        onOpenChange={(open) => (open ? setUploading(true) : close())}
        title="Upload new version"
        description="The file is stored as a draft. Publish it afterwards to offer it for download."
        submitLabel="Upload"
        pending={upload.isPending}
        errors={errors}
        onSubmit={submit}
      >
        <div className="space-y-2">
          <Label htmlFor="exam-app-file">Installer file (.exe, .msi or .zip)<RequiredMark /></Label>
          <Input
            id="exam-app-file"
            type="file"
            accept={INSTALLER_TYPES}
            aria-required
            aria-invalid={!!fileError}
            aria-describedby={fileError ? "exam-app-file-error" : "exam-app-file-hint"}
            disabled={upload.isPending}
            onChange={(event) => chooseFile(event.target.files?.[0] ?? null)}
          />
          {fileError ? (
            <p id="exam-app-file-error" className="text-sm text-destructive">
              {fileError}
            </p>
          ) : (
            <p id="exam-app-file-hint" className="text-sm text-muted-foreground">
              {draft.file
                ? `${draft.file.name} · ${formatBytes(draft.file.size)}`
                : "For Windows. Large files can take a few minutes to upload."}
            </p>
          )}
        </div>
        <TextField
          label="Version"
          required
          value={draft.version}
          onChange={(version) => setDraft((old) => ({ ...old, version }))}
          error={fieldError("Version")}
          disabled={upload.isPending}
        />
        <TextField
          label="Release notes (optional)"
          multiline
          value={draft.releaseNotes}
          onChange={(releaseNotes) => setDraft((old) => ({ ...old, releaseNotes }))}
          error={fieldError("Release notes")}
          disabled={upload.isPending}
        />
        <div className="flex min-h-11 items-center gap-3">
          <Checkbox
            id="exam-app-required"
            checked={draft.isRequired}
            disabled={upload.isPending}
            onCheckedChange={(checked) => setDraft((old) => ({ ...old, isRequired: checked === true }))}
          />
          <Label htmlFor="exam-app-required">Required update: older versions must update before the next exam</Label>
        </div>
      </FormDialog>

      <ConfirmAction
        open={publishing !== null}
        onOpenChange={(open) => (open ? undefined : setPublishing(null))}
        title={`Publish version ${publishing?.version ?? ""}?`}
        description="It replaces the version on the public Download page, and the exam app offers it as the update."
        confirmLabel="Publish"
        pendingLabel="Publishing…"
        pending={publish.isPending}
        onConfirm={() => publishing && publish.mutate(publishing)}
      />
    </div>
  );
}
