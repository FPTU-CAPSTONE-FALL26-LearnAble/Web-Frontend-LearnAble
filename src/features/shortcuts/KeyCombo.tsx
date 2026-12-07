import { comboParts } from "./shortcutKeys";

/** A combination drawn as separate keys and read as one phrase ("Ctrl+N"). */
export function KeyCombo({ combo }: { combo: string }) {
  const parts = comboParts(combo);
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span className="sr-only">{combo}</span>
      {parts.map((part, index) => (
        <span key={`${part}-${index}`} className="inline-flex items-center gap-1" aria-hidden>
          <kbd className="rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-sm font-bold">
            {part}
          </kbd>
          {index < parts.length - 1 && <span className="text-muted-foreground">+</span>}
        </span>
      ))}
    </span>
  );
}
