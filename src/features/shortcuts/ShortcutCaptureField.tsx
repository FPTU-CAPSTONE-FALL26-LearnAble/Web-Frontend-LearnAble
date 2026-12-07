import { useId, type KeyboardEvent } from "react";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
import { vi } from "@/shared/strings/vi";
import { comboFromEvent, type ShortcutRules } from "./shortcutKeys";

/**
 * Records a combination from a real key press, in the spelling the backend
 * catalog uses. Tab and Shift+Tab are never captured, so keyboard and
 * screen-reader users can always leave the field; Escape is left to any
 * surrounding dialog. Backspace or Delete on its own clears it.
 */
export function ShortcutCaptureField({
  label,
  value,
  onChange,
  error,
  preview,
  rules,
}: {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  error: string | null;
  /** What saving the recorded combination will do, once it is valid. */
  preview: string | null;
  rules: ShortcutRules;
}) {
  const id = useId();
  const t = vi.shortcuts;
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const plain = !event.ctrlKey && !event.altKey && !event.metaKey;
    if (event.key === "Tab" && plain) return;
    if (event.key === "Escape") return;
    event.preventDefault();
    if (plain && !event.shiftKey && (event.key === "Backspace" || event.key === "Delete")) {
      onChange(null);
      return;
    }
    const combo = comboFromEvent(event.nativeEvent, rules);
    if (combo) onChange(combo);
  };
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        readOnly
        value={value ?? ""}
        placeholder={t.fieldPlaceholder}
        onKeyDown={onKeyDown}
        aria-invalid={!!error}
        aria-describedby={`${id}-help${error ? ` ${id}-error` : ""}`}
      />
      <p id={`${id}-help`} className="text-sm text-muted-foreground">
        {t.fieldHelp}
      </p>
      <p role="status" className="min-h-6 text-sm font-bold">
        {!error && preview ? preview : ""}
      </p>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
