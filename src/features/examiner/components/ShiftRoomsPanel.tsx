import { useId, useState } from "react";
import { Check, ChevronDown, ChevronLeft, ChevronRight, DoorOpen } from "lucide-react";
import { PersonAvatar } from "@/components/workbench/PersonAvatar";
import { ExamStatusLabel } from "./ExamStatusLabel";
import { clock } from "./ScheduleTimeline";
import { Button } from "@/shared/ui/primitives/button";
import { Input } from "@/shared/ui/primitives/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/features/shared/AcademicDialog";

export type ShiftRoomSummary = {
  scheduleId: string; name: string; status?: string; students: number | null;
  entryOpensAt?: string; entryClosesAt?: string;
  invigilators: number | null; chief?: string | null; loading: boolean; failed: boolean;
};
const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().trim();

export function ShiftRoomsPanel({ rooms, selectedId, onSelect, onRetry, canAdd, onAdd, isDraft, embedded = false }: {
  rooms: ShiftRoomSummary[]; selectedId: string | null; onSelect: (id: string) => void;
  onRetry: (id: string) => void; canAdd: boolean; onAdd: () => void; isDraft: boolean; embedded?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const fieldId = useId();
  const index = rooms.findIndex((room) => room.scheduleId === selectedId);
  const current = rooms[index];
  const failures = rooms.filter((room) => room.failed).length;
  const matching = rooms.filter((room) => normalize(`${room.name} ${room.chief ?? ""}`).includes(normalize(search)) && (!status || (status === "retry" ? room.failed : room.status === status)));
  function changeOpen(next: boolean) {
    if (next) { setSearch(""); setStatus(""); }
    setOpen(next);
  }
  function choose(id: string) { if (id !== selectedId) onSelect(id); setOpen(false); }
  const count = (value: number | null, room: ShiftRoomSummary) => value ?? (room.loading ? "Loading…" : "Not available");

  return <section aria-label="Rooms and people" className={embedded ? "min-w-0 p-5 sm:p-6" : "rounded-xl border border-border bg-card p-5 sm:p-6"}>
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
      <div className="flex items-center gap-3"><DoorOpen className="size-5 shrink-0 text-primary" aria-hidden /><h2 className="text-lg font-bold text-primary">Rooms and people</h2><span className="rounded-md bg-secondary px-2 py-1 text-xs font-semibold text-muted-foreground">{rooms.length} room{rooms.length === 1 ? "" : "s"}</span></div>
      {isDraft ? <Button size="exam-compact" disabled={!canAdd} onClick={onAdd}>Add students and invigilators</Button> : null}
    </header>
    {!rooms.length ? <p className="mt-3 text-sm text-muted-foreground">No rooms assigned to this shift.</p> : <>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-3"><h3 aria-live="polite" className="text-2xl font-bold tracking-tight text-foreground">{current?.name ?? "Choose a room"}</h3>{current ? <ExamStatusLabel status={current.status ?? (current.loading ? "Loading…" : "Not available")} /> : null}</div>
        <div className="flex flex-wrap items-center gap-2">
          {rooms.length > 1 ? <><Button size="icon-exam" variant="outline" aria-label="Previous room" disabled={index <= 0} onClick={() => choose(rooms[index - 1].scheduleId)}><ChevronLeft aria-hidden /></Button><span className="min-w-12 text-center text-sm tabular-nums">{index < 0 ? "–" : index + 1} / {rooms.length}</span><Button size="icon-exam" variant="outline" aria-label="Next room" disabled={index < 0 || index >= rooms.length - 1} onClick={() => choose(rooms[index + 1].scheduleId)}><ChevronRight aria-hidden /></Button></> : null}
          {rooms.length > 1 || !current ? <Dialog open={open} onOpenChange={changeOpen}>
            <DialogTrigger asChild><Button size="exam-compact" variant="outline">Change room<ChevronDown aria-hidden /></Button></DialogTrigger>
            <DialogContent initialFocus="control" closeButtonSize="icon-exam" className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
              <DialogHeader><DialogTitle variant="accent">Choose an exam room</DialogTitle><DialogDescription>Search by room name or chief invigilator, then select a room.</DialogDescription></DialogHeader>
              <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
                <label htmlFor={`${fieldId}-search`} className="space-y-2 text-xs font-bold">Search rooms<Input id={`${fieldId}-search`} size="exam" value={search} maxLength={200} onChange={(event) => setSearch(event.target.value)} placeholder="Room or chief name" /></label>
                <label htmlFor={`${fieldId}-status`} className="space-y-2 text-xs font-bold">Room status<select id={`${fieldId}-status`} className="block min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm font-normal focus-visible:outline-2 focus-visible:outline-ring" value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option>{["Draft", "Published", "Open", "Closed", "Cancelled"].map((value) => <option key={value} value={value}>{value}</option>)}<option value="retry">Needs retry</option></select></label>
              </div>
              <div className="space-y-2"><p role="status" className="text-xs text-muted-foreground">{matching.length} of {rooms.length} rooms</p>
                <ul aria-label="Matching exam rooms" className="max-h-80 divide-y divide-border overflow-y-auto rounded-lg border border-border">
                  {matching.map((room) => <li key={room.scheduleId} className={room.scheduleId === selectedId ? "bg-accent" : ""}>
                    <button type="button" aria-label={`View room ${room.name}`} aria-pressed={room.scheduleId === selectedId} className="flex min-h-11 w-full items-start justify-between gap-3 p-3 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring" onClick={() => choose(room.scheduleId)}>
                      <span className="min-w-0 space-y-1"><span className="flex items-center gap-2 font-bold">{room.name}{room.scheduleId === selectedId ? <Check className="size-4 text-primary" aria-hidden /> : null}</span><span className="block text-xs text-muted-foreground">{count(room.students, room)} students · {count(room.invigilators, room)} invigilators</span>{room.chief ? <span className="flex items-center gap-2 text-xs"><PersonAvatar name={room.chief} />{room.chief}</span> : null}{room.failed ? <span className="block text-xs text-destructive">Some details unavailable</span> : null}</span>
                      <ExamStatusLabel status={room.status ?? (room.loading ? "Loading…" : "Not available")} />
                    </button>
                    {room.failed ? <div className="px-3 pb-3"><Button size="exam-compact" variant="outline" aria-label={`Retry room ${room.name}`} onClick={() => onRetry(room.scheduleId)}>Retry room details</Button></div> : null}
                  </li>)}
                  {!matching.length ? <li className="space-y-3 p-4 text-sm text-muted-foreground"><p>No rooms match your search.</p><Button size="exam-compact" variant="outline" onClick={() => { setSearch(""); setStatus(""); }}>Clear filters</Button></li> : null}
                </ul>
              </div>
            </DialogContent>
          </Dialog> : null}
        </div>
      </div>
      {current ? <>
        <dl className="mt-5 grid grid-cols-2 gap-y-4 rounded-lg bg-secondary/60 p-4 sm:grid-cols-3">
          <div className="col-span-2 min-w-0 sm:col-span-1 sm:border-r sm:border-border sm:pr-4"><dt className="text-xs font-medium text-muted-foreground">Entry window</dt><dd className="mt-2 text-base font-bold tabular-nums">{current.entryOpensAt && current.entryClosesAt ? `${clock(current.entryOpensAt)}–${clock(current.entryClosesAt)}` : current.loading ? "Loading…" : "Not available"}</dd></div>
          <div className="min-w-0 border-r border-border pr-4 sm:px-4"><dt className="text-xs font-medium text-muted-foreground">Students</dt><dd className="mt-2 text-2xl font-bold tabular-nums">{count(current.students, current)}</dd></div>
          <div className="min-w-0 pl-4"><dt className="text-xs font-medium text-muted-foreground">Invigilators</dt><dd className="mt-2 text-2xl font-bold tabular-nums">{count(current.invigilators, current)}</dd></div>
        </dl>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <div className="flex min-w-0 items-center gap-3">{current.chief ? <PersonAvatar name={current.chief} /> : null}<div className="min-w-0"><p className="text-xs font-medium text-muted-foreground">Chief invigilator</p><p className="mt-1 break-words text-sm font-semibold">{current.chief ?? (current.loading ? "Loading…" : current.failed ? "Not available" : "Not assigned")}</p></div></div>
          {current.failed ? <Button size="exam-compact" variant="outline" aria-label={`Retry room ${current.name}`} onClick={() => onRetry(current.scheduleId)}>Retry room details</Button> : null}
        </div>
      </> : null}
      {failures ? <p role="status" className="mt-2 text-xs text-destructive">{failures} room{failures === 1 ? " needs" : "s need"} a retry. Review unavailable details using Retry room details or Change room.</p> : null}
    </>}
  </section>;
}
