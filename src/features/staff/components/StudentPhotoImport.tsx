import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ImageUp, Upload } from "lucide-react";
import { describeError } from "@/app/providers";
import { getAccountPhoto, uploadAccountPhoto } from "@/api/accountPhotos";
import { getAllStudentUsers } from "@/api/admin";
import { Button } from "@/shared/ui/primitives/button";
import { ImportFileError } from "@/lib/excelSheetImport";
import { accountPhotoKey } from "./AccountPhotoDialog";
import { readStudentPhotos, type PhotoRow } from "../studentPhotoImport";

/** What happened to one photo once the upload ran. */
type Outcome = { state: "added" | "replaced" | "failed"; detail?: string };

const outcomeText = (outcome: Outcome) =>
  outcome.state === "added"
    ? "Photo added"
    : outcome.state === "replaced"
      ? "Photo replaced"
      : `Not uploaded: ${outcome.detail}`;

/**
 * ID photos for students who already have an account, from the ZIP chosen in the
 * import form when no Excel file goes with it. Each file is named after a student
 * code. Staff check the matches first, then upload; a student who already has a
 * photo gets the new one, and the list says so. Remount it (by key) for a new ZIP.
 */
export function StudentPhotoImport({ zip }: { zip: File }) {
  const queryClient = useQueryClient();
  const [rows, setRows] = useState<PhotoRow[] | null>(null);
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");

  const ready = (rows ?? []).filter((row) => row.file && row.student);
  const skipped = (rows ?? []).length - ready.length;
  const finished = Object.keys(outcomes).length > 0 && Object.keys(outcomes).length === ready.length;

  const forget = () => {
    setRows(null);
    setOutcomes({});
    setProgress("");
    setError("");
  };

  const check = useMutation({
    mutationFn: async (chosen: File) => readStudentPhotos(chosen, (await getAllStudentUsers()).items),
    onSuccess: (found) => {
      setRows(found);
      setOutcomes({});
      const matched = found.filter((row) => row.file).length;
      setProgress(`${matched} of ${found.length} photos match a student.`);
    },
    onError: (failure) => {
      forget();
      // A problem with the file itself is already worded for the person who chose it.
      setError(failure instanceof ImportFileError ? failure.message : describeError(failure));
    },
  });

  const upload = useMutation({
    mutationFn: async () => {
      const done: Record<string, Outcome> = {};
      // One at a time: the Backend stores each photo on its own, and a failure names its file.
      for (const [index, row] of ready.entries()) {
        setProgress(`Uploading photo ${index + 1} of ${ready.length}…`);
        const owner = { userId: row.student!.userId, role: "Student" };
        try {
          const current = await getAccountPhoto(owner);
          await uploadAccountPhoto(owner, row.file!, current?.revision);
          done[row.fileName] = { state: current ? "replaced" : "added" };
          void queryClient.invalidateQueries({ queryKey: accountPhotoKey(owner.userId) });
        } catch (failure) {
          done[row.fileName] = { state: "failed", detail: describeError(failure) };
        }
        setOutcomes({ ...done });
      }
      return done;
    },
    onSuccess: (done) => {
      const results = Object.values(done);
      const failed = results.filter((result) => result.state === "failed").length;
      const replaced = results.filter((result) => result.state === "replaced").length;
      const added = results.length - failed - replaced;
      setProgress(`Finished: ${added} added, ${replaced} replaced, ${failed} not uploaded.`);
    },
  });

  const busy = check.isPending || upload.isPending;

  return (
    <section aria-labelledby="existing-photos-heading" className="space-y-4 rounded-lg border border-border p-4">
        <h3 id="existing-photos-heading" className="font-semibold">Photos for students who already have an account</h3>
        <p className="text-sm text-muted-foreground">
          No Excel file is chosen, so these photos update existing students. A student who already has a photo gets the
          new one.
        </p>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" disabled={!zip || busy} onClick={() => zip && check.mutate(zip)}>
            <ImageUp aria-hidden />
            {check.isPending ? "Checking…" : "Check photos"}
          </Button>
          {rows ? (
            <Button disabled={ready.length === 0 || busy || finished} onClick={() => upload.mutate()}>
              <Upload aria-hidden />
              {upload.isPending ? "Uploading…" : `Upload ${ready.length} ${ready.length === 1 ? "photo" : "photos"}`}
            </Button>
          ) : null}
        </div>
        {progress ? (
          <p role="status" className="rounded-lg border border-border p-3 text-sm">
            {progress}
            {rows && skipped > 0 && !upload.isPending && !finished
              ? ` ${skipped} ${skipped === 1 ? "file" : "files"} will be skipped; see the reasons below.`
              : ""}
          </p>
        ) : null}
        {rows ? (
          <div className="max-h-96 overflow-auto rounded-lg border border-border">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Photos in the ZIP and the student each one belongs to</caption>
              <thead className="sticky top-0 bg-muted">
                <tr>
                  <th scope="col" className="p-3">File</th>
                  <th scope="col" className="p-3">Student</th>
                  <th scope="col" className="p-3">Result</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const outcome = outcomes[row.fileName];
                  const bad = Boolean(row.problem) || outcome?.state === "failed";
                  return (
                    <tr key={row.fileName} className="border-t border-border">
                      <th scope="row" className="p-3 font-normal break-all">{row.fileName}</th>
                      <td className="p-3">
                        {row.student ? `${row.student.userCode} · ${row.student.fullName ?? "Unnamed student"}` : "—"}
                      </td>
                      <td className={bad ? "p-3 font-medium text-destructive" : "p-3"}>
                        {row.problem ? `Skipped: ${row.problem}` : outcome ? outcomeText(outcome) : "Ready to upload"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
    </section>
  );
}
