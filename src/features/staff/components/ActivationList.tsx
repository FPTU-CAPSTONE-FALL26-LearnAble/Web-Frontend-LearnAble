import { useState, type ReactNode } from "react";
import { Button } from "@/shared/ui/primitives/button";
import { toast } from "@/shared/ui/primitives/toast";
import { SelectAllBox, SelectRowBox, runEach, useRowSelection } from "@/features/admin/components/BulkSelection";

export type ActivationItem = { id: string; code: string; name: string };

/**
 * Imported records that must be switched on before use (draft curriculums,
 * planned semesters). Each can be switched on alone, or several at once:
 * tick them, or tick all, and use the bulk button. Records are sent one at a
 * time, so a refused one does not stop the rest.
 */
export function ActivationList({
  label,
  items,
  verb,
  doneVerb,
  run,
  onSettled,
  extra,
}: {
  /** Names the list, e.g. "Draft curriculums". */
  label: string;
  items: ActivationItem[];
  /** The button word, e.g. "Approve" or "Start". */
  verb: string;
  /** Past tense for the result, e.g. "approved" or "started". */
  doneVerb: string;
  run: (id: string) => Promise<unknown>;
  /** Refreshes the lists once a run ends. */
  onSettled: () => void;
  /** Other per-row actions, shown before the row's own button. */
  extra?: (item: ActivationItem) => ReactNode;
}) {
  const selection = useRowSelection(items, (item) => item.id);
  const [pending, setPending] = useState(false);

  const go = async (targets: ActivationItem[]) => {
    setPending(true);
    const { done, failed } = await runEach(targets, (item) => run(item.id), (item) => item.code);
    selection.pick(done.map((item) => item.id), false);
    setPending(false);
    onSettled();
    toast({
      title: failed.length
        ? `${done.length} of ${targets.length} ${doneVerb}`
        : `${done.map((item) => item.code).join(", ")} ${doneVerb}`,
      description: failed.length ? `Not changed: ${failed.join(" ")}` : undefined,
      variant: failed.length ? "error" : "success",
    });
  };

  if (!items.length) return null;
  const chosen = selection.chosen;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center text-sm font-semibold">
          <SelectAllBox label={`Select all ${label.toLowerCase()}`} selection={selection} />
          <span aria-hidden="true">Select all</span>
        </div>
        <Button onClick={() => void go(chosen)} disabled={!chosen.length || pending}>
          {pending ? `${verb.replace(/e$/, "")}ing…` : `${verb} selected (${chosen.length})`}
        </Button>
      </div>
      <ul aria-label={label} className="space-y-2">
        {items.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3">
            <SelectRowBox
              label={`Select ${item.code}`}
              checked={selection.isPicked(item)}
              onChange={(on) => selection.pick([item.id], on)}
            />
            <span className="min-w-0 flex-1">
              <span className="font-bold">{item.code}</span>{" "}
              <span className="text-sm text-muted-foreground">{item.name}</span>
            </span>
            {extra?.(item)}
            <Button variant="outline" onClick={() => void go([item])} disabled={pending}>
              {verb}
              <span className="sr-only"> {item.code}</span>
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
