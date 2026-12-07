import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Info } from "lucide-react";
import {
  createShortcut,
  deleteShortcut,
  getShortcuts,
  getShortcutCatalog,
  updateShortcut,
  type Shortcut,
  type ShortcutAction,
  type ShortcutCatalog,
} from "@/api/shortcuts";
import { describeError } from "@/app/providers";
import { KeyCombo } from "@/features/shortcuts/KeyCombo";
import { ShortcutCaptureField } from "@/features/shortcuts/ShortcutCaptureField";
import { normalizeCombo, sameCombo, validateCombo } from "@/features/shortcuts/shortcutKeys";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { vi } from "@/shared/strings/vi";
import { Button } from "@/shared/ui/primitives/button";
import { Checkbox } from "@/shared/ui/primitives/checkbox";
import { Label } from "@/shared/ui/primitives/label";
import { toast } from "@/shared/ui/primitives/toast";

const QUERY_KEY = ["my-shortcuts"];

function ShortcutRow({
  action,
  shortcut,
  catalog,
  taken,
}: {
  action: ShortcutAction;
  shortcut?: Shortcut;
  catalog: ShortcutCatalog;
  /** Every other action's combination, mapped to that action's name. */
  taken: Map<string, string>;
}) {
  const t = vi.shortcuts;
  const queryClient = useQueryClient();
  const [combo, setCombo] = useState<string | null>(shortcut?.keyCombination || null);
  const [isEnabled, setIsEnabled] = useState(shortcut?.isEnabled ?? true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setCombo(shortcut?.keyCombination || null);
    setIsEnabled(shortcut?.isEnabled ?? true);
    setError(null);
  }, [shortcut]);

  const keysChanged = combo !== null && !(shortcut?.keyCombination && sameCombo(shortcut.keyCombination, combo));
  const changed = shortcut ? keysChanged || isEnabled !== shortcut.isEnabled : combo !== null;

  const refresh = () => queryClient.invalidateQueries({ queryKey: QUERY_KEY });
  const save = useMutation({
    mutationFn: (keyCombination: string) => {
      const body = { actionCode: action.code, keyCombination, isEnabled };
      return shortcut ? updateShortcut(shortcut.shortcutId, body, shortcut.eTag) : createShortcut(body);
    },
    onSuccess: async (saved) => {
      toast({ title: t.savedTitle, description: t.saved(action.name, saved.keyCombination) });
      await refresh();
    },
    // A refused save is usually a stale ETag or a running exam: reload the list
    // and say why next to the field the student is working in.
    onError: (failure) => {
      setError(`${t.saveFailed}. ${describeError(failure)}`);
      void refresh();
    },
  });
  const remove = useMutation({
    mutationFn: () => deleteShortcut(shortcut!.shortcutId, shortcut!.eTag),
    onSuccess: async () => {
      toast({ title: t.removedTitle, description: t.removed(action.name) });
      await refresh();
    },
    onError: (failure) => {
      setError(`${t.removeFailed}. ${describeError(failure)}`);
      void refresh();
    },
  });

  const submit = () => {
    const keys = keysChanged ? combo : shortcut?.keyCombination || combo;
    const problem = keysChanged ? validateCombo(keys, taken, catalog) : keys ? null : t.errors.record;
    setError(problem);
    if (problem || !keys) return;
    // Also respells a combination saved before key capture (Ctrl+Alt+N → Ctrl+Alt+KeyN).
    save.mutate(normalizeCombo(keys, catalog) ?? keys);
  };

  const enabledId = `shortcut-enabled-${action.code}`;
  const busy = save.isPending || remove.isPending;
  return (
    <li className="grid gap-4 rounded-xl border border-border p-4 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,26rem)]">
      <div className="space-y-2">
        <h2 className="text-lg font-bold">{action.name}</h2>
        {action.description ? <p className="text-sm text-muted-foreground">{action.description}</p> : null}
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium">{t.current}:</span>
          {shortcut?.keyCombination ? <KeyCombo combo={shortcut.keyCombination} /> : <span className="text-muted-foreground">{t.notSet}</span>}
        </p>
      </div>
      <div className="space-y-3">
        <ShortcutCaptureField
          label={t.fieldLabel(action.name)}
          value={combo}
          onChange={(value) => {
            setCombo(value);
            // Checked on every key press, so a clash shows up before saving.
            setError(value && !(shortcut?.keyCombination && sameCombo(shortcut.keyCombination, value)) ? validateCombo(value, taken, catalog) : null);
          }}
          error={error}
          preview={
            combo
              ? shortcut?.keyCombination && sameCombo(shortcut.keyCombination, combo)
                ? t.previewCurrent(combo, action.name)
                : t.previewFree(combo, action.name)
              : null
          }
          rules={catalog}
        />
        <div className="flex min-h-11 items-center gap-3 text-sm font-medium">
          <Checkbox id={enabledId} checked={isEnabled} onCheckedChange={(checked) => setIsEnabled(checked === true)} />
          <Label className="cursor-pointer" htmlFor={enabledId}>{t.enabled}</Label>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button disabled={!changed || busy} onClick={submit}>
            {save.isPending ? t.saving : t.save}
          </Button>
          {shortcut ? (
            <Button variant="outline" disabled={busy} onClick={() => remove.mutate()}>
              {remove.isPending ? t.resetting : t.reset}
            </Button>
          ) : null}
        </div>
      </div>
    </li>
  );
}

/** Personal exam shortcuts (FR-52) for students and lecturers, backed by /me/shortcuts. */
export function PersonalShortcutsRoute() {
  const t = vi.shortcuts;
  useRouteAnnouncer(t.pageTitle, t.title);
  const catalog = useQuery({ queryKey: [...QUERY_KEY, "catalog"], queryFn: getShortcutCatalog });
  const shortcuts = useQuery({ queryKey: QUERY_KEY, queryFn: getShortcuts });
  const byAction = useMemo(
    () => new Map((shortcuts.data ?? []).map((shortcut) => [shortcut.actionCode, shortcut])),
    [shortcuts.data],
  );
  const names = useMemo(
    () => new Map((catalog.data?.actions ?? []).map((action) => [action.code, action.name])),
    [catalog.data],
  );
  const takenBy = (code: string) =>
    new Map(
      (shortcuts.data ?? [])
        .filter((shortcut) => shortcut.actionCode !== code && shortcut.keyCombination)
        .map((shortcut) => [shortcut.keyCombination, names.get(shortcut.actionCode) ?? shortcut.actionCode]),
    );
  const pending = catalog.isPending || shortcuts.isPending;
  const failure = catalog.error ?? shortcuts.error;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3 border-b-4 border-foreground pb-6">
        <h1 tabIndex={-1} className="text-4xl font-extrabold tracking-tight">{t.title}</h1>
        <p className="text-lg">{t.intro}</p>
      </header>
      <div className="flex items-start gap-3 rounded-xl border border-border p-4">
        <Info aria-hidden className="mt-0.5 size-5 shrink-0" />
        <div className="text-sm">
          <p className="font-bold">{t.rulesTitle}</p>
          <ul className="mt-1 list-inside list-disc">
            <li>{t.ruleCtrl}</li>
            <li>{t.ruleUnique}</li>
            <li>{t.ruleDuringExam}</li>
          </ul>
        </div>
      </div>
      {pending ? <div role="status" aria-label={t.loading} className="h-40 animate-pulse rounded-xl bg-muted" /> : null}
      {failure ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-destructive p-5 text-destructive">
          <span>{t.loadFailed} {describeError(failure)}</span>
          <Button
            variant="outline"
            onClick={() => {
              void catalog.refetch();
              void shortcuts.refetch();
            }}
          >
            {t.retry}
          </Button>
        </div>
      ) : null}
      {catalog.data && shortcuts.data ? (
        catalog.data.actions.length ? (
          <ul className="space-y-3">
            {catalog.data.actions.map((action) => (
              <ShortcutRow
                key={action.code}
                action={action}
                shortcut={byAction.get(action.code)}
                catalog={catalog.data}
                taken={takenBy(action.code)}
              />
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-border p-8 text-center text-muted-foreground">{t.empty}</p>
        )
      ) : null}
    </div>
  );
}
