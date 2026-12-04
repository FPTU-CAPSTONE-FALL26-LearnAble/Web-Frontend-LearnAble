import { Link } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { CalendarDays, Eye, Trash2, XCircle } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { Input } from "@/shared/ui/primitives/input";
import { fetchAllPages } from "@/api/pagination";
import { cancelExamSchedule, deleteExamSchedule, getExamRooms, getExamSchedules, type ExamSchedule } from "@/api/exams";
import { useExpiredSession } from "@/features/auth/hooks/useExpiredSession";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { cn } from "@/lib/utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/ui/primitives/alert-dialog";
import { toast } from "@/shared/ui/primitives/toast";

function ApiState({
  pending,
  error,
  empty,
  onRetry,
}: {
  pending: boolean;
  error: unknown;
  empty?: boolean;
  onRetry: () => void;
}) {
  if (pending)
    return (
      <p role="status" className="p-4 text-sm">
        Loading data…
      </p>
    );
  if (error) {
    return (
      <div
        role="alert"
        className="m-4 rounded-xl border border-destructive bg-destructive/10 p-4 text-destructive"
      >
        <p className="font-bold">We couldn’t load the exam schedules.</p>
        <p className="mt-1 text-sm">Check your connection and try again.</p>
        <Button className="mt-3" variant="outline" onClick={onRetry}>
          Retry
        </Button>
      </div>
    );
  }
  if (empty)
    return (
      <p role="status" className="p-4 text-sm text-muted-foreground">
        No matching data is available.
      </p>
    );
  return null;
}

function PageHeading({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-col gap-4 border-b border-border pb-5 md:flex-row md:items-end md:justify-between">
      <div>
        {eyebrow ? <span className="sr-only">{eyebrow}</span> : null}
        <h1 className="text-2xl font-extrabold tracking-tight text-primary sm:text-3xl">
          {title}
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          {description}
        </p>
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </header>
  );
}

const statusToneClasses: Record<string, { badge: string; dot: string }> = {
  success: {
    badge: "border-success-foreground/30 bg-success text-success-foreground",
    dot: "bg-success-foreground",
  },
  warning: {
    badge: "border-warning-foreground/30 bg-warning text-warning-foreground",
    dot: "bg-warning-foreground",
  },
  danger: {
    badge: "border-destructive/30 bg-destructive/15 text-destructive",
    dot: "bg-destructive",
  },
  info: {
    badge: "border-secondary-foreground/30 bg-secondary text-secondary-foreground",
    dot: "bg-secondary-foreground",
  },
};

const scheduleStatusPriority: Record<string, number> = {
  Published: 0,
  Open: 1,
  Draft: 2,
  Closed: 3,
  Cancelled: 4,
};

export function prioritizePublishedSchedules(items: ExamSchedule[]) {
  return [...items].sort((left, right) =>
    (scheduleStatusPriority[left.status ?? ""] ?? 5) - (scheduleStatusPriority[right.status ?? ""] ?? 5));
}

export function getPublishedAndOperationalSchedules(items: ExamSchedule[]) {
  return prioritizePublishedSchedules(items).filter((schedule) =>
    schedule.status === "Published" || schedule.status === "Open");
}

export function getDraftAndHistoricalSchedules(items: ExamSchedule[]) {
  return prioritizePublishedSchedules(items).filter((schedule) =>
    schedule.status === "Draft" || schedule.status === "Closed" || schedule.status === "Cancelled");
}

export function paginateItems<T>(items: T[], requestedPage: number, pageSize: number) {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(Math.max(1, requestedPage), totalPages);
  return { items: items.slice((page - 1) * pageSize, page * pageSize), page, totalPages };
}

function ListPagination({ label, page, totalPages, totalCount, onPageChange }: {
  label: string; page: number; totalPages: number; totalCount: number; onPageChange: (page: number) => void;
}) {
  if (totalCount <= 5) return null;
  return <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3">
    <span className="text-sm text-muted-foreground">Page {page} of {totalPages} · {totalCount} results</span>
    <div className="flex items-center gap-2">
      <Button size="exam" variant="outline" disabled={page === 1} onClick={() => onPageChange(page - 1)}>Previous</Button>
      <Button size="exam" variant="outline" disabled={page === totalPages} onClick={() => onPageChange(page + 1)}>Next</Button>
    </div>
  </nav>;
}

function Status({
  children,
  tone = "info",
}: {
  children: React.ReactNode;
  tone?: "success" | "warning" | "danger" | "info";
}) {
  const config = statusToneClasses[tone] ?? statusToneClasses.info;
  return (
    <span
      className={cn(
        "inline-flex min-h-7 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-xs font-extrabold",
        config.badge,
      )}
    >
      <span className={cn("size-1.5 rounded-full", config.dot)} />
      {children}
    </span>
  );
}

export function ExamScheduleDashboardRoute() {
  const [range, setRange] = useState<"all" | "day" | "week" | "month">("all");
  const [shiftSearch, setShiftSearch] = useState("");
  const [shiftStatus, setShiftStatus] = useState("all");
  const [shiftPage, setShiftPage] = useState(1);
  const [historySearch, setHistorySearch] = useState("");
  const [historyStatus, setHistoryStatus] = useState("all");
  const [historyPage, setHistoryPage] = useState(1);
  const [roomSearch, setRoomSearch] = useState("");
  const [roomStatus, setRoomStatus] = useState("all");
  const [roomPage, setRoomPage] = useState(1);
  const [pendingAction, setPendingAction] = useState<{ kind: "cancel" | "delete"; schedule: ExamSchedule } | null>(null);
  const queryClient = useQueryClient();
  useRouteAnnouncer("Exam Schedule", "Exam Schedule and Shift Cockpit");
  const schedules = useQuery({
    queryKey: ["examiner", "exam-schedules"],
    queryFn: () => fetchAllPages((page, pageSize) => getExamSchedules({ Page: page, PageSize: pageSize })),
    refetchInterval: 15_000,
  });
  const roomData = useQuery({
    queryKey: ["examiner", "exam-rooms"],
    queryFn: () => fetchAllPages((page, pageSize) => getExamRooms({ Page: page, PageSize: pageSize })),
  });
  useExpiredSession(schedules.error || roomData.error);
  const now = new Date();
  const allScheduleRows = schedules.data?.items ?? [];
  const scheduleRows = getPublishedAndOperationalSchedules(allScheduleRows);
  const secondaryScheduleRows = getDraftAndHistoricalSchedules(allScheduleRows);
  const rangeEnd = new Date(now);
  if (range === "day") rangeEnd.setHours(23, 59, 59, 999);
  if (range === "week") rangeEnd.setDate(rangeEnd.getDate() + 7);
  if (range === "month") rangeEnd.setMonth(rangeEnd.getMonth() + 1);
  const filteredSchedules = scheduleRows.filter((schedule) => {
    if (shiftStatus !== "all" && schedule.status !== shiftStatus) return false;
    const search = shiftSearch.trim().toLocaleLowerCase();
    if (search && !`${schedule.examName ?? ""} ${schedule.roomName ?? ""}`.toLocaleLowerCase().includes(search)) return false;
    if (range === "all") return true;
    const start = new Date(schedule.startsAt);
    if (range === "day") return start.toDateString() === now.toDateString();
    return start >= now && start <= rangeEnd;
  });
  const activePage = paginateItems(filteredSchedules, shiftPage, 5);
  const filteredHistory = secondaryScheduleRows.filter((schedule) =>
    (historyStatus === "all" || schedule.status === historyStatus)
    && `${schedule.examName ?? ""} ${schedule.roomName ?? ""}`.toLocaleLowerCase().includes(historySearch.trim().toLocaleLowerCase()));
  const historyList = paginateItems(filteredHistory, historyPage, 5);
  const usedRoomIds = new Set(scheduleRows.map((schedule) => schedule.examRoomId));
  const roomRows = (roomData.data?.items ?? []).filter((room) => usedRoomIds.has(room.examRoomId));
  const filteredRooms = roomRows.filter((room) =>
    (roomStatus === "all" || (room.isActive ? "active" : "inactive") === roomStatus)
    && `${room.roomCode} ${room.name ?? ""} ${room.building ?? ""}`.toLocaleLowerCase().includes(roomSearch.trim().toLocaleLowerCase()));
  const roomsPage = paginateItems(filteredRooms, roomPage, 5);
  const lifecycle = useMutation({
    mutationFn: async (action: { kind: "cancel" | "delete"; schedule: ExamSchedule }) => {
      if (action.kind === "delete") return deleteExamSchedule(action.schedule.examScheduleId);
      return cancelExamSchedule(action.schedule.examScheduleId);
    },
    onSuccess: async (_, action) => {
      setPendingAction(null);
      await queryClient.invalidateQueries({ queryKey: ["examiner", "exam-schedules"] });
      toast({
        title: action.kind === "delete" ? "Draft schedule deleted" : "Exam schedule cancelled",
        description: action.kind === "delete" ? "The unused draft and its assignments were removed." : "Assigned students and lecturers were cancelled with the schedule.",
      });
    },
    onError: (error) => toast({
      title: "Schedule could not be updated",
      description: error instanceof Error ? error.message : "Refresh the schedule and try again.",
    }),
  });
  return (
    <div>
      <PageHeading
        eyebrow="Exam Operations"
        title="Exam Schedule & Shift Cockpit"
        description="Coordinate rooms, staffing, candidates, and readiness across the examination day."
        actions={
          <Button asChild>
            <Link to="/examiner/schedule/new/details">
              <CalendarDays />
              Create exam schedule
            </Link>
          </Button>
        }
      />
      <ApiState
        pending={schedules.isPending || roomData.isPending}
        error={schedules.error || roomData.error}
        empty={!schedules.isPending && allScheduleRows.length === 0}
        onRetry={() => {
          void schedules.refetch();
          void roomData.refetch();
        }}
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(20rem,0.8fr)]">
        <div className="min-w-0 space-y-6">
        <section aria-labelledby="active-shifts-heading" className="examiner-major min-w-0 overflow-hidden">
          <header className="border-b border-border p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="active-shifts-heading" className="text-lg font-extrabold text-primary">Published and operational shifts</h2>
              <span className="text-sm text-muted-foreground">{filteredSchedules.length} shifts</span>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_9rem_9rem]">
              <label className="grid gap-1 text-xs font-semibold" htmlFor="shift-search">Search shifts
                <Input id="shift-search" size="exam" value={shiftSearch} placeholder="Exam or room" onChange={(event) => { setShiftSearch(event.target.value); setShiftPage(1); }} />
              </label>
              <label className="grid gap-1 text-xs font-semibold" htmlFor="shift-range">Time
                <select id="shift-range" className="min-h-11 rounded-md border border-input bg-background px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring" value={range} onChange={(event) => { setRange(event.target.value as typeof range); setShiftPage(1); }}>
                  <option value="all">All dates</option><option value="day">Today</option><option value="week">Next 7 days</option><option value="month">Next month</option>
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold" htmlFor="shift-status">Status
                <select id="shift-status" className="min-h-11 rounded-md border border-input bg-background px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring" value={shiftStatus} onChange={(event) => { setShiftStatus(event.target.value); setShiftPage(1); }}>
                  <option value="all">All active</option><option value="Published">Published</option><option value="Open">Open</option>
                </select>
              </label>
            </div>
          </header>
          <div className="divide-y divide-border">
            {activePage.items.map((schedule) => (
              <article key={schedule.examScheduleId} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
                <div className="w-20 shrink-0">
                  <p className="font-bold tabular-nums text-primary">{new Date(schedule.startsAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false })}</p>
                  <p className="text-xs text-muted-foreground">{new Date(schedule.startsAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</p>
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate font-bold text-foreground" title={schedule.examName ?? "Scheduled exam"}>{schedule.examName ?? "Scheduled exam"}</h3>
                  <p className="mt-0.5 truncate text-sm text-muted-foreground">{schedule.roomName ?? "Room pending"}</p>
                </div>
                <Status tone="success">{schedule.status}</Status>
                <Button variant="outline" size="icon-sm" className="ml-auto min-h-11 min-w-11" asChild><Link aria-label={`View details for ${schedule.examName ?? "Scheduled exam"}`} title="View details" to={`/examiner/schedule/shared/${schedule.examShiftId}?room=${schedule.examScheduleId}`}><Eye aria-hidden /></Link></Button>
                {schedule.status === "Published" && new Date(schedule.startsAt) > now ? <Button variant="outline" size="icon-exam" aria-label={`Cancel ${schedule.examName ?? "schedule"}`} title="Cancel schedule" onClick={() => setPendingAction({ kind: "cancel", schedule })}><XCircle aria-hidden /></Button> : null}
              </article>
            ))}
            {!filteredSchedules.length ? <p role="status" className="p-6 text-sm text-muted-foreground">No shifts match these filters.</p> : null}
          </div>
          <ListPagination label="Published shift pages" {...activePage} totalCount={filteredSchedules.length} onPageChange={setShiftPage} />
        </section>
        <section aria-labelledby="rooms-heading" className="examiner-panel overflow-hidden">
          <header className="border-b border-border p-5">
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="rooms-heading" className="text-lg font-extrabold text-primary">Rooms in active shifts</h2><span className="text-sm text-muted-foreground">{filteredRooms.length} rooms</span></div>
            <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_9rem]">
              <label className="grid gap-1 text-xs font-semibold" htmlFor="room-search">Search rooms
                <Input id="room-search" size="exam" value={roomSearch} placeholder="Name or building" onChange={(event) => { setRoomSearch(event.target.value); setRoomPage(1); }} />
              </label>
              <label className="grid gap-1 text-xs font-semibold" htmlFor="room-status">Status
                <select id="room-status" className="min-h-11 rounded-md border border-input bg-background px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring" value={roomStatus} onChange={(event) => { setRoomStatus(event.target.value); setRoomPage(1); }}>
                  <option value="all">All rooms</option><option value="active">Active</option><option value="inactive">Inactive</option>
                </select>
              </label>
            </div>
          </header>
          <ul className="divide-y divide-border">
            {roomsPage.items.map((room) => <li key={room.examRoomId} className="flex items-center justify-between gap-3 px-5 py-2.5">
              <div className="min-w-0"><p className="truncate text-sm font-bold" title={room.name ?? room.roomCode ?? "Exam room"}>{room.name ?? room.roomCode ?? "Exam room"}</p><p className="truncate text-xs text-muted-foreground">{room.building ?? "Building not specified"}{room.capacity ? ` · ${room.capacity} seats` : ""}</p></div>
              <Status tone={room.isActive ? "success" : "info"}>{room.isActive ? "Active" : "Inactive"}</Status>
            </li>)}
            {!filteredRooms.length ? <li className="p-5 text-sm text-muted-foreground">{roomRows.length ? "No rooms match these filters." : "No rooms are assigned to published or open shifts."}</li> : null}
          </ul>
          <ListPagination label="Room pages" {...roomsPage} totalCount={filteredRooms.length} onPageChange={setRoomPage} />
        </section>
        </div>
        <aside className="min-w-0 space-y-5">
          <section aria-labelledby="history-heading" className="examiner-panel overflow-hidden">
            <header className="border-b border-border p-5">
              <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="history-heading" className="text-lg font-extrabold text-primary">Draft & history</h2><span className="text-sm text-muted-foreground">{filteredHistory.length} shifts</span></div>
              <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_9rem] xl:grid-cols-1 2xl:grid-cols-[minmax(0,1fr)_9rem]">
                <label className="grid gap-1 text-xs font-semibold" htmlFor="history-search">Search
                  <Input id="history-search" size="exam" value={historySearch} placeholder="Exam or room" onChange={(event) => { setHistorySearch(event.target.value); setHistoryPage(1); }} />
                </label>
                <label className="grid gap-1 text-xs font-semibold" htmlFor="history-status">Status
                  <select id="history-status" className="min-h-11 rounded-md border border-input bg-background px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring" value={historyStatus} onChange={(event) => { setHistoryStatus(event.target.value); setHistoryPage(1); }}>
                    <option value="all">All</option><option value="Draft">Draft</option><option value="Closed">Closed</option><option value="Cancelled">Cancelled</option>
                  </select>
                </label>
              </div>
            </header>
            <div className="divide-y divide-border">
              {historyList.items.map((schedule) => <article key={schedule.examScheduleId} className="flex min-w-0 items-center gap-2 px-5 py-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="truncate text-base font-bold" title={schedule.examName ?? "Scheduled exam"}>{schedule.examName ?? "Scheduled exam"}</h3>
                  <p className="truncate text-xs text-muted-foreground">{schedule.roomName ?? "Room pending"} · {new Date(schedule.startsAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button variant="outline" size="icon-sm" className="min-h-11 min-w-11" asChild><Link aria-label={`View details for ${schedule.examName ?? "Scheduled exam"}`} title="View details" to={`/examiner/schedule/shared/${schedule.examShiftId}?room=${schedule.examScheduleId}`}><Eye aria-hidden /></Link></Button>
                  {schedule.status === "Draft" ? <Button variant="outline" size="icon-sm" className="min-h-11 min-w-11" aria-label={`Delete draft ${schedule.examName ?? "Scheduled exam"}`} title="Delete draft" onClick={() => setPendingAction({ kind: "delete", schedule })}><Trash2 aria-hidden /></Button> : null}
                  {schedule.status === "Draft" && new Date(schedule.startsAt) > now ? <Button variant="outline" size="icon-exam" aria-label={`Cancel ${schedule.examName ?? "schedule"}`} title="Cancel schedule" onClick={() => setPendingAction({ kind: "cancel", schedule })}><XCircle aria-hidden /></Button> : null}
                </div>
                <div className="flex w-20 shrink-0 justify-end"><Status tone={schedule.status === "Cancelled" ? "danger" : schedule.status === "Draft" ? "info" : "success"}>{schedule.status}</Status></div>
              </article>)}
              {!filteredHistory.length ? <p role="status" className="p-5 text-sm text-muted-foreground">No draft or past shifts match these filters.</p> : null}
            </div>
            <ListPagination label="Draft and history pages" {...historyList} totalCount={filteredHistory.length} onPageChange={setHistoryPage} />
          </section>
        </aside>
      </div>
      <AlertDialog open={Boolean(pendingAction)} onOpenChange={(open) => { if (!open && !lifecycle.isPending) setPendingAction(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{pendingAction?.kind === "delete" ? "Delete this draft schedule?" : "Cancel this exam schedule?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingAction?.kind === "delete"
                ? "This permanently removes the Draft schedule, its enrollments, lecturer assignments, and generated seating."
                : "The schedule will remain in history, but its student enrollments and lecturer assignments will be cancelled. This is only allowed before the shift starts."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={lifecycle.isPending}>Keep schedule</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={!pendingAction || lifecycle.isPending}
              onClick={() => { if (pendingAction) lifecycle.mutate(pendingAction); }}
            >
              {lifecycle.isPending ? "Updating…" : pendingAction?.kind === "delete" ? "Delete draft" : "Cancel schedule"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

