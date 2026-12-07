import { useId, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { foldText } from "@/lib/foldText";
import type { ReportableShift } from "./reportableShifts";
const label = (shift: ReportableShift) =>
  `${shift.examName} · ${new Date(shift.startsAt).toLocaleString("en-GB", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "medium", timeStyle: "short" })}`;
export function ReportShiftPicker({
  shifts,
  value,
  onChange,
}: {
  shifts: ReportableShift[];
  value: string;
  onChange: (id: string) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [active, setActive] = useState(0);
  const selected = shifts.find((shift) => shift.id === value);
  const matches = shifts.filter((shift) =>
    foldText(label(shift)).includes(foldText(search)),
  );
  const choose = (shift: ReportableShift) => {
    onChange(shift.id);
    setOpen(false);
    setSearch("");
  };
  return (
    <div
      className="relative min-w-0"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
          setSearch("");
        }
      }}
    >
      <input
        role="combobox"
        aria-label="Graded shift"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={
          open && matches[active] ? `${id}-${active}` : undefined
        }
        disabled={!shifts.length}
        value={open ? search : selected ? label(selected) : ""}
        placeholder={
          open ? "Search shift name or date…" : "Select a graded shift"
        }
        className="min-h-11 w-full rounded-md border border-input bg-background py-2 pl-3 pr-10 text-sm focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
        onFocus={() => {
          setOpen(true);
          setSearch("");
          setActive(0);
        }}
        onClick={() => setOpen(true)}
        onChange={(event) => {
          setSearch(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setOpen(false);
            setSearch("");
          }
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
            const next = Math.max(
              0,
              Math.min(
                matches.length - 1,
                active + (event.key === "ArrowDown" ? 1 : -1),
              ),
            );
            setActive(next);
            document
              .getElementById(`${id}-${next}`)
              ?.scrollIntoView({ block: "nearest" });
          }
          if (event.key === "Enter" && open) {
            event.preventDefault();
            if (matches[active]) choose(matches[active]);
          }
        }}
      />
      <ChevronDown
        className="pointer-events-none absolute right-3 top-3 size-5 text-muted-foreground"
        aria-hidden
      />
      {open ? (
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label="Graded shifts"
          className="absolute z-50 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-border bg-popover p-1 shadow-md"
        >
          {matches.map((shift, i) => (
            <li
              id={`${id}-${i}`}
              key={shift.id}
              role="option"
              aria-selected={value === shift.id}
              className={`flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-md px-3 py-2 text-sm ${active === i ? "bg-accent" : "hover:bg-accent"}`}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  choose(shift);
                }
              }}
              onClick={() => choose(shift)}
            >
              <span>{label(shift)}</span>
              {value === shift.id ? (
                <Check className="size-4 shrink-0" aria-hidden />
              ) : null}
            </li>
          ))}
          {!matches.length ? (
            <li
              role="presentation"
              className="p-3 text-sm text-muted-foreground"
            >
              No matching shifts
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}
