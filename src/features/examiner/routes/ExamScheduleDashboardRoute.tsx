import { Link } from "react-router";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowRight, CalendarDays, Clock3, DoorOpen, MapPin, Timer, Trash2, XCircle } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { cancelExamSchedule, deleteExamSchedule, getExamInvigilators, getExamRooms, getExamSchedules, type ExamSchedule } from "@/api/exams";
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

function OperationalShiftCard({ schedule }: { schedule: ExamSchedule }) {
  const start = new Date(schedule.startsAt);
  const end = new Date(schedule.endsAt);
  const entryOpen = new Date(schedule.entryOpensAt);
  const entryClose = new Date(schedule.entryClosesAt);
  const duration = Math.round((end.getTime() - start.getTime()) / 60_000);
  const time = (value: Date) => value.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });

  return (
    <article className="overflow-hidden rounded-xl border border-success-border bg-card">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border p-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase text-muted-foreground">{start.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" })}</p>
          <h3 className="mt-1 truncate text-lg font-bold text-foreground">{schedule.examName ?? "Scheduled exam"}</h3>
        </div>
        <Status tone="success">{schedule.status}</Status>
      </div>
      <dl className="grid gap-px bg-border sm:grid-cols-2 xl:grid-cols-4">
        <div className="flex gap-3 bg-card p-4">
          <Clock3 className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
          <div><dt className="text-xs font-semibold text-muted-foreground">Exam time</dt><dd className="mt-1 font-bold tabular-nums text-foreground">{time(start)}–{time(end)}</dd></div>
        </div>
        <div className="flex gap-3 bg-card p-4">
          <MapPin className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
          <div><dt className="text-xs font-semibold text-muted-foreground">Room</dt><dd className="mt-1 font-bold text-foreground">{schedule.roomName ?? "Room pending"}</dd></div>
        </div>
        <div className="flex gap-3 bg-card p-4">
          <DoorOpen className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
          <div><dt className="text-xs font-semibold text-muted-foreground">Entry window</dt><dd className="mt-1 font-bold tabular-nums text-foreground">{time(entryOpen)}–{time(entryClose)}</dd></div>
        </div>
        <div className="flex gap-3 bg-card p-4">
          <Timer className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
          <div><dt className="text-xs font-semibold text-muted-foreground">Duration</dt><dd className="mt-1 font-bold tabular-nums text-foreground">{duration} minutes</dd></div>
        </div>
      </dl>
      <div className="flex justify-end p-3">
        <Button variant="secondary" size="sm" asChild>
          <Link to={`/examiner/schedule/${schedule.examScheduleId}`}>View shift details <ArrowRight aria-hidden /></Link>
        </Button>
      </div>
    </article>
  );
}

export function ExamScheduleDashboardRoute() {
  const [range, setRange] = useState<"day" | "week" | "month">("day");
  const [pendingAction, setPendingAction] = useState<{ kind: "cancel" | "delete"; schedule: ExamSchedule } | null>(null);
  const queryClient = useQueryClient();
  useRouteAnnouncer("Exam Schedule", "Exam Schedule and Shift Cockpit");
  const schedules = useQuery({
    queryKey: ["examiner", "exam-schedules"],
    queryFn: () => getExamSchedules(),
    refetchInterval: 15_000,
  });
  const roomData = useQuery({
    queryKey: ["examiner", "exam-rooms"],
    queryFn: () => getExamRooms(),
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
  const visibleSchedules = scheduleRows.filter((schedule) => {
    const start = new Date(schedule.startsAt);
    if (range === "day") return start.toDateString() === now.toDateString();
    return start >= now && start <= rangeEnd;
  });
  const invigilatorQueries = useQueries({ queries: scheduleRows.map((schedule) => ({ queryKey: ["examiner", "schedule-invigilators", schedule.examScheduleId], queryFn: () => getExamInvigilators(schedule.examScheduleId) })) });
  const staffedSchedules = invigilatorQueries.filter((query) => (query.data?.length ?? 0) > 0).length;
  const roomRows = roomData.data?.items ?? [];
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
      <section className="examiner-command rounded-2xl border border-border p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase text-white/60">
              Live schedule data
            </p>
            <h2 className="mt-2 text-xl font-extrabold text-primary">
              Published and operational exam shifts
            </h2>
          </div>
          <div className="flex gap-2">
            <Button
              variant={range === "day" ? "default" : "secondary"}
              onClick={() => setRange("day")}
            >
              Day
            </Button>
            <Button
              variant={range === "week" ? "default" : "secondary"}
              onClick={() => setRange("week")}
            >
              Week
            </Button>
            <Button
              variant={range === "month" ? "default" : "secondary"}
              onClick={() => setRange("month")}
            >
              Month
            </Button>
          </div>
        </div>
        <div className="mt-5 grid gap-4 2xl:grid-cols-2">
          {visibleSchedules.slice(0, 4).map((schedule) => <OperationalShiftCard key={schedule.examScheduleId} schedule={schedule} />)}
          {!visibleSchedules.length ? <p className="col-span-full rounded-xl border border-white/20 p-5 text-sm text-white/70">No schedules in this {range}.</p> : null}
        </div>
      </section>
      <section className="mt-5 grid gap-5 xl:grid-cols-[1.4fr_.8fr]">
        <div className="examiner-major overflow-hidden">
          <div className="border-b border-border p-5">
            <h2 className="text-lg font-extrabold text-primary">Published and operational shifts</h2>
          </div>
          {scheduleRows.map((schedule) => (
            <article
              key={schedule.examScheduleId}
              className="grid gap-4 border-b border-border p-5 last:border-0 lg:grid-cols-[100px_1fr_auto] lg:items-center"
            >
              <div>
                <p className="text-xl font-extrabold text-primary">
                  {new Date(schedule.startsAt).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false })}
                </p>
                <p className="text-xs text-muted-foreground">
                  {Math.round((new Date(schedule.endsAt).getTime() - new Date(schedule.startsAt).getTime()) / 60_000)} minutes
                </p>
              </div>
              <div>
                <strong>{schedule.examName ?? "Scheduled exam"}</strong>
                <p className="mt-1 text-sm text-muted-foreground">
                  {schedule.roomName ?? "Room pending"} · {new Date(schedule.startsAt).toLocaleDateString("en-US")}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Status tone={schedule.status === "Published" || schedule.status === "Open" || schedule.status === "Closed" ? "success" : schedule.status === "Cancelled" ? "danger" : "info"}>
                  {schedule.status}
                </Status>
                <Button variant="outline" size="sm" asChild>
                  <Link to={`/examiner/schedule/${schedule.examScheduleId}`}>View details</Link>
                </Button>
                {schedule.status === "Draft" ? (
                  <Button variant="outline" size="sm" onClick={() => setPendingAction({ kind: "delete", schedule })}>
                    <Trash2 /> Delete draft
                  </Button>
                ) : null}
                {(schedule.status === "Draft" || schedule.status === "Published") && new Date(schedule.startsAt) > now ? (
                  <Button variant="outline" size="sm" onClick={() => setPendingAction({ kind: "cancel", schedule })}>
                    <XCircle /> Cancel
                  </Button>
                ) : null}
              </div>
            </article>
          ))}
          {!scheduleRows.length ? (
            <p className="p-6 text-sm text-muted-foreground">No published or open shifts.</p>
          ) : null}
          {secondaryScheduleRows.length ? (
            <div className="border-y border-border bg-muted/40 px-5 py-3">
              <h3 className="font-bold">Draft and history</h3>
              <p className="mt-1 text-sm text-muted-foreground">Draft, closed and cancelled shifts are kept below active schedules.</p>
            </div>
          ) : null}
          {secondaryScheduleRows.map((schedule) => (
            <article
              key={schedule.examScheduleId}
              className="grid gap-4 border-b border-border p-5 last:border-0 lg:grid-cols-[100px_1fr_auto] lg:items-center"
            >
              <div>
                <p className="text-xl font-extrabold text-primary">
                  {new Date(schedule.startsAt).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false })}
                </p>
                <p className="text-xs text-muted-foreground">
                  {Math.round((new Date(schedule.endsAt).getTime() - new Date(schedule.startsAt).getTime()) / 60_000)} minutes
                </p>
              </div>
              <div>
                <strong>{schedule.examName ?? "Scheduled exam"}</strong>
                <p className="mt-1 text-sm text-muted-foreground">
                  {schedule.roomName ?? "Room pending"} · {new Date(schedule.startsAt).toLocaleDateString("en-GB")}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Status tone={schedule.status === "Cancelled" ? "danger" : schedule.status === "Draft" ? "info" : "success"}>{schedule.status}</Status>
                <Button variant="outline" size="sm" asChild><Link to={`/examiner/schedule/${schedule.examScheduleId}`}>View details</Link></Button>
                {schedule.status === "Draft" ? (
                  <Button variant="outline" size="sm" onClick={() => setPendingAction({ kind: "delete", schedule })}><Trash2 /> Delete draft</Button>
                ) : null}
                {schedule.status === "Draft" && new Date(schedule.startsAt) > now ? (
                  <Button variant="outline" size="sm" onClick={() => setPendingAction({ kind: "cancel", schedule })}><XCircle /> Cancel</Button>
                ) : null}
              </div>
            </article>
          ))}
        </div>
        <aside className="space-y-5">
          <div className="examiner-panel p-5">
            <h2 className="text-lg font-extrabold text-primary">Room readiness</h2>
            <div className="mt-4 space-y-3">
              {roomRows.map((room) => (
                <div
                  key={room.examRoomId}
                  className="flex items-center justify-between rounded-lg border border-border p-3"
                >
                  <div>
                    <strong className="text-sm">{room.name ?? room.roomCode}</strong>
                    <p className="text-xs text-muted-foreground">
                      {room.building ?? "Building not specified"}{room.capacity ? ` · ${room.capacity} stations` : ""}
                    </p>
                  </div>
                  <Status tone={room.isActive ? "success" : "info"}>
                    {room.isActive ? "Active" : "Inactive"}
                  </Status>
                </div>
              ))}
            </div>
          </div>
          <div className="examiner-panel p-5">
            <h2 className="text-lg font-extrabold text-primary">Staffing coverage</h2>
            <p className="mt-3 text-3xl font-extrabold">{invigilatorQueries.some((query) => query.isPending) ? "…" : `${staffedSchedules}/${scheduleRows.length}`}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Schedules with at least one assigned Lecturer.
            </p>
            {invigilatorQueries.some((query) => query.isError) ? <p role="alert" className="mt-3 text-sm text-destructive">Some staffing assignments could not be loaded.</p> : null}
          </div>
        </aside>
      </section>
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

