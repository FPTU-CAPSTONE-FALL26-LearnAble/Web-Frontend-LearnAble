import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  CalendarClock,
  CalendarDays,
  ClipboardCheck,
  DoorOpen,
  PackageCheck,
  ShieldAlert,
} from "lucide-react";
import { Link } from "react-router";
import {
  getExamPaperBank,
  getExamRooms,
  getExamSchedules,
  getSealedExamPapers,
  type ExamRoom,
  type ExamSchedule,
} from "@/api/exams";
import { fetchAllPages } from "@/api/pagination";
import {
  AttentionJump,
  AttentionList,
  DashboardPanel,
  EmptyNote,
  EntityRow,
  FlowList,
  PanelState,
  ShiftRow,
  StatBand,
} from "@/components/workbench/DashboardParts";
import {
  dayKey,
  describeStart,
  formatClock,
  formatDayLabel,
  formatLongDate,
  limitGroups,
  plural,
} from "@/components/workbench/dashboardTime";
import { useNow } from "@/components/workbench/useNow";
import { StatusBadge } from "@/components/workbench/Workbench";
import { useExpiredSession } from "@/features/auth/hooks/useExpiredSession";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { Button } from "@/shared/ui/primitives/button";
import { Input } from "@/shared/ui/primitives/input";
import {
  buildAttention,
  buildFlow,
  buildOverview,
  nextShift,
  scheduleWindow,
  splitSchedules,
  summarizeToday,
} from "../dashboard/examinerDashboard";

const SCHEDULE_TONE = {
  Open: "success",
  Published: "info",
  Draft: "warning",
  Closed: "neutral",
  Cancelled: "danger",
} as const;
const LATER_LIMIT = 6;
const ROOMS_PER_PAGE = 5;

type RoomFilter = "all" | "in-use" | "ready" | "inactive";

function roomAvailability(room: ExamRoom, inUseIds: Set<string>, scheduleKnown: boolean) {
  if (!room.isActive) return "Inactive";
  if (!scheduleKnown) return "Schedule unavailable";
  return inUseIds.has(room.examRoomId) ? "In use now" : "Ready to schedule";
}

function shiftTitle(schedule: ExamSchedule) {
  return schedule.examName ?? "Unnamed examination";
}

function ExamShiftRow({
  schedule,
  now,
  showTiming,
}: {
  schedule: ExamSchedule;
  now: Date;
  showTiming: boolean;
}) {
  const timing = showTiming
    ? describeStart(schedule.startsAt, schedule.endsAt, now)
    : null;
  const hint = schedule.status === "Closed" ? "Room closed"
    : timing?.state === "ended" ? schedule.status === "Open"
      ? "Scheduled time ended · Room still open"
      : "Scheduled time ended"
    : timing?.text;
  return (
    <ShiftRow
      start={formatClock(schedule.startsAt)}
      end={formatClock(schedule.endsAt)}
      title={shiftTitle(schedule)}
      meta={schedule.roomName ?? "Room pending"}
      status={
        <StatusBadge
          value={schedule.status}
          tone={SCHEDULE_TONE[schedule.status]}
        />
      }
      hint={hint}
      live={schedule.status === "Open" && timing?.state === "live"}
      action={{
        label: "Details",
        to: `/examiner/schedule/shared/${schedule.examShiftId}?room=${schedule.examScheduleId}`,
        description: shiftTitle(schedule),
      }}
    />
  );
}

export function ExaminerDashboardRoute() {
  useRouteAnnouncer("Examiner dashboard", "Examiner operations dashboard");
  const now = useNow();
  const today = dayKey(now);
  const [roomSearch, setRoomSearch] = useState("");
  const [roomFilter, setRoomFilter] = useState<RoomFilter>("all");
  const [roomPage, setRoomPage] = useState(1);

  const schedules = useQuery({
    queryKey: ["examiner", "dashboard", "schedules", today],
    refetchInterval: 30_000,
    queryFn: () => {
      const { from, to } = scheduleWindow(new Date());
      return fetchAllPages((Page, PageSize) =>
        getExamSchedules({
          Page,
          PageSize,
          From: from.toISOString(),
          To: to.toISOString(),
        }),
      );
    },
  });
  const rooms = useQuery({
    queryKey: ["examiner", "dashboard", "rooms"],
    queryFn: () =>
      fetchAllPages((Page, PageSize) => getExamRooms({ Page, PageSize })),
  });
  const papers = useQuery({
    queryKey: ["examiner", "dashboard", "papers"],
    queryFn: getExamPaperBank,
  });
  const packages = useQuery({
    queryKey: ["examiner", "dashboard", "sealed-packages"],
    queryFn: getSealedExamPapers,
  });
  useExpiredSession(schedules.error || rooms.error || papers.error || packages.error);

  const scheduleItems = schedules.data?.items;
  const roomItems = rooms.data?.items;
  const paperItems = papers.data;
  const data = {
    papers: paperItems,
    schedules: scheduleItems,
    rooms: roomItems,
  };

  const {
    today: todayShifts,
    later,
    laterGroups,
  } = splitSchedules(scheduleItems ?? [], now);
  const upNext = nextShift(todayShifts, later, now);
  const shownLater = limitGroups(laterGroups, LATER_LIMIT);
  const hiddenLater =
    later.length -
    shownLater.reduce((sum, group) => sum + group.items.length, 0);
  const pendingByStat: Record<string, boolean> = {
    papers: papers.isPending,
    shifts: schedules.isPending,
    rooms: rooms.isPending,
  };
  const overview = buildOverview(data, now).map((stat) =>
    pendingByStat[stat.key] ? { ...stat, detail: "Loading…" } : stat,
  );
  const attentionPending = schedules.isPending || papers.isPending;
  const attentionError = schedules.error || papers.error;
  const attention = buildAttention({
    papers: paperItems ?? [],
    schedules: scheduleItems ?? [],
  });
  const availablePackages = (packages.data ?? []).filter(
    (item) => item.publishedToPoolAt != null && item.status?.toLowerCase() === "available",
  );
  const inUseIds = new Set(
    (scheduleItems ?? [])
      .filter((item) => item.status === "Open" && new Date(item.startsAt) <= now && new Date(item.endsAt) > now)
      .map((item) => item.examRoomId),
  );
  const roomMatches = (roomItems ?? []).filter((room) => {
    const availability = roomAvailability(room, inUseIds, schedules.isSuccess);
    const matchesFilter = roomFilter === "all" ||
      (roomFilter === "in-use" && availability === "In use now") ||
      (roomFilter === "ready" && availability === "Ready to schedule") ||
      (roomFilter === "inactive" && availability === "Inactive");
    return matchesFilter && `${room.roomCode} ${room.name} ${room.building ?? ""}`.toLowerCase().includes(roomSearch.toLowerCase().trim());
  });
  const roomPageCount = Math.max(1, Math.ceil(roomMatches.length / ROOMS_PER_PAGE));
  const currentRoomPage = Math.min(roomPage, roomPageCount);
  const visibleRooms = roomMatches.slice((currentRoomPage - 1) * ROOMS_PER_PAGE, currentRoomPage * ROOMS_PER_PAGE);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 border-b border-border pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-primary">
            Exam operations
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {formatLongDate(now)}
            {schedules.isSuccess
              ? ` · ${summarizeToday(todayShifts, now)}`
              : ""}
          </p>
          {attentionPending || attentionError ? null : (
            <AttentionJump
              count={attention.length}
              targetId="needs-attention"
            />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link to="/examiner/schedule/new/details">
              <CalendarDays />
              Create schedule
            </Link>
          </Button>
        </div>
      </header>

      <StatBand stats={overview} compact />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(20rem,0.8fr)]">
        <div className="grid min-w-0 gap-6">
          <DashboardPanel
            title="Exam readiness"
            titleClassName="text-primary"
            icon={<ClipboardCheck className="size-5" />}
            iconClassName="text-success-foreground"
            className="order-2"
          >
            <PanelState
              pending={schedules.isPending || papers.isPending}
              error={null}
              errorText=""
              onRetry={() => undefined}
            >
              <FlowList steps={buildFlow(data, now)} />
            </PanelState>
          </DashboardPanel>

          <DashboardPanel
            title="Exam shifts"
            titleClassName="text-primary"
            icon={<CalendarClock className="size-5" />}
            iconClassName="text-info-foreground"
            action={{ label: "View all", to: "/examiner/schedule" }}
            className={
              todayShifts.some((schedule) => schedule.status === "Open")
                ? "order-1 border-success-border"
                : "order-1"
            }
          >
            <PanelState
              pending={schedules.isPending}
              error={schedules.error}
              errorText="Exam schedules are temporarily unavailable."
              onRetry={() => void schedules.refetch()}
            >
              {!todayShifts.length && !shownLater.length ? (
                <EmptyNote
                  title="No shifts in the next 30 days"
                  action={{
                    label: "Create schedule",
                    to: "/examiner/schedule/new/details",
                  }}
                />
              ) : (
                <div className="space-y-8">
                  <div className="space-y-4">
                    <h3 className="text-base font-semibold text-foreground">Today</h3>
                    {todayShifts.length ? (
                      <ul className="divide-y divide-border">
                        {todayShifts.map((schedule) => (
                          <ExamShiftRow
                            key={schedule.examScheduleId}
                            schedule={schedule}
                            now={now}
                            showTiming
                          />
                        ))}
                      </ul>
                    ) : (
                      <p className="text-muted-foreground">
                        No exam shifts today.
                        {upNext
                          ? ` Next: ${formatDayLabel(dayKey(upNext.startsAt), now)}, ${formatClock(upNext.startsAt)} · ${shiftTitle(upNext)}.`
                          : ""}
                      </p>
                    )}
                  </div>
                  <div className="space-y-4">
                    <h3 className="text-base font-semibold text-foreground">Coming up</h3>
                    {shownLater.length ? (
                      <div className="space-y-5">
                        {shownLater.map((group) => (
                          <div key={group.key} className="space-y-3">
                            <h4 className="text-sm font-semibold text-muted-foreground">
                              {formatDayLabel(group.key, now)}
                            </h4>
                            <ul className="divide-y divide-border">
                              {group.items.map((schedule) => (
                                <ExamShiftRow
                                  key={schedule.examScheduleId}
                                  schedule={schedule}
                                  now={now}
                                  showTiming={false}
                                />
                              ))}
                            </ul>
                          </div>
                        ))}
                        {hiddenLater > 0 ? (
                          <p className="text-sm text-muted-foreground">
                            {plural(hiddenLater, "more shift")} · View all schedules
                          </p>
                        ) : null}
                      </div>
                    ) : (
                      <p className="text-muted-foreground">No more shifts scheduled.</p>
                    )}
                  </div>
                </div>
              )}
            </PanelState>
          </DashboardPanel>

        </div>

        <aside className="min-w-0 space-y-6">
          <DashboardPanel
            title="Needs attention"
            titleClassName="text-primary"
            icon={<ShieldAlert className="size-5" />}
            iconClassName="text-warning-foreground"
            id="needs-attention"
          >
            <PanelState
              pending={attentionPending}
              error={attentionError}
              errorText="Some items could not be checked."
              onRetry={() => {
                if (schedules.error) void schedules.refetch();
                if (papers.error) void papers.refetch();
              }}
            >
              <AttentionList
                items={attention}
                emptyText="Nothing needs your attention right now."
              />
            </PanelState>
          </DashboardPanel>

          <DashboardPanel
            title="Packages from lecturers"
            titleClassName="text-primary"
            icon={<PackageCheck className="size-5" />}
            iconClassName="text-success-foreground"
            action={{ label: "View all", to: "/examiner/sealed-papers" }}
          >
            <PanelState
              pending={packages.isPending}
              error={packages.error}
              errorText="Packages from lecturers are temporarily unavailable."
              onRetry={() => void packages.refetch()}
            >
              <p className="mb-3 text-sm text-muted-foreground">
                Only unused packages available for a new shift are shown.
              </p>
              {availablePackages.length ? (
                <div>
                  <ul className="divide-y divide-border">
                    {availablePackages.slice(0, 4).map((paper) => (
                      <EntityRow
                        key={paper.versionId}
                        title={paper.name ?? "Untitled package"}
                        meta={`Version ${paper.versionNumber} · ${plural(paper.questionCount, "question")}`}
                        badge={
                          <StatusBadge value="Available" tone="success" />
                        }
                      />
                    ))}
                  </ul>
                  {availablePackages.length > 4 ? (
                    <p className="mt-2 text-sm text-muted-foreground">{plural(availablePackages.length - 4, "more package")} · View all packages</p>
                  ) : null}
                </div>
              ) : (
                <EmptyNote title="No unused packages available" />
              )}
            </PanelState>
          </DashboardPanel>

          <DashboardPanel
            title="Exam rooms"
            titleClassName="text-primary"
            icon={<DoorOpen className="size-5" />}
            iconClassName="text-info-foreground"
          >
            <PanelState
              pending={rooms.isPending}
              error={rooms.error}
              errorText="Exam rooms are temporarily unavailable."
              onRetry={() => void rooms.refetch()}
            >
              {(roomItems?.length ?? 0) > 0 ? (
                <div className="space-y-3">
                  <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] xl:grid-cols-1">
                    <label htmlFor="dashboard-room-search" className="block text-xs font-semibold text-foreground">
                      Search rooms
                      <Input
                        id="dashboard-room-search"
                        type="search"
                        size="exam"
                        value={roomSearch}
                        onChange={(event) => { setRoomSearch(event.target.value); setRoomPage(1); }}
                        placeholder="Room or building"
                        className="mt-1"
                      />
                    </label>
                    <label className="block text-xs font-semibold text-foreground">
                      Availability
                      <select
                        value={roomFilter}
                        onChange={(event) => { setRoomFilter(event.target.value as RoomFilter); setRoomPage(1); }}
                        className="mt-1 min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        <option value="all">All rooms</option>
                        <option value="in-use">In use now</option>
                        <option value="ready">Ready to schedule</option>
                        <option value="inactive">Inactive</option>
                      </select>
                    </label>
                  </div>
                  <p className="text-xs text-muted-foreground">{roomMatches.length} of {roomItems?.length ?? 0} rooms · Time conflicts are checked when creating a shift.</p>
                  {visibleRooms.length ? (
                    <ul className="divide-y divide-border">
                      {visibleRooms.map((room) => {
                        const availability = roomAvailability(room, inUseIds, schedules.isSuccess);
                        return (
                          <EntityRow
                            key={room.examRoomId}
                            title={[room.roomCode, room.name].filter(Boolean).join(" · ") || "Unnamed room"}
                            meta={[room.building, room.capacity ? plural(room.capacity, "seat") : null].filter(Boolean).join(" · ")}
                            badge={<StatusBadge value={availability} tone={availability === "Ready to schedule" ? "success" : availability === "In use now" ? "info" : "neutral"} />}
                          />
                        );
                      })}
                    </ul>
                  ) : <p className="py-4 text-sm text-muted-foreground">No rooms match these filters.</p>}
                  {roomPageCount > 1 ? (
                    <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                      <span className="text-xs text-muted-foreground">Page {currentRoomPage} of {roomPageCount}</span>
                      <div className="flex gap-2">
                        <Button type="button" variant="outline" size="sm" disabled={currentRoomPage === 1} onClick={() => setRoomPage((page) => page - 1)}>Previous</Button>
                        <Button type="button" variant="outline" size="sm" disabled={currentRoomPage === roomPageCount} onClick={() => setRoomPage((page) => page + 1)}>Next</Button>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : <EmptyNote title="No exam rooms yet" />}
            </PanelState>
          </DashboardPanel>
        </aside>
      </div>
    </div>
  );
}
