import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock3 } from "lucide-react";
import { useState } from "react";
import { Tooltip } from "radix-ui";
import { describeError } from "@/app/providers";
import {
  extendAttemptTime,
  getAttemptTimeExtension,
} from "@/api/timeExtensions";
import { Button } from "@/shared/ui/primitives/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/features/shared/AcademicDialog";
import { Input } from "@/shared/ui/primitives/input";
import { Textarea } from "@/shared/ui/primitives/textarea";
import { toast } from "@/shared/ui/primitives/toast";

export function ExtendTimeDialog({
  attemptId,
  studentName,
  iconOnly = false,
}: {
  attemptId: string;
  studentName: string;
  iconOnly?: boolean;
}) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [minutes, setMinutes] = useState("10");
  const [reason, setReason] = useState("");
  const state = useQuery({
    queryKey: ["attempt-time-extension", attemptId],
    queryFn: () => getAttemptTimeExtension(attemptId),
    enabled: open,
  });
  const amount = Number(minutes);
  const canAddTime = Boolean(state.data?.canExtend && state.data.maxAdditionalMinutes >= 1);
  const validAmount =
    canAddTime &&
    Number.isInteger(amount) &&
    amount >= 1 &&
    amount <= (state.data?.maxAdditionalMinutes ?? 0);
  const extend = useMutation({
    mutationFn: async () => {
      const latest = await getAttemptTimeExtension(attemptId);
      client.setQueryData(["attempt-time-extension", attemptId], latest);
      if (!latest.canExtend || amount > latest.maxAdditionalMinutes) throw new Error("The time allowance has changed. Review the updated limit and try again.");
      return extendAttemptTime(attemptId, latest.revision, {
        operationId: crypto.randomUUID(),
        additionalMinutes: amount,
        reason: reason.trim(),
      });
    },
    onSuccess: async () => {
      toast({
        title: "Extra time added",
        description: `${studentName} received ${amount} additional minutes.`,
      });
      setOpen(false);
      setReason("");
      await Promise.all([
        client.invalidateQueries({
          queryKey: ["attempt-time-extension", attemptId],
        }),
        client.invalidateQueries({ queryKey: ["examiner", "monitoring"] }),
      ]);
    },
    onError: async (error) => {
      toast({
        title: "Extra time could not be added",
        description: /ATTEMPT_CHANGED|ETag/i.test(describeError(error)) ? "The student's attempt changed. The latest time allowance has been reloaded. Check it and try again." : error instanceof Error && !error.message.startsWith("api:") ? error.message : describeError(error),
        variant: "error",
      });
      await state.refetch();
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Tooltip.Provider delayDuration={150}>
        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <Button size={iconOnly ? "icon" : "sm"} variant="outline" aria-label="Add time" onClick={() => setOpen(true)}>
              <Clock3 aria-hidden className="size-3.5" />{iconOnly ? null : "Add time"}
            </Button>
          </Tooltip.Trigger>
          {iconOnly ? <Tooltip.Portal><Tooltip.Content side="top" sideOffset={6} className="z-50 max-w-64 rounded-md bg-foreground px-3 py-2 text-sm text-background shadow-md">Add extra exam time for {studentName}.</Tooltip.Content></Tooltip.Portal> : null}
        </Tooltip.Root>
      </Tooltip.Provider>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add extra exam time</DialogTitle>
          <DialogDescription>
            Extend the active attempt for {studentName}. The new deadline applies immediately.
          </DialogDescription>
        </DialogHeader>
        {state.isPending ? (
          <p role="status" className="py-6">
            Loading the current time allowance…
          </p>
        ) : state.error || !state.data ? (
          <div role="alert" className="text-destructive">
            <p className="font-semibold">Time allowance is unavailable.</p>
            <p className="mt-1 text-sm">{describeError(state.error)}</p>
            <Button
              className="mt-4"
              variant="outline"
              onClick={() => state.refetch()}
            >
              Try again
            </Button>
          </div>
        ) : (
          <div className="space-y-5">
            <dl className="grid gap-3 rounded-xl bg-secondary p-4 sm:grid-cols-3">
              <div>
                <dt className="text-sm text-muted-foreground">Remaining</dt>
                <dd className="mt-1 font-bold tabular-nums">
                  {Math.max(0, Math.ceil(state.data.remainingSeconds / 60))} min
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Already added</dt>
                <dd className="mt-1 font-bold tabular-nums">
                  {state.data.extraTimeMinutes} min
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Can add up to</dt>
                <dd className="mt-1 font-bold tabular-nums">
                  {state.data.maxAdditionalMinutes} min
                </dd>
              </div>
            </dl>
            <div className="space-y-1 rounded-lg border border-border p-3 text-sm">
              <p>Current deadline: <strong>{new Date(state.data.deadlineAt).toLocaleString("en-GB", { hour12: false })}</strong></p>
              {validAmount ? <p>New deadline: <strong>{new Date(Date.parse(state.data.deadlineAt) + amount * 60_000).toLocaleString("en-GB", { hour12: false })}</strong></p> : null}
              <p className="text-muted-foreground">Shift ends: {new Date(state.data.shiftEndsAt).toLocaleString("en-GB", { hour12: false })}</p>
              {validAmount && Date.parse(state.data.deadlineAt) + amount * 60_000 > Date.parse(state.data.shiftEndsAt) ? <p role="status" className="font-medium text-warning-foreground">The new deadline is after the scheduled shift end. Approval depends on the server's time-extension policy.</p> : null}
            </div>
            {!canAddTime ? (
              <p className="rounded-xl bg-warning p-4 font-semibold text-warning-foreground">
                This attempt cannot receive more time in its current state.
              </p>
            ) : null}
            <label
              htmlFor={`extra-minutes-${attemptId}`}
              className="block space-y-2 font-semibold"
            >
              Additional minutes
              <Input
                id={`extra-minutes-${attemptId}`}
                aria-label="Additional minutes"
                type="number"
                min={1}
                max={state.data.maxAdditionalMinutes}
                step={1}
                disabled={!canAddTime || extend.isPending}
                value={canAddTime ? minutes : ""}
                onChange={(event) => setMinutes(event.target.value)}
              />
              {canAddTime && !validAmount ? (
                <span className="block text-sm text-destructive">
                  Enter a whole number from 1 to{" "}
                  {state.data.maxAdditionalMinutes}.
                </span>
              ) : null}
            </label>
            <label
              htmlFor={`extra-reason-${attemptId}`}
              className="block space-y-2 font-semibold"
            >
              Reason
              <Textarea
                id={`extra-reason-${attemptId}`}
                aria-label="Reason"
                disabled={!canAddTime || extend.isPending}
                value={reason}
                maxLength={4000}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Record why this candidate receives extra time"
              />
            </label>
          </div>
        )}
        <DialogFooter showCloseButton>
          <Button
            disabled={
              !canAddTime ||
              state.isFetching || Boolean(state.error) ||
              !validAmount ||
              !reason.trim() ||
              extend.isPending
            }
            onClick={() => extend.mutate()}
          >
            {extend.isPending
              ? "Adding time…"
              : !canAddTime ? "Extra time unavailable" : validAmount ? `Add ${amount} minutes` : "Add extra time"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
