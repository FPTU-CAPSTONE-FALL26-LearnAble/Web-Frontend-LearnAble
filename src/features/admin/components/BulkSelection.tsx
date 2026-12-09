import { useState, type ReactNode } from "react";
import { Button } from "@/shared/ui/primitives/button";
import { Checkbox } from "@/shared/ui/primitives/checkbox";
import { describeError } from "@/app/providers";

/**
 * Picks rows of a table page. Only rows on screen count, so a bulk action never
 * reaches a record that is out of sight.
 */
export function useRowSelection<T>(rows: readonly T[], idOf: (row: T) => string) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const chosen = rows.filter((row) => picked.has(idOf(row)));
  const pick = (ids: readonly string[], on: boolean) =>
    setPicked((old) => {
      const next = new Set(old);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  return {
    chosen,
    isPicked: (row: T) => picked.has(idOf(row)),
    pick,
    clear: () => setPicked(new Set()),
    pickAll: (on: boolean) => pick(rows.map(idOf), on),
    allState: (chosen.length === 0 ? false : chosen.length === rows.length ? true : "indeterminate") as
      | boolean
      | "indeterminate",
    empty: rows.length === 0,
  };
}

export type RowSelection<T> = ReturnType<typeof useRowSelection<T>>;

/** The header checkbox: selects every row on this page. */
export function SelectAllBox<T>({ label, selection }: { label: string; selection: RowSelection<T> }) {
  return (
    <span className="flex size-11 items-center justify-center">
      <Checkbox
        aria-label={label}
        disabled={selection.empty}
        checked={selection.allState}
        onCheckedChange={(value) => selection.pickAll(value === true)}
      />
    </span>
  );
}

export function SelectRowBox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <span className="flex size-11 items-center justify-center">
      <Checkbox aria-label={label} checked={checked} onCheckedChange={(value) => onChange(value === true)} />
    </span>
  );
}

/** Shown while rows are selected: how many, the bulk actions, and a way to clear. */
export function SelectionBar({
  count,
  noun,
  label,
  onClear,
  children,
}: {
  count: number;
  noun: string;
  label: string;
  onClear: () => void;
  children: ReactNode;
}) {
  if (!count) return null;
  return (
    <section aria-label={label} className="flex flex-wrap items-center gap-3 rounded-2xl border border-border p-4">
      <p role="status" className="text-sm font-bold">
        {count} {noun}
        {count === 1 ? "" : "s"} selected
      </p>
      {children}
      <Button variant="ghost" onClick={onClear}>
        Clear selection
      </Button>
    </section>
  );
}

/**
 * Runs one request per record, one at a time: each may be refused on its own,
 * and the rest still go through.
 */
export async function runEach<T>(
  targets: readonly T[],
  run: (target: T) => Promise<unknown>,
  nameOf: (target: T) => string,
) {
  const done: T[] = [];
  const failed: string[] = [];
  for (const target of targets) {
    try {
      await run(target);
      done.push(target);
    } catch (error) {
      failed.push(`${nameOf(target)}: ${describeError(error)}`);
    }
  }
  return { done, failed };
}
