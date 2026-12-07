import { useId, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Flag } from "lucide-react";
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
}: {
  attemptId: string;
  studentName: string;
  iconOnly?: boolean;
  framed?: boolean;
  compact?: boolean;
}) {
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
        reason: reason.trim(),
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
          if (next) report.reset();
        }
      }}
    >
      <Tooltip.Provider delayDuration={150}>
      <Tooltip.Root>
      <Tooltip.Trigger asChild>
      <DialogTrigger asChild>
        <Button
          size={iconOnly && compact ? "exam-compact" : iconOnly && framed ? "icon-exam" : "exam-compact"}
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
          <DialogTitle>Report an incident</DialogTitle>
          <DialogDescription>
            {studentName} · Record what you noticed during this attempt.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (reason.trim() && !report.isPending) report.mutate();
          }}
        >
          <label
            htmlFor={`${id}-kind`}
            className="grid gap-2 text-sm font-semibold"
          >
            Report type
            <select
              id={`${id}-kind`}
              value={kind}
              disabled={report.isPending}
              onChange={(event) => {
                setKind(event.target.value as "Suspected" | "Observed");
                operation.current = null;
              }}
              className="min-h-11 rounded-lg border border-input bg-background px-3 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <option value="Suspected">Suspected incident — yellow</option>
              <option value="Observed">Observed violation — red</option>
            </select>
          </label>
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
              maxLength={2000}
              onChange={(event) => {
                setReason(event.target.value);
                operation.current = null;
              }}
              placeholder="Describe the incident and any supporting observations."
            />
          </label>
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
            Submitting a report flags the attempt for review. It does not
            invalidate the exam or change the score.
          </p>
          {report.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {describeError(report.error)} Your report has not been confirmed.
              Retry or edit the reason.
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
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
              {report.isPending ? "Submitting…" : "Submit report"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
