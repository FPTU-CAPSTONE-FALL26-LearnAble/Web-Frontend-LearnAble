import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import { Input } from "@/shared/ui/primitives/input";
import { foldText } from "@/lib/foldText";

type Subject = { subjectId: string; subjectCode: string; subjectNameEn?: string | null };
const label = (subject: Subject) => subject.subjectId === "all" ? "All subjects" : `${subject.subjectCode}${subject.subjectNameEn ? ` · ${subject.subjectNameEn}` : ""}`;
export function SubjectSearchSelect({ subjects, value, onChange, disabled }: { subjects: Subject[]; value: string; onChange: (id: string) => void; disabled?: boolean }) {
 const [open, setOpen] = useState(false);
 const [search, setSearch] = useState("");
 const wrapper = useRef<HTMLDivElement>(null);
 const trigger = useRef<HTMLButtonElement>(null);
 const input = useRef<HTMLInputElement>(null);
 const options = useRef<Array<HTMLButtonElement | null>>([]);
 const id = useId();
 const shown = subjects.filter(subject => foldText(label(subject)).includes(foldText(search.trim())));
 const selected = subjects.find(subject => subject.subjectId === value);
 useEffect(() => {
  if (!open) return;
  input.current?.focus();
  const outside = (event: PointerEvent) => { if (!wrapper.current?.contains(event.target as Node)) setOpen(false); };
  const escape = (event: globalThis.KeyboardEvent) => { if (event.key === "Escape" && wrapper.current?.contains(document.activeElement)) { event.preventDefault(); setOpen(false); trigger.current?.focus(); } };
  document.addEventListener("pointerdown", outside);
  document.addEventListener("keydown", escape);
  return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
 }, [open]);
 const move = (event: KeyboardEvent, index: number) => {
  if (event.key === "Enter" && index < 0) {
   event.preventDefault();
   if (shown[0]) { onChange(shown[0].subjectId); setOpen(false); trigger.current?.focus(); }
   return;
  }
  let next: number | undefined;
  if (event.key === "ArrowDown") next = (index + 1) % shown.length;
  if (event.key === "ArrowUp") next = (index - 1 + shown.length) % shown.length;
  if (event.key === "Home" && index >= 0) next = 0;
  if (event.key === "End" && index >= 0) next = shown.length - 1;
  if (next !== undefined && shown.length) { event.preventDefault(); options.current[next]?.focus(); }
 };
 return <div ref={wrapper} className="relative min-w-0" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false); }}>
  <button ref={trigger} type="button" role="combobox" aria-label="Subject" aria-expanded={open} aria-controls={id} aria-haspopup="listbox" disabled={disabled} onClick={() => { setSearch(""); setOpen(!open); }} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-md border border-input bg-background px-3 py-2 text-left text-sm font-normal focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"><span>{selected ? label(selected) : "Select subject"}</span><ChevronsUpDown aria-hidden className="size-4 shrink-0 text-muted-foreground" /></button>
  {open ? <div className="absolute inset-x-0 top-full z-50 mt-2 rounded-lg border border-border bg-popover p-2 text-popover-foreground shadow-lg">
   <label htmlFor={`${id}-search`} className="mb-2 grid gap-2 text-sm font-semibold">Search subjects<div className="flex items-center gap-2"><Search aria-hidden className="size-4 shrink-0" /><Input id={`${id}-search`} ref={input} aria-label="Search subjects by code or name" placeholder="Search subjects by code or name" value={search} onChange={event => setSearch(event.target.value)} onKeyDown={event => move(event, -1)} /></div></label>
   <ul id={id} role="listbox" aria-label="Subjects" className="max-h-64 overflow-y-auto">{shown.map((subject,index) => <li key={subject.subjectId} role="presentation"><button ref={node => { options.current[index] = node; }} type="button" role="option" aria-selected={value === subject.subjectId} onKeyDown={event => move(event,index)} onClick={() => { onChange(subject.subjectId); setOpen(false); trigger.current?.focus(); }} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-accent focus:bg-accent focus:outline-none"><span>{label(subject)}</span>{value === subject.subjectId ? <Check aria-hidden className="size-4 shrink-0" /> : null}</button></li>)}</ul>
   {!shown.length ? <p role="status" className="p-3 text-sm text-muted-foreground">No matching subjects.</p> : null}
  </div> : null}
 </div>;
}
