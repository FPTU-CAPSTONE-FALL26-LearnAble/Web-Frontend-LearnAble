import { useListPagination } from "@/components/workbench/useListPagination";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { Tooltip } from "radix-ui";
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Camera,
  CircleCheck,
  Clock3,
  Eye,
  LayoutGrid,
  List,
  Wifi,
  WifiOff,
} from "lucide-react";
import { getRoomSeats, type RoomSeat } from "@/api/admin";
import { getExamRooms } from "@/api/exams";
import { getExamMonitoring } from "@/api/examOperations";
import { StudentPortrait } from "@/features/examiner/components/StudentPortrait";
import { ExtendTimeDialog } from "@/features/examiner/components/ExtendTimeDialog";
import { isScheduleMonitorable } from "@/features/examiner/monitoring/liveSchedule";
import { getMonitoringSchedules } from "@/features/examiner/monitoring/getMonitoringSchedules";
import { candidateConnection } from "@/features/examiner/monitoring/connectionState";
import { useCandidateAlerts } from "@/features/shared/integrity/useCandidateAlerts";
import type { CandidateAlert } from "@/features/shared/integrity/candidateAlert";
import { CandidateAlertLabel } from "@/features/shared/integrity/CandidateAlertLabel";
import { ReportIncidentButton } from "@/features/shared/integrity/ReportIncidentButton";
import { Badge } from "@/shared/ui/primitives/badge";
import { Button } from "@/shared/ui/primitives/button";
import { Input } from "@/shared/ui/primitives/input";
import { foldText } from "@/lib/foldText";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/shared/ui/primitives/card";

export function RoomMonitoringRoute() {
  const { roomId } = useParams();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const rooms = useQuery({
    queryKey: ["examiner", "rooms"],
    queryFn: () => getExamRooms(),
  });
  const schedules = useQuery({
    queryKey: ["examiner", "monitoring", "schedules"],
    queryFn: getMonitoringSchedules,
    refetchInterval: 15_000,
  });
  const roomSeats = useQuery({
    queryKey: ["exam-room-seats", roomId],
    queryFn: () => getRoomSeats(roomId!),
    enabled: Boolean(roomId),
    staleTime: 60_000,
    retry: false,
    meta: { silent: true },
  });
  if (rooms.isPending || schedules.isPending)
    return <p role="status">Loading room data…</p>;
  if (rooms.error || schedules.error)
    return (
      <p role="alert" className="text-destructive">
        We couldn’t load this room. Check your connection and try again.
      </p>
    );
  const room = rooms.data?.items.find((item) => item.examRoomId === roomId);
  const active =
    schedules.data?.items.filter(
      (item) => item.examRoomId === roomId && isScheduleMonitorable(item, now),
    ) ?? [];
  if (!room)
    return (
      <div className="space-y-4">
        <h1 className="text-3xl font-bold">Room not found</h1>
        <p className="text-muted-foreground">
          This exam room may have been removed or you may not have access to it.
        </p>
        <Button asChild variant="outline">
          <Link to="/examiner/monitoring">Back to monitoring</Link>
        </Button>
      </div>
    );
  return (
    <div className="space-y-6">
      <header className="border-b border-border pb-6">
        <Link
          to="/examiner/monitoring"
          className="inline-flex min-h-11 items-center gap-2 font-semibold text-muted-foreground underline decoration-primary underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          <ArrowLeft className="size-4" aria-hidden /> Back to live monitoring
        </Link>
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-primary">
              {room.name ?? room.roomCode ?? "Exam room"}
            </h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground">
              <Building2 className="size-4" aria-hidden />
              <span>{room.building ?? "Building not provided"}</span>
              <span aria-hidden>·</span>
              <span>
                {room.capacity == null
                  ? "Capacity not provided"
                  : `${room.capacity} seats`}
              </span>
            </p>
          </div>
          <div className="rounded-xl bg-success px-4 py-3 font-semibold text-success-foreground">
            {active.length
              ? `${active.length} active ${active.length === 1 ? "exam" : "exams"}`
              : "No active exam"}
          </div>
        </div>
      </header>
      {active.map((item) => (
        <ScheduleTelemetry
          key={item.examScheduleId}
          roomId={room.examRoomId}
          scheduleId={item.examScheduleId}
          title={item.examName ?? "Unnamed examination"}
          waiting={item.status === "Published"}
          startsAt={item.startsAt}
          endsAt={item.endsAt}
          seats={roomSeats.data ?? []}
        />
      ))}
      {active.length === 0 ? (
        <Card className="shadow-none">
          <CardContent>
            <p className="py-12 text-center text-muted-foreground">
              This room has no published or open exam within its check-in or exam window.
            </p>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

function ScheduleTelemetry({
  roomId,
  scheduleId,
  title,
  waiting,
  startsAt,
  endsAt,
  seats,
}: {
  roomId: string;
  scheduleId: string;
  title: string;
  waiting: boolean;
  startsAt: string;
  endsAt: string;
  seats: RoomSeat[];
}) {
  const [view, setView] = useState<"list" | "seats">("list");
  const [search, setSearch] = useState("");
  const [connectionFilter, setConnectionFilter] = useState("");
  const signals = useCandidateAlerts(scheduleId);
  const monitoring = signals.monitoring;
  const students = monitoring.data?.students ?? [];
  const visibleStudents = students.filter(student => {
    const matchesSearch = foldText([student.studentName, student.studentCode, student.seatCode].filter(Boolean).join(" ")).includes(foldText(search.trim()));
    return matchesSearch && (!connectionFilter || candidateConnection(student).kind === connectionFilter);
  });
  const list = useListPagination(visibleStudents, `${scheduleId}:${search}:${connectionFilter}`, "Live candidate pages");
  const connected = students.filter((student) =>
    candidateConnection(student).kind === "online",
  ).length;
  const disconnected = students.filter((student) => candidateConnection(student).kind === "offline").length;
  const unknown = students.filter((student) => candidateConnection(student).kind === "unknown").length;
  const notStarted = students.filter((student) => !student.attemptId).length;
  const cameraIssues = students.filter((student) =>
    Boolean(student.attemptId) && /off|denied|unavailable|blocked|failed/i.test(student.cameraStatus ?? ""),
  ).length;
  return (
    <Card className="shadow-none">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="text-xl font-extrabold text-primary">
              {title}
            </CardTitle>
            {waiting ? <Badge variant="outline" className="mt-2">Waiting for exam to open</Badge> : null}
            <p className="mt-1 text-sm text-muted-foreground">
              {new Date(startsAt).toLocaleString()} –{" "}
              {new Date(endsAt).toLocaleTimeString()}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Monitoring view"
              className="flex rounded-lg border border-border bg-background p-1"
            >
              <button
                type="button"
                aria-pressed={view === "list"}
                onClick={() => setView("list")}
                className={`flex min-h-11 items-center gap-2 rounded-md px-3 text-sm font-semibold transition-colors ${view === "list" ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
              >
                <List className="size-4" aria-hidden /> List
              </button>
              <button
                type="button"
                aria-pressed={view === "seats"}
                onClick={() => setView("seats")}
                className={`flex min-h-11 items-center gap-2 rounded-md px-3 text-sm font-semibold transition-colors ${view === "seats" ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
              >
                <LayoutGrid className="size-4" aria-hidden /> Seating map
              </button>
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {signals.error ? <p role="alert" className="mb-4 text-sm text-destructive">Incident reports could not be loaded. Incident colours may be incomplete.</p> : null}
        {monitoring.isPending ? (
          <p role="status">Loading live candidate telemetry…</p>
        ) : monitoring.error ? (
          <div role="alert" className="text-destructive">
            <p className="font-bold">Live monitoring could not be loaded.</p>
            <p className="mt-1 text-sm">
              The latest candidate status is unavailable. Existing exam attempts
              are not affected.
            </p>
            <Button
              className="mt-3"
              variant="outline"
              onClick={() => monitoring.refetch()}
            >
              Try again
            </Button>
          </div>
        ) : students.length === 0 ? (
          <p className="py-8 text-center text-muted-foreground">
            No enrolled candidates were returned by monitoring.
          </p>
        ) : (
          <>
            <dl
              aria-label="Live monitoring summary"
              className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5"
            >
              <div className="flex items-center gap-3 rounded-xl bg-secondary p-4 text-secondary-foreground">
                <Clock3 className="size-4" aria-hidden />
                <div><dt className="text-sm font-semibold">Not started</dt><dd className="text-2xl font-bold tabular-nums">{notStarted}</dd></div>
              </div>
              <div className="flex items-center gap-3 rounded-xl bg-success p-4 text-success-foreground">
                <Wifi className="size-4" aria-hidden />
                <div>
                  <dt className="text-sm font-semibold">Online</dt>
                  <dd className="text-2xl font-bold tabular-nums">
                    {connected}
                  </dd>
                </div>
              </div>
              <div
                className={`flex items-center gap-3 rounded-xl p-4 ${disconnected ? "bg-warning text-warning-foreground" : "bg-secondary text-secondary-foreground"}`}
              >
                <WifiOff className="size-4" aria-hidden />
                <div>
                  <dt className="text-sm font-semibold">Offline or delayed</dt>
                  <dd className="text-2xl font-bold tabular-nums">
                    {disconnected}
                  </dd>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-xl bg-secondary p-4 text-secondary-foreground">
                <Clock3 className="size-4" aria-hidden />
                <div><dt className="text-sm font-semibold">No heartbeat</dt><dd className="text-2xl font-bold tabular-nums">{unknown}</dd></div>
              </div>
              <div
                className={`flex items-center gap-3 rounded-xl p-4 ${cameraIssues ? "bg-warning text-warning-foreground" : "bg-secondary text-secondary-foreground"}`}
              >
                <Camera className="size-4" aria-hidden />
                <div>
                  <dt className="text-sm font-semibold">Camera issues</dt>
                  <dd className="text-2xl font-bold tabular-nums">
                    {cameraIssues}
                  </dd>
                </div>
              </div>
            </dl>
            {unknown > 0 ? <p role="status" className="mb-4 text-sm text-muted-foreground">No heartbeat means the student app has not reported a connection yet. Entering the room alone does not confirm they are online.</p> : null}
            {view === "seats" ? (
              <MonitoringSeatMap
                roomId={roomId}
                seats={seats}
                students={students}
                alerts={signals.alerts}
              />
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-end gap-3">
                  <label htmlFor={`candidate-search-${scheduleId}`} className="grid min-w-48 flex-1 gap-2 text-sm font-semibold">Search candidates<Input id={`candidate-search-${scheduleId}`} type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Name, student code or seat" /></label>
                  <label className="grid gap-2 text-sm font-semibold">Connection<select className="min-h-11 rounded-md border border-input bg-card px-3 focus-visible:outline-2 focus-visible:outline-ring" value={connectionFilter} onChange={event => setConnectionFilter(event.target.value)}><option value="">All connections</option><option value="online">Online</option><option value="offline">Offline or delayed</option><option value="unknown">No heartbeat</option><option value="inactive">Not started or not applicable</option></select></label>
                  {search || connectionFilter ? <Button variant="outline" size="exam-compact" onClick={() => { setSearch(""); setConnectionFilter(""); }}>Clear candidate filters</Button> : null}
                </div>
                <p role="status" className="text-sm text-muted-foreground">{visibleStudents.length} of {students.length} candidates match</p>
                {!visibleStudents.length ? <p className="py-4 text-sm">No candidates match these filters.</p> : null}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[920px] text-left">
                  <thead className="bg-secondary">
                    <tr>
                      <th className="p-3">Candidate</th>
                      <th className="p-3">Seat</th>
                      <th className="p-3">Connection</th>
                      <th className="p-3">Camera</th>
                      <th className="p-3">Progress</th>
                      <th className="p-3">Last seen</th>
                      <th className="p-3">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.items.map((student) => {
                      const connection = candidateConnection(student);
                      const alert = signals.alerts.get(student.studentId);
                      const online = connection.kind === "online";
                      const cameraIssue =
                        Boolean(student.attemptId) && /off|denied|unavailable|blocked|failed/i.test(
                          student.cameraStatus ?? "",
                        );
                      return (
                        <tr
                          key={student.enrollmentId}
                          className={`border-t border-border ${monitoringStudentColor(student, alert)}`}
                        >
                          <td className="p-3">
                            <div className="flex items-center gap-3">
                            <StudentPortrait compact studentId={student.studentId} name={student.studentName} />
                            <div className="min-w-0"><strong className="block">
                              {student.studentName ?? "Unknown student"}
                            </strong>
                            <span className="font-mono text-sm text-muted-foreground">
                              {student.studentCode ?? student.studentId}
                            </span>
                            <CandidateAlertLabel alert={alert} />
                            </div></div>
                          </td>
                          <td className="p-3 font-mono">
                            {student.seatCode ?? "—"}
                          </td>
                          <td className="p-3">
                            <span className="flex items-center gap-2">
                              {online ? (
                                <CircleCheck
                                  className="size-4 text-success-foreground"
                                  aria-hidden
                                />
                              ) : connection.kind === "inactive" ? (
                                <Clock3 className="size-4 text-muted-foreground" aria-hidden />
                              ) : (
                                <AlertTriangle
                                  className="size-4 text-warning-foreground"
                                  aria-hidden
                                />
                              )}
                              <Badge variant="outline">
                                {connection.label}
                              </Badge>
                            </span>
                          </td>
                          <td className="p-3">
                            <span className="flex items-center gap-2">
                              {cameraIssue ? (
                                <AlertTriangle
                                  className="size-4 text-warning-foreground"
                                  aria-hidden
                                />
                              ) : null}
                              {!student.attemptId ? "Not applicable" : student.cameraStatus ?? "Unknown"}
                            </span>
                          </td>
                          <td className="p-3 font-semibold tabular-nums">
                            {student.answeredQuestionCount}/
                            {student.totalQuestionCount}
                          </td>
                          <td className="p-3 text-sm">
                            <span className="flex items-center gap-2">
                              <Clock3
                                className="size-4 text-muted-foreground"
                                aria-hidden
                              />
                              {student.lastSeenAt
                                ? new Date(
                                    student.lastSeenAt,
                                  ).toLocaleTimeString()
                                : !student.attemptId ? "Not applicable" : "Not received"}
                            </span>
                          </td>
                          <td className="p-3">
                            {student.attemptId ? (
                              <div className="flex flex-wrap gap-2">
                                <MonitoringActions roomId={roomId} attemptId={student.attemptId} studentName={student.studentName ?? "This candidate"} />
                              </div>
                            ) : (
                              <span className="text-sm text-muted-foreground">
                                Attempt not started
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {list.pagination}
              </div></div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

type MonitoringStudent = Awaited<
  ReturnType<typeof getExamMonitoring>
>["students"][number];

function MonitoringSeatMap({
  roomId,
  seats,
  students,
  alerts,
}: {
  roomId: string;
  seats: RoomSeat[];
  students: MonitoringStudent[];
  alerts: Map<string, CandidateAlert>;
}) {
  const studentBySeat = new Map(
    students
      .filter((student) => student.seatCode)
      .map((student) => [student.seatCode!.trim().toLowerCase(), student]),
  );
  const knownSeats = [...seats].sort(
    (a, b) => a.rowNumber - b.rowNumber || a.columnNumber - b.columnNumber,
  );

  if (!knownSeats.length) {
    return (
      <div>
        <p className="mb-4 text-sm text-muted-foreground">
          The complete room layout is unavailable. Showing assigned seats only.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {students.map((student) => (
            <CandidateSeat
              key={student.enrollmentId}
              roomId={roomId}
              seatCode={student.seatCode ?? "Unassigned"}
              student={student}
              alert={alerts.get(student.studentId)}
            />
          ))}
        </div>
      </div>
    );
  }

  const firstRow = Math.min(...knownSeats.map((seat) => seat.rowNumber));
  const firstColumn = Math.min(...knownSeats.map((seat) => seat.columnNumber));
  const columnCount =
    Math.max(...knownSeats.map((seat) => seat.columnNumber)) - firstColumn + 1;

  return (
    <div>
      <ul
        aria-label="Live seating map"
        className="grid gap-3 overflow-x-auto pb-2"
        style={{
          gridTemplateColumns: `repeat(${columnCount}, minmax(10rem, 1fr))`,
        }}
      >
        {knownSeats.map((seat) => {
          const student = seat.seatCode
            ? studentBySeat.get(seat.seatCode.trim().toLowerCase())
            : undefined;
          return (
            <li
              key={seat.seatId}
              style={{
                gridRow: seat.rowNumber - firstRow + 1,
                gridColumn: seat.columnNumber - firstColumn + 1,
              }}
            >
              <CandidateSeat
                roomId={roomId}
                seatCode={
                  seat.seatCode ?? `${seat.rowNumber}-${seat.columnNumber}`
                }
                student={student}
                alert={student ? alerts.get(student.studentId) : undefined}
                unavailable={!seat.isAvailable}
              />
            </li>
          );
        })}
      </ul>
      <ul
        aria-label="Seating map legend"
        className="mt-4 flex flex-wrap gap-4 text-sm text-muted-foreground"
      >
        <li className="flex items-center gap-2">
          <span className="size-3 rounded border border-destructive bg-destructive/10" aria-hidden />
          Violation reported or invalidated
        </li>
        <li className="flex items-center gap-2">
          <span
            className="size-3 rounded border border-success-border bg-success"
            aria-hidden
          />
          Online
        </li>
        <li className="flex items-center gap-2">
          <span
            className="size-3 rounded border border-warning-foreground bg-warning"
            aria-hidden
          />
          Offline or attention needed
        </li>
        <li className="flex items-center gap-2">
          <span
            className="size-3 rounded border border-border bg-background"
            aria-hidden
          />
          Free
        </li>
        <li className="flex items-center gap-2">
          <span
            className="size-3 rounded border border-dashed border-border bg-muted"
            aria-hidden
          />
          Not usable
        </li>
      </ul>
    </div>
  );
}

function CandidateSeat({
  roomId,
  seatCode,
  student,
  unavailable = false,
  alert,
}: {
  roomId: string;
  seatCode: string;
  student?: MonitoringStudent;
  unavailable?: boolean;
  alert?: CandidateAlert;
}) {
  const connection = candidateConnection(student);
  const cameraIssue = Boolean(student?.attemptId) && /off|denied|unavailable|blocked|failed/i.test(
    student?.cameraStatus ?? "",
  );
  const stateClass = unavailable
    ? "border-dashed border-border bg-muted text-muted-foreground"
    : monitoringStudentColor(student, alert);

  return (
    <article
      className={`flex min-h-32 flex-col rounded-xl border p-3 ${stateClass}`}
    >
      <div className="flex items-start justify-between gap-2">
        <strong className="font-mono text-sm">Seat {seatCode}</strong>
        {student ? (
          <span className="text-xs font-semibold">
            {connection.label}
          </span>
        ) : null}
      </div>
      {unavailable ? (
        <p className="mt-auto text-sm">Not usable</p>
      ) : student ? (
        <>
          <div className="mt-3 flex items-center gap-3">
            <StudentPortrait compact studentId={student.studentId} name={student.studentName} />
            <div className="min-w-0"><p className="font-semibold wrap-anywhere">{student.studentName ?? "Unknown student"}</p>
            <p className="mt-1 text-xs">{student.studentCode ?? student.studentId}</p></div>
          </div>
          <CandidateAlertLabel alert={alert} />
          <p className="mt-2 text-xs font-semibold">
            {student.answeredQuestionCount}/{student.totalQuestionCount}{" "}
            answered
            {cameraIssue ? " · Camera issue" : ""}
          </p>
          {student.attemptId ? (
            <div className="mt-auto flex flex-wrap gap-2 pt-3">
              <MonitoringActions roomId={roomId} attemptId={student.attemptId} studentName={student.studentName ?? "This candidate"} />
            </div>
          ) : (
            <span className="mt-auto pt-2 text-xs">Attempt not started</span>
          )}
        </>
      ) : (
        <p className="mt-auto text-sm text-muted-foreground">Free</p>
      )}
    </article>
  );
}

function MonitoringActions({ roomId, attemptId, studentName }: { roomId: string; attemptId: string; studentName: string }) {
  return (
    <>
      <ReportIncidentButton iconOnly framed attemptId={attemptId} studentName={studentName} />
      <ExtendTimeDialog iconOnly attemptId={attemptId} studentName={studentName} />
      <Tooltip.Provider delayDuration={150}>
        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <Button size="icon" variant="outline" asChild>
              <Link to={`/examiner/monitoring/${roomId}/candidates/${attemptId}`} aria-label={`View attempt for ${studentName}`}>
                <Eye aria-hidden className="size-3.5" />
              </Link>
            </Button>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content side="top" sideOffset={6} className="z-50 max-w-64 rounded-md bg-foreground px-3 py-2 text-sm text-background shadow-md">
              View attempt and activity logs for {studentName}.
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
      </Tooltip.Provider>
    </>
  );
}

function monitoringStudentColor(student?: MonitoringStudent, alert?: CandidateAlert) {
  if (alert?.tone !== "neutral" && alert?.className) return alert.className;
  const connection = candidateConnection(student);
  const cameraIssue = Boolean(student?.attemptId) && /off|denied|unavailable|blocked|failed/i.test(student?.cameraStatus ?? "");
  if (student && connection.kind === "online" && !cameraIssue) return "border-success-border bg-success text-success-foreground";
  if (student && connection.kind !== "inactive") return "border-warning-foreground bg-warning text-warning-foreground";
  return "border-border bg-background";
}
