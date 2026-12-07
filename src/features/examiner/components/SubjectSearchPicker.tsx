import { useId, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { foldText } from "@/lib/foldText";

type Subject = { subjectId: string; subjectCode: string; subjectNameEn?: string | null };
export function SubjectSearchPicker({ subjects, value, disabled, onChange }: { subjects: Subject[]; value: string; disabled: boolean; onChange: (id: string) => void }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [active, setActive] = useState(0);
  const label = (subject: Subject) => `${subject.subjectCode}${subject.subjectNameEn ? ` · ${subject.subjectNameEn}` : ""}`;
  const selected = subjects.find((subject) => subject.subjectId === value);
  const matches = subjects.filter((subject) => foldText(label(subject)).includes(foldText(search)));
  const choose = (subject: Subject) => { onChange(subject.subjectId); setOpen(false); setSearch(""); };
  return <div className="relative min-w-0" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setSearch(""); } }}>
    <div className="relative">
      <input role="combobox" aria-label="Subject" aria-expanded={open} aria-controls={`${id}-options`} aria-autocomplete="list" aria-activedescendant={open && matches[active] ? `${id}-${active}` : undefined} disabled={disabled} value={open ? search : selected ? label(selected) : ""} placeholder={open ? "Search by subject code or name…" : "Select a subject"} className="min-h-11 w-full rounded-lg border border-input bg-background py-2 pl-3 pr-11 text-sm focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50" onFocus={() => { setOpen(true); setSearch(""); setActive(0); }} onClick={() => setOpen(true)} onChange={(event) => { setSearch(event.target.value); setActive(0); setOpen(true); }} onKeyDown={(event) => {
        if (event.key === "Escape") { setOpen(false); setSearch(""); }
        if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); setOpen(true); setActive((index) => Math.max(0, Math.min(matches.length - 1, index + (event.key === "ArrowDown" ? 1 : -1)))); }
        if (event.key === "Enter" && open) { event.preventDefault(); if (matches[active]) choose(matches[active]); }
      }} />
      <ChevronDown aria-hidden className="pointer-events-none absolute right-3 top-3 size-5 text-muted-foreground" />
    </div>
    {open ? <ul id={`${id}-options`} role="listbox" aria-label="Subjects" className="absolute z-50 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-border bg-popover p-1 shadow-md">{matches.map((subject, index) => <li key={subject.subjectId} id={`${id}-${index}`} role="option" aria-selected={subject.subjectId === value} className={`flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-md px-3 py-2 text-sm ${active === index ? "bg-accent text-accent-foreground" : "text-popover-foreground"}`} onMouseEnter={() => setActive(index)} onMouseDown={(event) => event.preventDefault()} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); choose(subject); } }} onClick={(event) => { event.preventDefault(); choose(subject); }}>{label(subject)}{subject.subjectId === value ? <Check aria-hidden className="size-4 shrink-0" /> : null}</li>)}{!matches.length ? <li role="presentation" className="p-3 text-sm text-muted-foreground">No matching subjects</li> : null}</ul> : null}
  </div>;
}
