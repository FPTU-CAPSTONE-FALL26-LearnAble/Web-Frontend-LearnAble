import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert, CircleCheck, Download, Loader2 } from "lucide-react";
import { describeError } from "@/app/providers";
import type { ContactRequest } from "@/api/universityContact";
import { Button } from "@/shared/ui/primitives/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/primitives/dialog";
import { Input } from "@/shared/ui/primitives/input";
import { toast } from "@/shared/ui/primitives/toast";
import { adminKeys } from "../api/useAdminData";
import {
  BulkSetupError,
  draftErrors,
  draftFor,
  setUpRequest,
  stageAdvice,
  type BulkDraft,
  type BulkSuccess,
} from "../bulkUniversitySetup";
import { temporaryPassword } from "../routes/UniversitySetupRoute";
import { contactRequestResource } from "./UniversityRequestSurfaces";

type Outcome =
  | { requestId: string; name: string; ok: true; result: BulkSuccess }
  | { requestId: string; name: string; ok: false; error: string; advice: string };

const FIELDS = [
  ["code", "University code"],
  ["name", "University name"],
  ["staffName", "Staff full name"],
  ["staffEmail", "Staff email"],
] as const;

/**
 * Review, then approve and set up, the requests ticked in the list. Every
 * value comes from the request and can be corrected before anything is
 * created. The outcome of each request stays on screen, with the temporary
 * passwords, until the dialog is closed.
 */
export function BulkSetupDialog({
  rows,
  onClose,
}: {
  /** The ticked requests; the dialog is open while there are any. */
  rows: ContactRequest[];
  /** `finished` is true once requests were set up, so the list can clear its ticks. */
  onClose: (finished: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [drafts, setDrafts] = useState<BulkDraft[]>(() => rows.map(draftFor));
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [progress, setProgress] = useState<number | null>(null);
  const [outcomes, setOutcomes] = useState<Outcome[] | null>(null);
  const running = progress !== null && !outcomes;
  const edit = (requestId: string, key: keyof BulkDraft, value: string) =>
    setDrafts((old) => old.map((draft) => (draft.requestId === requestId ? { ...draft, [key]: value } : draft)));

  const run = async () => {
    const found = draftErrors(drafts);
    setErrors(found);
    if (Object.keys(found).length) return;
    const done: Outcome[] = [];
    // One after another: each request is several calls, and the admin sees where it stopped.
    for (const [index, draft] of drafts.entries()) {
      setProgress(index + 1);
      const row = rows.find((candidate) => candidate.requestId === draft.requestId)!;
      try {
        const result = await setUpRequest(row, draft, temporaryPassword(), describeError);
        done.push({ requestId: draft.requestId, name: draft.name, ok: true, result });
      } catch (error) {
        const stage = error instanceof BulkSetupError ? error.stage : "nothing";
        done.push({
          requestId: draft.requestId,
          name: draft.name,
          ok: false,
          error: error instanceof Error ? error.message : describeError(error),
          advice: stageAdvice(stage),
        });
      }
    }
    for (const resource of [contactRequestResource, "universities", "users"]) {
      void queryClient.invalidateQueries({ queryKey: adminKeys.resource(resource) });
    }
    setOutcomes(done);
  };

  const succeeded = (outcomes ?? []).flatMap((outcome) => (outcome.ok ? [outcome.result] : []));
  const failed = (outcomes ?? []).length - succeeded.length;
  const download = async () => {
    try {
      const writer = await import("@/lib/excelExport");
      await writer.downloadTableWorkbook({
        name: "university-staff-sign-in",
        sheet: "Staff sign-in details",
        rows: succeeded,
        columns: [
          { header: "University code", value: (row) => row.universityCode },
          { header: "University", value: (row) => row.universityName },
          { header: "Staff full name", value: (row) => row.staffName },
          { header: "Staff email", value: (row) => row.staffEmail },
          { header: "Account code", value: (row) => row.userCode },
          { header: "Temporary password", value: (row) => row.password },
        ],
      });
    } catch {
      toast({ title: "Export failed", description: "The Excel file could not be prepared. Please try again.", variant: "error" });
    }
  };

  return (
    <Dialog open onOpenChange={(open) => (!open && !running ? onClose(Boolean(outcomes)) : undefined)}>
      <DialogContent className="max-h-[92vh] w-[min(96vw,1100px)] max-w-none overflow-y-auto sm:max-w-none">
        <DialogHeader>
          <DialogTitle>{outcomes ? "Setup results" : `Approve and set up ${rows.length} ${rows.length === 1 ? "request" : "requests"}`}</DialogTitle>
          <DialogDescription>
            {outcomes
              ? "Each university is created inactive. Send the sign-in details, then activate each one from its request."
              : "Check the values taken from each request. Confirming approves the request, creates the university (inactive) and its first Staff account with a temporary password."}
          </DialogDescription>
        </DialogHeader>

        {outcomes ? (
          <div className="space-y-4">
            <p role="status" className="font-bold">
              {succeeded.length} set up{failed ? `, ${failed} not completed` : ""}.
            </p>
            <ul className="space-y-2">
              {outcomes.map((outcome) => (
                <li key={outcome.requestId} className="flex gap-3 rounded-lg border border-border p-3">
                  {outcome.ok ? (
                    <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-success-foreground" />
                  ) : (
                    <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-destructive" />
                  )}
                  <div className="min-w-0 space-y-1">
                    <p className="font-bold break-words">
                      {outcome.name} — {outcome.ok ? "Set up" : "Not completed"}
                    </p>
                    {outcome.ok ? (
                      <p className="text-sm break-words">
                        {outcome.result.universityCode} · Staff {outcome.result.staffEmail} · Temporary password{" "}
                        <span className="font-mono font-bold">{outcome.result.password}</span>
                      </p>
                    ) : (
                      <p className="text-sm break-words">
                        {outcome.error} {outcome.advice}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {succeeded.length > 0 && (
              <p className="text-sm text-muted-foreground">
                The temporary passwords are not shown again after you close this window. Download them now and send each
                university its sign-in details.
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
              {succeeded.length > 0 && (
                <Button type="button" variant="outline" onClick={() => void download()}>
                  <Download aria-hidden />
                  Download sign-in details (Excel)
                </Button>
              )}
              <Button type="button" onClick={() => onClose(true)}>
                Done
              </Button>
            </div>
          </div>
        ) : (
          <form
            noValidate
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void run();
            }}
          >
            {Object.keys(errors).length > 0 && (
              <p role="alert" className="rounded-xl border border-destructive bg-destructive/10 p-4 font-bold text-destructive">
                Fix the marked requests before continuing. Nothing has been created.
              </p>
            )}
            <ul className="space-y-4">
              {drafts.map((draft, index) => {
                const row = rows[index];
                const found = errors[draft.requestId] ?? [];
                const errorId = `bulk-errors-${draft.requestId}`;
                return (
                  <li key={draft.requestId}>
                    <fieldset disabled={running} className="space-y-3 rounded-xl border border-border p-4">
                      <legend className="px-1 font-bold">
                        {index + 1}. {row.universityName}
                      </legend>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[10rem_1fr_1fr_1fr]">
                        {FIELDS.map(([key, label]) => {
                          const id = `bulk-${key}-${draft.requestId}`;
                          return (
                            <div key={key} className="space-y-1">
                              <label htmlFor={id} className="text-sm font-semibold">
                                {label}
                              </label>
                              <Input
                                id={id}
                                type={key === "staffEmail" ? "email" : "text"}
                                value={draft[key]}
                                aria-invalid={found.some((message) => message.startsWith(label)) || undefined}
                                aria-describedby={found.length ? errorId : undefined}
                                onChange={(event) => edit(draft.requestId, key, event.target.value)}
                              />
                            </div>
                          );
                        })}
                      </div>
                      {found.length > 0 && (
                        <ul id={errorId} className="list-inside list-disc text-sm font-semibold text-destructive">
                          {found.map((message) => (
                            <li key={message}>{message}</li>
                          ))}
                        </ul>
                      )}
                    </fieldset>
                  </li>
                );
              })}
            </ul>
            <p role="status" className="min-h-6 text-sm font-semibold">
              {running ? `Setting up ${progress} of ${drafts.length}…` : ""}
            </p>
            <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
              <Button type="button" variant="outline" disabled={running} onClick={() => onClose(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={running}>
                {running && <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />}
                {running ? "Setting up…" : `Approve and set up ${drafts.length}`}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
