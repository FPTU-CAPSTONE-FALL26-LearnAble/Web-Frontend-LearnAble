import { useId, useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarClock, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, MapPin, Search } from "lucide-react";
import { getExamSchedules, type ExamSchedule } from "@/api/exams";
import { getSemesters } from "@/api/catalog";
import { getExamGradebook, type ExamGradebook } from "@/api/grading";
import { fetchAllPages } from "@/api/pagination";
import { Button } from "@/shared/ui/primitives/button";
import { Input } from "@/shared/ui/primitives/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/features/shared/AcademicDialog";

const time = (value: string) => new Date(value).getTime();
const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().trim();
type Summary = Pick<ExamGradebook, "submitted" | "ungraded" | "needsManual" | "canRelease"> & { releasedAt?: string | null; partlyReleased?: boolean; publishedRooms: number; roomCount: number };
type RoomGradebook = { schedule: ExamSchedule; gradebook: ExamGradebook };
type ShiftGradebooks = { id: string; rooms: RoomGradebook[]; summary: Summary };
const stage = (gradebook: Summary) => gradebook.releasedAt ? "Published" : gradebook.partlyReleased ? "Partially published" : gradebook.needsManual > 0 || gradebook.ungraded > 0 ? "Needs grading" : gradebook.canRelease ? "Ready to release" : "Needs review";

function groupGradebooks(entries: RoomGradebook[]) {
  const groups = new Map<string, ShiftGradebooks>();
  for (const entry of entries) {
    const id = `${entry.schedule.examShiftId || entry.schedule.examScheduleId}:${entry.schedule.examSubjectId ?? ""}`;
    let group = groups.get(id);
    if (!group) {
      group = { id, rooms: [], summary: { submitted: 0, ungraded: 0, needsManual: 0, canRelease: true, publishedRooms: 0, roomCount: 0 } };
      groups.set(id, group);
    }
    group.rooms.push(entry);
    group.summary.submitted += entry.gradebook.submitted;
    group.summary.ungraded += entry.gradebook.ungraded;
    group.summary.needsManual += entry.gradebook.needsManual;
    group.summary.canRelease = group.summary.canRelease && (entry.gradebook.canApproveAndRelease ?? entry.gradebook.canRelease);
    group.summary.roomCount += 1;
    if (entry.gradebook.releasedAt) group.summary.publishedRooms += 1;
  }
  return [...groups.values()].map((group) => ({ ...group, summary: {
    ...group.summary,
    releasedAt: group.rooms.every((room) => room.gradebook.releasedAt) ? group.rooms[0].gradebook.releasedAt : null,
    partlyReleased: group.rooms.some((room) => room.gradebook.releasedAt) && group.rooms.some((room) => !room.gradebook.releasedAt),
  } }));
}

export function currentSemester<
  T extends { startDate: string; endDate: string; status: string },
>(semesters: T[], now: Date) {
  const instant = now.getTime();
  return (
    semesters.find((semester) =>
      /active|current|started/i.test(semester.status),
    ) ??
    semesters.find(
      (semester) =>
        time(semester.startDate) <= instant &&
        time(semester.endDate) >= instant,
    )
  );
}

export function hasGradingResults(data: ExamGradebook | undefined) {
  return Boolean(
    data &&
    (data.registered > 0 || data.submitted > 0 || data.releasedAt),
  );
}

export function isScheduleEligible(
  schedule: ExamSchedule,
  semester: { startDate: string; endDate: string } | undefined,
  now: Date,
) {
  return (
    (!semester || time(schedule.startsAt) >= time(semester.startDate) && time(schedule.startsAt) <= time(semester.endDate)) &&
    (time(schedule.endsAt) <= now.getTime() || schedule.status === "Closed") &&
    !["Draft", "Cancelled"].includes(schedule.status)
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(value));
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

export function GradingScheduleQueue({
  selectedId,
  onSelect,
}: {
  selectedId: string;
  onSelect: (scheduleId: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [semesterId, setSemesterId] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const fieldId = useId();
  const now = new Date();
  const semesters = useQuery({
    queryKey: ["catalog", "semesters", "grading-queue"],
    queryFn: () => getSemesters({ PageSize: 100, SortBy: "-startDate" }),
  });
  const semester = semesters.data?.items.find((item) => item.semesterId === semesterId);
  const schedules = useQuery({
    queryKey: ["examiner", "grading-schedules"],
    queryFn: () => fetchAllPages((Page, PageSize) => getExamSchedules({ Page, PageSize })),
  });
  const eligible = (schedules.data?.items ?? [])
    .filter(
      (schedule) => isScheduleEligible(schedule, semester, now),
    )
    .sort((a, b) => time(b.startsAt) - time(a.startsAt));
  const gradebooks = useQueries({
    queries: eligible.map((schedule) => ({
      queryKey: ["examiner", "gradebook-summary", schedule.examScheduleId],
      queryFn: () => getExamGradebook(schedule.examScheduleId, 1, 1),
      staleTime: 30_000,
    })),
  });
  const queue = eligible
    .map((schedule, index) => ({ schedule, result: gradebooks[index] }))
    .filter(({ result }) => hasGradingResults(result.data));
  const pending =
    semesters.isPending ||
    schedules.isPending ||
    gradebooks.some((result) => result.isPending);
  const error = schedules.error;
  const failedGradebooks = gradebooks.filter((result) => result.isError);
  const groups = groupGradebooks(queue.map(({ schedule, result }) => ({ schedule, gradebook: result.data! })));
  const filtered = groups.filter((group) =>
    group.rooms.some(({ schedule }) => normalize(`${schedule.examName ?? "Unnamed exam"} ${schedule.roomName ?? ""}`).includes(normalize(search))) &&
    (!status || stage(group.summary) === status),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pages);
  const shown = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const pageNumbers = [...new Set([1, ...Array.from({ length: 5 }, (_, index) => Math.max(1, Math.min(currentPage - 2, pages - 4)) + index).filter((number) => number <= pages), pages])].sort((a, b) => a - b);
  const retry = () => {
    if (semesters.isError) void semesters.refetch();
    void schedules.refetch();
    gradebooks.filter((result) => result.isError).forEach((result) => void result.refetch());
  };

  return (
    <section aria-labelledby="grading-queue-title" className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-4 sm:px-5">
        <div>
          <h2
            id="grading-queue-title"
            className="text-base font-bold text-primary"
          >
            Grading & published results
          </h2>
          {!pending && !error ? <p className="mt-1 text-xs text-muted-foreground">{groups.length} exam shift{groups.length === 1 ? "" : "s"} · {queue.length} room{queue.length === 1 ? "" : "s"} · Includes published results</p> : null}
        </div>
      </div>

      {pending ? (
        <div role="status" className="grid gap-4 p-6">
          <span className="mb-2 block text-sm font-semibold">Loading grading queue…</span>
          {[0, 1].map((item) => (
            <div
              key={item}
              aria-hidden
              className="h-20 animate-pulse rounded-lg bg-muted motion-reduce:animate-none"
            />
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive p-5 text-destructive"
        >
          <p>The grading queue could not be loaded.</p>
          <Button size="exam-compact" variant="outline" className="mt-3" onClick={retry}>Try again</Button>
        </div>
      ) : queue.length === 0 ? (
        <div className="flex items-start gap-3 rounded-xl border border-success-border bg-success p-5 text-success-foreground">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden />
          <div>
            <p className="font-bold">No completed exam results</p>
            <p className="mt-1 text-sm">
              No enrolled students or published results were found for the completed exam rooms.
            </p>
          </div>
        </div>
      ) : (
        <>
          {failedGradebooks.length > 0 ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border-b border-warning-border bg-warning px-4 py-3 text-sm text-warning-foreground sm:px-5"><p>{failedGradebooks.length} room gradebook{failedGradebooks.length === 1 ? "" : "s"} could not be loaded. Other results remain available.</p><Button size="exam-compact" variant="outline" onClick={retry}>Try again</Button></div> : null}
          <div className="flex flex-wrap items-end gap-3 px-4 py-3 sm:px-5">
            <div className="min-w-0 flex-1 basis-64"><label htmlFor={`${fieldId}-search`} className="mb-2 block text-sm font-semibold">Search exams</label><div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden /><Input id={`${fieldId}-search`} size="exam" className="pl-10" value={search} maxLength={200} placeholder="Search exam name or room…" onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></div></div>
            <div className="min-w-40 flex-1 sm:max-w-52"><label htmlFor={`${fieldId}-status`} className="mb-2 block text-sm font-semibold">Review status</label><select id={`${fieldId}-status`} className="min-h-11 w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="">All review statuses</option>{["Needs grading", "Needs review", "Ready to release", "Partially published", "Published"].map((value) => <option key={value} value={value}>{value}</option>)}</select></div>
            <div className="min-w-40 flex-1 sm:max-w-52"><label htmlFor={`${fieldId}-semester`} className="mb-2 block text-sm font-semibold">Semester</label><select id={`${fieldId}-semester`} className="min-h-11 w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring" value={semesterId} onChange={(event) => { setSemesterId(event.target.value); setPage(1); }}><option value="">All semesters</option>{(semesters.data?.items ?? []).map((item) => <option key={item.semesterId} value={item.semesterId}>{item.semesterName} · {item.academicYear}</option>)}</select></div>
            {search || status || semesterId ? <Button size="exam-compact" variant="ghost" onClick={() => { setSearch(""); setStatus(""); setSemesterId(""); setPage(1); }}>Clear filters</Button> : null}
          </div>
          <div aria-hidden className="hidden grid-cols-[minmax(0,1fr)_8.5rem_repeat(3,4rem)_8.5rem_10rem] items-center gap-3 border-y border-border bg-muted/30 px-5 py-3 text-xs font-bold text-foreground xl:grid"><span>Exam & room</span><span>Exam date</span><span className="text-center">Submitted</span><span className="text-center">Ungraded</span><span className="text-center">Manual</span><span>Review status</span><span className="text-right">Action</span></div>
          <div aria-label="Exam results" className="divide-y divide-border">
          {shown.map((group) => (
            <ScheduleCard
              key={group.id}
              group={group}
              selectedId={selectedId}
              onSelect={onSelect}
            />
          ))}
          {!filtered.length ? <div className="space-y-3 px-6 py-10 text-center"><p className="font-semibold">No exams match your filters</p><p className="text-sm text-muted-foreground">Try another exam name, room or status.</p></div> : null}
          </div>
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 sm:px-5">
            <label htmlFor={`${fieldId}-size`} className="flex items-center gap-2 text-xs text-muted-foreground">Rows per page<select id={`${fieldId}-size`} value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }} className="min-h-11 rounded-md border border-input bg-card px-2 text-sm font-medium text-foreground focus-visible:outline-2 focus-visible:outline-ring">{[5, 10, 20].map((size) => <option key={size} value={size}>{size}</option>)}</select></label>
            <p role="status" className="text-sm text-muted-foreground">{filtered.length ? `${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, filtered.length)} of ${filtered.length}` : "0"} exam shift{filtered.length === 1 ? "" : "s"}</p>
            <nav aria-label="Grading queue pages" className="flex flex-wrap items-center gap-1">
              <Button size="icon-exam" variant="outline" aria-label="Previous page" disabled={currentPage === 1 || !filtered.length} onClick={() => setPage(currentPage - 1)}><ChevronLeft aria-hidden /></Button>
              {pageNumbers.map((number, index) => <span key={number} className="flex items-center gap-1">{index > 0 && number - pageNumbers[index - 1] > 1 ? <span className="px-1 text-muted-foreground" aria-hidden>…</span> : null}<Button size="icon-exam" variant={number === currentPage ? "default" : "ghost"} aria-label={`Page ${number}`} aria-current={number === currentPage ? "page" : undefined} disabled={!filtered.length} onClick={() => setPage(number)}>{number}</Button></span>)}
              <Button size="icon-exam" variant="outline" aria-label="Next page" disabled={currentPage === pages || !filtered.length} onClick={() => setPage(currentPage + 1)}><ChevronRight aria-hidden /></Button>
            </nav>
          </footer>
        </>
      )}
    </section>
  );
}

function ScheduleCard({
  group,
  selectedId,
  onSelect,
}: {
  group: ShiftGradebooks;
  selectedId: string;
  onSelect: (scheduleId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [roomSearch, setRoomSearch] = useState("");
  const searchId = useId();
  const schedule = group.rooms[0].schedule;
  const gradebook = group.summary;
  const multiple = group.rooms.length > 1;
  const selected = group.rooms.some((room) => room.schedule.examScheduleId === selectedId);
  const matching = group.rooms.filter((room) => normalize(room.schedule.roomName ?? "Room not reported").includes(normalize(roomSearch)));
  const action = <Button size="exam-compact" variant="outline" className="col-span-2 w-fit justify-self-end sm:col-span-1" aria-label={multiple ? `View ${group.rooms.length} room gradebooks for ${schedule.examName ?? "Unnamed exam"}` : `Open gradebook for ${schedule.examName ?? "Unnamed exam"}, ${schedule.roomName ?? "room not reported"}`} onClick={multiple ? undefined : () => onSelect(schedule.examScheduleId)}>{multiple ? "View rooms" : selected ? "Opened" : "Open"}{multiple ? <ChevronDown aria-hidden /> : <ArrowRight aria-hidden />}</Button>;
  return (
    <article className={`grid grid-cols-2 items-center gap-3 px-4 py-4 sm:px-5 xl:grid-cols-[minmax(0,1fr)_8.5rem_repeat(3,4rem)_8.5rem_10rem] ${selected ? "bg-accent" : "bg-card hover:bg-muted/20"}`}>
      <div className="col-span-2 min-w-0 sm:col-span-1"><h3 className="break-words text-sm font-bold text-primary">{schedule.examName ?? "Unnamed exam"}</h3>
        <div className="mt-1 text-xs text-muted-foreground">
          <p className="flex items-center gap-1.5"><MapPin className="size-3.5 shrink-0" aria-hidden />{multiple ? `${group.rooms.length} rooms` : schedule.roomName ?? "Room not reported"}</p>
        </div>
      </div>
      <div className="col-span-2 flex items-start gap-2 text-xs sm:col-span-1"><CalendarClock className="mt-0.5 size-4 shrink-0 text-muted-foreground xl:hidden" aria-hidden /><div><p className="font-medium">{formatDate(schedule.startsAt)}</p><p className="mt-1 tabular-nums text-muted-foreground">{formatTime(schedule.startsAt)}–{formatTime(schedule.endsAt)}</p></div></div>
      <dl className="col-span-2 grid grid-cols-3 gap-3 text-sm xl:col-span-3">{[["Submitted", gradebook.submitted], ["Ungraded", gradebook.ungraded], ["Manual", gradebook.needsManual]].map(([label, value]) => <div key={label} className="xl:text-center"><dt className="text-xs text-muted-foreground xl:sr-only">{label}</dt><dd className={`mt-1 font-semibold tabular-nums xl:mt-0 ${label !== "Submitted" && Number(value) > 0 ? "text-warning-foreground" : ""}`}>{value}</dd></div>)}</dl>
      <div><ReviewStatus summary={gradebook} /></div>
      {multiple ? <Dialog open={open} onOpenChange={(next) => { setOpen(next); if (next) setRoomSearch(""); }}>
        <DialogTrigger asChild>{action}</DialogTrigger>
        <DialogContent closeButtonSize="icon-exam" className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
          <DialogHeader><DialogTitle variant="accent">Room gradebooks</DialogTitle><DialogDescription>{schedule.examName ?? "Unnamed exam"} · {formatDate(schedule.startsAt)} · {group.rooms.length} rooms. Scores below are shown per room.</DialogDescription></DialogHeader>
          <Button size="exam-compact" variant="secondary" className="w-fit" onClick={() => { setOpen(false); onSelect(schedule.examScheduleId); }}>Assign graders for entire shift<ArrowRight aria-hidden /></Button>
          <label htmlFor={searchId} className="space-y-2 text-sm font-semibold">Search rooms<Input id={searchId} size="exam" value={roomSearch} maxLength={200} onChange={(event) => setRoomSearch(event.target.value)} placeholder="Room name" /></label>
          <p role="status" className="text-xs text-muted-foreground">{matching.length} of {group.rooms.length} rooms</p>
          <ul aria-label="Room gradebooks" className="max-h-80 divide-y divide-border overflow-y-auto rounded-lg border border-border">
            {matching.map(({ schedule: room, gradebook: result }) => <li key={room.examScheduleId} className="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-bold">{room.roomName ?? "Room not reported"}</h4><ReviewStatus summary={{ ...result, publishedRooms: result.releasedAt ? 1 : 0, roomCount: 1 }} /></div>
              <div className="flex flex-wrap items-center justify-between gap-3"><dl className="flex gap-5 text-sm">{[["Submitted", result.submitted], ["Ungraded", result.ungraded], ["Manual", result.needsManual]].map(([label, value]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-bold tabular-nums">{value}</dd></div>)}</dl><Button size="exam-compact" variant="outline" className="ml-auto w-fit" aria-label={`Open gradebook for ${room.examName ?? "Unnamed exam"}, ${room.roomName ?? "room not reported"}`} onClick={() => { setOpen(false); onSelect(room.examScheduleId); }}>Open<ArrowRight aria-hidden /></Button></div>
            </li>)}
            {!matching.length ? <li className="p-4 text-sm text-muted-foreground">No rooms match your search.</li> : null}
          </ul>
        </DialogContent>
      </Dialog> : action}
    </article>
  );
}

function ReviewStatus({ summary }: { summary: Summary }) {
  return <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold ${(summary.releasedAt || summary.canRelease && !summary.needsManual && !summary.ungraded) ? "bg-success text-success-foreground" : "bg-warning text-warning-foreground"}`}><span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden />{stage(summary)}</span>;
}
