import { evidenceLabel, evidenceReason, type EvidenceReference } from "./evidenceReference";
import { useId, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Flag, ShieldAlert, Send, Info } from "lucide-react";
import { Tooltip } from "radix-ui";
import { reportAttemptIntegrity } from "@/api/examOperations";
import { describeError } from "@/app/providers";
import { Button } from "@/shared/ui/primitives/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/ui/primitives/dialog";
import { Textarea } from "@/shared/ui/primitives/textarea";
import { toast } from "@/shared/ui/primitives/toast";

export function ReportIncidentButton({
  attemptId,
  studentName,
  iconOnly = false,
  framed = false,
  compact = false,
  evidence,
  getEvidence,
}: {
  attemptId: string;
  studentName: string;
  iconOnly?: boolean;
  framed?: boolean;
  compact?: boolean;
  evidence?: EvidenceReference;
  getEvidence?: () => EvidenceReference;
}) {
  const [capturedEvidence, setCapturedEvidence] = useState<EvidenceReference | undefined>(evidence);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"Suspected" | "Observed">("Suspected");
  const [reason, setReason] = useState("");
  const operation = useRef<string | null>(null);
  const id = useId();
  const client = useQueryClient();
  const report = useMutation({
    mutationFn: () => {
      operation.current ??= crypto.randomUUID();
      return reportAttemptIntegrity(attemptId, {
        operationId: operation.current,
        reportKind: kind,
        reason: capturedEvidence ? evidenceReason(capturedEvidence, reason.trim()) : reason.trim(),
        ...(capturedEvidence?.type === "activity" && capturedEvidence.attemptOffsetMs != null ? { attemptOffsetMs: capturedEvidence.attemptOffsetMs } : {}),
      });
    },
    onSuccess: async () => {
      setOpen(false);
      setReason("");
      operation.current = null;
      toast({
        title: "Incident reported",
        description:
          kind === "Observed"
            ? "The reported violation is highlighted in red."
            : "The suspected incident is highlighted in yellow.",
      });
      await Promise.all([
        client.invalidateQueries({ queryKey: ["candidate-alerts"] }),
        client.invalidateQueries({ queryKey: ["attempt-recording-marks", attemptId] }),
        client.invalidateQueries({
          queryKey: ["candidate-alert-history", attemptId],
        }),
        client.invalidateQueries({ queryKey: ["examiner", "integrity-reviews"] }),
        client.invalidateQueries({ queryKey: ["examiner", "integrity", attemptId] }),
        client.invalidateQueries({ queryKey: ["examiner", "monitoring"] }),
        client.invalidateQueries({ queryKey: ["examiner", "gradebook"] }),
        client.invalidateQueries({ queryKey: ["examiner", "gradebook-summary"] }),
      ]);
    },
  });
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!report.isPending) {
          setOpen(next);
          if (next) { report.reset(); const nextEvidence = getEvidence?.() ?? evidence; if (JSON.stringify(nextEvidence) !== JSON.stringify(capturedEvidence)) operation.current = null; setCapturedEvidence(nextEvidence); }
        }
      }}
    >
      <Tooltip.Provider delayDuration={150}>
      <Tooltip.Root>
      <Tooltip.Trigger asChild>
      <DialogTrigger asChild>
        <Button
          size={iconOnly && compact ? "exam-compact" : iconOnly && framed ? "icon" : "exam-compact"}
          variant={iconOnly && !framed ? "ghost" : "outline"}
          className={iconOnly && !framed ? "min-w-11" : undefined}
          aria-label={`Report incident for ${studentName}`}
        >
          <Flag aria-hidden className={iconOnly ? "size-3.5" : undefined} />
          {iconOnly ? null : "Report incident"}
        </Button>
      </DialogTrigger>
      </Tooltip.Trigger>
      {iconOnly ? <Tooltip.Portal><Tooltip.Content side="top" sideOffset={6} className="z-50 max-w-64 rounded-md bg-foreground px-3 py-2 text-sm text-background shadow-md">Report a suspected incident or observed violation for {studentName}.</Tooltip.Content></Tooltip.Portal> : null}
      </Tooltip.Root>
      </Tooltip.Provider>
      <DialogContent closeButtonSize="icon-exam">
        <DialogHeader>
          <div className="flex items-center gap-2"><Flag className="size-5 text-primary" aria-hidden /><DialogTitle variant="accent">Report an incident</DialogTitle></div>
          <DialogDescription>
            {studentName}
          </DialogDescription>
        </DialogHeader>
        {capturedEvidence ? <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm font-medium">{evidenceLabel(capturedEvidence)}</p> : null}
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (reason.trim() && !report.isPending) report.mutate();
          }}
        >
          <fieldset disabled={report.isPending} className="grid gap-2">
            <legend className="mb-2 text-sm font-semibold">Report type</legend>
            <div className="grid grid-cols-2 gap-3">
              {(["Suspected", "Observed"] as const).map((value) => {
                const suspected = value === "Suspected";
                const Icon = suspected ? AlertTriangle : ShieldAlert;
                return <label aria-label={suspected ? "Suspected incident" : "Observed violation"} key={value} htmlFor={`${id}-${value}`} className={`flex cursor-pointer items-start gap-2 rounded-lg border p-3 transition-colors focus-within:ring-2 focus-within:ring-ring ${kind === value ? suspected ? "border-warning-foreground/40 bg-warning text-warning-foreground" : "border-destructive/40 bg-destructive/10 text-destructive" : "border-border bg-background"}`}>
                  <input id={`${id}-${value}`} type="radio" name={`${id}-kind`} value={value} checked={kind === value} onChange={() => { setKind(value); operation.current = null; }} className="mt-1 shrink-0 accent-primary" />
                  <span className="min-w-0 text-sm"><span className="flex items-center gap-1.5 font-semibold"><Icon className="size-4 shrink-0" aria-hidden />{suspected ? "Suspected incident" : "Observed violation"}</span><span className="mt-1 block text-xs text-muted-foreground">{suspected ? "Needs investigation" : "Violation witnessed"}</span></span>
                </label>;
              })}
            </div>
          </fieldset>
          <label
            htmlFor={`${id}-reason`}
            className="grid gap-2 text-sm font-semibold"
          >
            Reason
            <Textarea
              id={`${id}-reason`}
              value={reason}
              disabled={report.isPending}
              required
              rows={4}
              aria-describedby={`${id}-count`}
              maxLength={capturedEvidence ? 2000 - evidenceReason(capturedEvidence, "").length : 2000}
              onChange={(event) => {
                setReason(event.target.value);
                operation.current = null;
              }}
              placeholder="What happened? Include the time and what you observed."
            />
          </label>
          <p id={`${id}-count`} className="-mt-2 text-right text-xs text-muted-foreground">{reason.length}/{capturedEvidence ? 2000 - evidenceReason(capturedEvidence, "").length : 2000}</p>
          <p className="flex items-start gap-2 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
            <Info aria-hidden className="size-4 shrink-0" />
            Sent for review. Scores and exam validity stay unchanged.
          </p>
          {report.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {describeError(report.error)} Your report has not been confirmed.
              Retry or edit the reason.
            </p>
          ) : null}
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              size="exam-compact"
              variant="outline"
              disabled={report.isPending}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="exam-compact"
              disabled={!reason.trim() || report.isPending}
            >
              <Send className="size-4" aria-hidden />
              {report.isPending ? "Submitting…" : "Submit report"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
