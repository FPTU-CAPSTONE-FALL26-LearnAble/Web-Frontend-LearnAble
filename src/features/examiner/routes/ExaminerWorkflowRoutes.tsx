import { useEffect, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getReportableShifts } from "@/features/examiner/reports/reportableShifts";
import { ReportCharts } from "@/features/examiner/reports/ReportCharts";
import {
  CheckCircle2,
  Download,
  Search,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import {
  getExamEnrollments,
  getExamSchedules,
  updateExamEnrollment,
} from "@/api/exams";
import {
  downloadExamReport,
  getAttemptActivities,
  getAttemptIntegrity,
  getExamReportIncidents,
  getExamReportOverview,
  getExamReportStudents,
  getIntegrityReviews,
  getScheduleIntegrityReviews,
  resolveAttemptIntegrity,
} from "@/api/examOperations";
import { Badge } from "@/shared/ui/primitives/badge";
import { Button } from "@/shared/ui/primitives/button";
import { Card, CardContent } from "@/shared/ui/primitives/card";
import { Input } from "@/shared/ui/primitives/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/primitives/select";
import { Textarea } from "@/shared/ui/primitives/textarea";
import { toast } from "@/shared/ui/primitives/toast";
export { GradeReleaseRoute } from "./GradeReleaseRoute";

function IntegrityWorkspace() {
  const client = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const scheduleId = searchParams.get("scheduleId")?.trim() ?? "";
  const incidentsOnly = searchParams.get("incident") === "ongoing";
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [selectedAttempt, setSelectedAttempt] = useState("");
  const [decision, setDecision] = useState("Dismissed");
  const [reason, setReason] = useState("");
  const reviews = useQuery({
    queryKey: [
      "examiner",
      "integrity-reviews",
      scheduleId,
      incidentsOnly,
      status,
      search,
      page,
    ],
    queryFn: () => {
      const filters = {
        StudentKeyword: search || undefined,
        IncidentStatus: incidentsOnly ? "Ongoing" : undefined,
        Status: status === "all" ? undefined : status,
        Page: page,
        PageSize: 20,
        Sort: "FlaggedDesc",
      };
      return scheduleId
        ? getScheduleIntegrityReviews(scheduleId, filters)
        : getIntegrityReviews(filters);
    },
  });
  const detail = useQuery({
    queryKey: ["examiner", "integrity", selectedAttempt],
    queryFn: () => getAttemptIntegrity(selectedAttempt),
    enabled: Boolean(selectedAttempt),
  });
  const activities = useQuery({
    queryKey: ["examiner", "activities", selectedAttempt],
    queryFn: () => getAttemptActivities(selectedAttempt),
    enabled: Boolean(selectedAttempt),
  });
  const resolve = useMutation({
    mutationFn: () =>
      resolveAttemptIntegrity(selectedAttempt, detail.data!.revision, {
        decision,
        reason: reason.trim(),
      }),
    onSuccess: async () => {
      toast({
        title: "Integrity decision saved",
        description: "The review and its audit history were updated.",
      });
      setReason("");
      await Promise.all([
        client.invalidateQueries({ queryKey: ["candidate-alerts"] }),
        client.invalidateQueries({
          queryKey: ["examiner", "integrity-reviews"],
        }),
        client.invalidateQueries({
          queryKey: ["examiner", "integrity", selectedAttempt],
        }),
      ]);
    },
    onError: () =>
      toast({
        title: "Decision not saved",
        description: "The review may have changed. Refresh it and try again.",
      }),
  });
  return (
    <main className="space-y-6">
      <header className="border-b border-border pb-5">
        <h1 className="text-3xl font-extrabold tracking-tight">
          Integrity review
        </h1>
        <p className="mt-2 text-muted-foreground">
          Review reports, ongoing signal incidents, and candidate activity.
        </p>
      </header>
      {scheduleId ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-secondary/50 p-4"
        >
          <p className="text-sm font-semibold">
            Showing integrity reviews for the selected exam schedule.
          </p>
          <Button variant="outline" asChild>
            <Link to={incidentsOnly ? "/examiner/reviews?incident=ongoing" : "/examiner/reviews"}>
              Show all schedules
            </Link>
          </Button>
        </div>
      ) : null}
      <div className="flex flex-wrap items-end gap-4">
        <label htmlFor="integrity-student-search" className="block min-w-60 flex-1 space-y-2 font-semibold">
          Search students
          <span className="relative block">
            <Search
              className="absolute left-3 top-3 size-5 text-muted-foreground"
              aria-hidden
            />
            <Input
              id="integrity-student-search"
              className="pl-10"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
                setSelectedAttempt("");
              }}
              placeholder="Student name or code"
            />
          </span>
        </label>
        <div className="block min-w-48 space-y-2 font-semibold">
          <span>Review status</span>
          <Select value={status} onValueChange={(value) => {
            setStatus(value);
            setPage(1);
            setSelectedAttempt("");
          }}>
            <SelectTrigger aria-label="Review status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="PendingReview">Pending review</SelectItem>
              <SelectItem value="Dismissed">Dismissed</SelectItem>
              <SelectItem value="Invalidated">Invalidated</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Incident filter">
        <Button
          variant={incidentsOnly ? "outline" : "default"}
          aria-pressed={!incidentsOnly}
          onClick={() => {
            const next = new URLSearchParams(searchParams);
            next.delete("incident");
            setSearchParams(next);
            setPage(1);
            setSelectedAttempt("");
          }}
        >
          All reviews
        </Button>
        <Button
          variant={incidentsOnly ? "default" : "outline"}
          aria-pressed={incidentsOnly}
          onClick={() => {
            const next = new URLSearchParams(searchParams);
            next.set("incident", "ongoing");
            setSearchParams(next);
            setPage(1);
            setSelectedAttempt("");
          }}
        >
          Ongoing signal incidents
        </Button>
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(320px,0.85fr)_minmax(0,1.4fr)]">
        <section
          className="overflow-hidden rounded-xl border border-border"
          aria-label="Integrity review queue"
        >
          <header className="border-b border-border p-5">
            <h2 className="text-xl font-bold">Review queue</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {reviews.data?.totalCount ?? 0} attempts
            </p>
          </header>
          {reviews.isPending ? (
            <p role="status" className="p-6">
              Loading reviews…
            </p>
          ) : reviews.error ? (
            <div role="alert" className="p-6 text-destructive">
              Reviews could not be loaded.{" "}
              <Button variant="outline" onClick={() => reviews.refetch()}>
                Retry
              </Button>
            </div>
          ) : reviews.data?.items.length ? (
            <div className="divide-y divide-border">
              {reviews.data.items.map((review) => (
                <button
                  type="button"
                  key={review.attemptId}
                  onClick={() => setSelectedAttempt(review.attemptId)}
                  className={`min-h-20 w-full px-5 py-4 text-left focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring ${selectedAttempt === review.attemptId ? "bg-accent" : "hover:bg-accent"}`}
                >
                  <span className="flex items-start justify-between gap-3">
                    <span>
                      <strong className="block">
                        {review.studentName ?? "Unknown student"}
                      </strong>
                      <span className="font-mono text-sm text-muted-foreground">
                        {review.userCode ?? review.studentId}
                      </span>
                    </span>
                    <Badge variant="outline">
                      {review.status ?? "Pending"}
                    </Badge>
                  </span>
                  <span className="mt-2 block text-sm text-muted-foreground">
                    {review.latestReason ?? "No reason supplied"} ·{" "}
                    {review.reportCount} reports
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="p-10 text-center text-muted-foreground">
              {incidentsOnly ? "No ongoing signal incidents." : "No matching integrity reviews."}
            </p>
          )}
          {reviews.data && reviews.data.totalPages > 1 ? (
            <div className="flex items-center justify-between gap-2 border-t border-border p-4">
              <Button variant="outline" disabled={!reviews.data.hasPreviousPage} onClick={() => { setPage((current) => current - 1); setSelectedAttempt(""); }}>Previous</Button>
              <span className="text-sm">Page {reviews.data.pageNumber} of {reviews.data.totalPages}</span>
              <Button variant="outline" disabled={!reviews.data.hasNextPage} onClick={() => { setPage((current) => current + 1); setSelectedAttempt(""); }}>Next</Button>
            </div>
          ) : null}
        </section>
        <section
          className="rounded-xl border border-border p-5"
          aria-label="Integrity review details"
        >
          {!selectedAttempt ? (
            <div className="py-16 text-center">
              <ShieldCheck
                className="mx-auto size-10 text-primary"
                aria-hidden
              />
              <h2 className="mt-4 text-xl font-bold">Select an attempt</h2>
              <p className="mt-2 text-muted-foreground">
                Its evidence and activity timeline will appear here.
              </p>
            </div>
          ) : detail.isPending ? (
            <p role="status">Loading synchronized evidence…</p>
          ) : detail.error ? (
            <p role="alert" className="text-destructive">
              The attempt review could not be loaded.
            </p>
          ) : detail.data ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold">Attempt evidence</h2>
                  <p className="font-mono text-sm text-muted-foreground">
                    {selectedAttempt}
                  </p>
                </div>
                <Badge variant="outline">
                  {detail.data.status ?? "Pending"}
                </Badge>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-secondary p-4">
                  <span className="text-sm text-muted-foreground">Reports</span>
                  <strong className="mt-1 block text-2xl">
                    {detail.data.events.totalCount}
                  </strong>
                </div>
                <div className="rounded-xl bg-secondary p-4">
                  <span className="text-sm text-muted-foreground">
                    Signal incidents
                  </span>
                  <strong className="mt-1 block text-2xl">
                    {detail.data.signalIncidents.length}
                  </strong>
                </div>
                <div className="rounded-xl bg-secondary p-4">
                  <span className="text-sm text-muted-foreground">
                    Activities
                  </span>
                  <strong className="mt-1 block text-2xl">
                    {activities.isPending ? "…" : activities.error ? "—" : activities.data?.events.totalCount ?? 0}
                  </strong>
                </div>
              </div>
              {activities.error ? (
                <p role="alert" className="text-sm text-destructive">
                  Candidate activity could not be loaded. <Button variant="outline" onClick={() => activities.refetch()}>Retry</Button>
                </p>
              ) : null}
              <div>
                <h3 className="font-bold">Evidence timeline</h3>
                <ol className="mt-3 space-y-3">
                  {[
                    ...detail.data.events.items.map((event) => ({
                      id: event.eventId,
                      at: event.createdAt,
                      title:
                        event.eventType ??
                        event.reportKind ??
                        "Integrity event",
                      text:
                        event.reason ??
                        event.reasonCode ??
                        event.source ??
                        "No details",
                    })),
                    ...(activities.data?.events.items ?? []).map((event) => ({
                      id: event.activityId,
                      at: event.occurredAt,
                      title: event.eventType ?? "Activity",
                      text: `Sequence ${event.sequenceNumber}`,
                    })),
                  ]
                    .sort((a, b) => b.at.localeCompare(a.at))
                    .slice(0, 30)
                    .map((event) => (
                      <li
                        key={event.id}
                        className="rounded-xl border border-border p-4"
                      >
                        <div className="flex flex-wrap justify-between gap-2">
                          <strong>{event.title}</strong>
                          <time className="text-sm text-muted-foreground">
                            {new Date(event.at).toLocaleString()}
                          </time>
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {event.text}
                        </p>
                      </li>
                    ))}
                </ol>
              </div>
              {detail.data.status === "PendingReview" ? <div className="grid gap-4 border-t border-border pt-5 sm:grid-cols-[200px_minmax(0,1fr)]">
                <div className="space-y-2 font-semibold">
                  <span>Decision</span>
                  <Select value={decision} onValueChange={setDecision}>
                    <SelectTrigger aria-label="Integrity decision">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Dismissed">Dismiss flag</SelectItem>
                      <SelectItem value="Invalidated">
                        Invalidate attempt
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <label
                  htmlFor="integrity-decision-reason"
                  className="space-y-2 font-semibold"
                >
                  Decision reason
                  <Textarea
                    id="integrity-decision-reason"
                    value={reason}
                    maxLength={2000}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder="Record the evidence behind this decision"
                  />
                </label>
              </div> : null}
              {detail.data.status === "PendingReview" ? <Button
                disabled={!reason.trim() || resolve.isPending}
                onClick={() => resolve.mutate()}
              >
                {resolve.isPending ? "Saving…" : "Save decision"}
              </Button> : null}
            </div>
          ) : null}
        </section>
      </div>
    </main>
  );
}

export function IntegrityReviewRoute() {
  return <IntegrityWorkspace />;
}
export function FlaggedSessionsRoute() {
  const [searchParams] = useSearchParams();
  const next = new URLSearchParams(searchParams);
  next.set("incident", "ongoing");
  return <Navigate to={`/examiner/reviews?${next.toString()}`} replace />;
}

export function ExamReportsRoute() {
  const [selectedReportId, setSelectedReportId] = useState("");
  const [search, setSearch] = useState("");
  const [studentPage, setStudentPage] = useState(1);
  const [incidentPage, setIncidentPage] = useState(1);
  const [isExporting, setIsExporting] = useState(false);
  const reportShifts = useQuery({
    queryKey: ["examiner", "reportable-shifts"],
    queryFn: getReportableShifts,
    staleTime: 60_000,
  });
  const selectedShift = reportShifts.data?.find((shift) => shift.id === selectedReportId);
  const examSubjectId = selectedShift?.examSubjectId ?? "";
  const shiftId = selectedShift?.shiftId ?? "";
  useEffect(() => {
    if (reportShifts.data?.length && !reportShifts.data.some((shift) => shift.id === selectedReportId)) {
      setSelectedReportId(reportShifts.data[0].id);
    }
  }, [selectedReportId, reportShifts.data]);
  const overview = useQuery({
    queryKey: ["examiner", "report", examSubjectId, shiftId],
    queryFn: () => getExamReportOverview(examSubjectId, { ShiftId: shiftId }),
    enabled: Boolean(selectedShift),
  });
  const students = useQuery({
    queryKey: ["examiner", "report-students", examSubjectId, shiftId, search, studentPage],
    queryFn: () =>
      getExamReportStudents(examSubjectId, {
        ShiftId: shiftId,
        StudentKeyword: search || undefined,
        Page: studentPage,
        PageSize: 20,
      }),
    enabled: Boolean(selectedShift),
  });
  const incidents = useQuery({
    queryKey: ["examiner", "report-incidents", examSubjectId, shiftId, search, incidentPage],
    queryFn: () =>
      getExamReportIncidents(examSubjectId, {
        ShiftId: shiftId,
        StudentKeyword: search || undefined,
        Page: incidentPage,
        PageSize: 20,
      }),
    enabled: Boolean(selectedShift),
  });
  const exportReport = async () => {
    if (!selectedShift) return;
    setIsExporting(true);
    try {
      const result = await downloadExamReport(examSubjectId, selectedShift.shiftId);
      const url = URL.createObjectURL(result.blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = result.fileName ?? "exam-report.xlsx";
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      toast({ title: "Export failed", description: "The Excel report could not be downloaded. Please try again." });
    } finally {
      setIsExporting(false);
    }
  };
  const summary = overview.data?.summary;
  return (
    <main className="space-y-6">
      <header className="border-b border-border pb-5">
        <h1 className="text-3xl font-extrabold tracking-tight text-primary">Exam reports</h1>
      </header>
      <section className="grid gap-4 rounded-xl border border-border bg-card p-5 lg:grid-cols-[minmax(280px,1fr)_minmax(220px,1fr)_auto] lg:items-end">
        <div className="space-y-2 font-semibold">
          <span>Graded shift</span>
          <Select value={selectedReportId} onValueChange={(value) => { setSelectedReportId(value); setStudentPage(1); setIncidentPage(1); setSearch(""); }}>
            <SelectTrigger aria-label="Graded shift" size="exam" className="w-full">
              <SelectValue placeholder="Select a graded shift" />
            </SelectTrigger>
            <SelectContent>
              {reportShifts.data?.map((shift) => (
                <SelectItem key={shift.id} value={shift.id}>
                  {shift.examName} · {new Date(shift.startsAt).toLocaleString("en-GB", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "medium", timeStyle: "short" })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <label
          htmlFor="report-student-search"
          className="space-y-2 font-semibold"
        >
          Find a student
          <Input
            id="report-student-search"
            value={search}
            onChange={(event) => { setSearch(event.target.value); setStudentPage(1); setIncidentPage(1); }}
            placeholder="Name or student code"
          />
        </label>
        <Button size="exam" disabled={!selectedShift || overview.isPending || overview.isError || isExporting} onClick={() => void exportReport()}>
          <Download aria-hidden />
          {isExporting ? "Preparing Excel…" : "Export XLSX"}
        </Button>
      </section>
      {reportShifts.isPending ? (
        <Card>
          <CardContent>
            <p role="status" className="py-12 text-center">Checking graded shifts…</p>
          </CardContent>
        </Card>
      ) : reportShifts.isError ? (
        <Card>
          <CardContent>
            <div role="alert" className="flex flex-col items-center gap-4 py-12 text-center">
              <p>Graded shifts could not be loaded.</p>
              <Button variant="outline" size="exam" onClick={() => void reportShifts.refetch()}>Try again</Button>
            </div>
          </CardContent>
        </Card>
      ) : !reportShifts.data?.length ? (
        <Card>
          <CardContent>
            <div className="py-12 text-center">
              <h2 className="text-xl font-bold">No graded shifts yet</h2>
              <p className="mt-2 text-muted-foreground">Reports appear after a shift is closed and its submitted work is fully graded and reviewed.</p>
            </div>
          </CardContent>
        </Card>
      ) : !selectedShift ? (
        <Card className="shadow-none">
          <CardContent>
            <p role="status" className="py-12 text-center">Opening report…</p>
          </CardContent>
        </Card>
      ) : overview.isPending || students.isPending || incidents.isPending ? (
        <p role="status" className="rounded-xl border border-border p-6">
          Generating report…
        </p>
      ) : overview.error || students.error || incidents.error ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive p-6 text-destructive"
        >
          The report could not be generated.
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">{selectedShift?.examName}</h2>
              <p className="text-sm text-muted-foreground">{selectedShift?.rooms} {selectedShift?.rooms === 1 ? "room" : "rooms"} · {overview.data?.metadata.releaseStatus === "Released" ? "Results released" : "Provisional report"}</p>
            </div>
            <span className="text-xs text-muted-foreground">Generated {overview.data?.metadata.generatedAt ? new Date(overview.data.metadata.generatedAt).toLocaleString("en-GB", { timeZone: "Asia/Ho_Chi_Minh" }) : "—"}</span>
          </div>
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {[
              ["Registered", summary?.registered],
              ["Graded", summary?.gradingComplete],
              ["Average /10", summary?.averageScore == null ? "—" : summary.averageScore.toFixed(1)],
              [
                "Pass rate",
                summary?.passRate == null
                  ? "—"
                  : `${(summary.passRate * 100).toFixed(1)}%`,
              ],
              ["Flagged", summary?.flaggedAttempts],
            ].map(([label, value]) => (
              <Card key={String(label)} className="shadow-none">
                <CardContent>
                  <span className="text-sm text-muted-foreground">{label}</span>
                  <strong className="mt-2 block text-3xl">{value ?? 0}</strong>
                </CardContent>
              </Card>
            ))}
          </section>
          {overview.data && <ReportCharts report={overview.data} />}
          <section className="overflow-x-auto rounded-xl border border-border">
            <h2 className="border-b border-border p-4 text-lg font-bold">Student results</h2>
            <table className="w-full min-w-[760px] text-left">
              <thead className="bg-secondary">
                <tr>
                  <th className="p-4">Student</th>
                  <th className="p-4">Room / seat</th>
                  <th className="p-4">Attendance</th>
                  <th className="p-4">Score</th>
                  <th className="p-4">Integrity</th>
                </tr>
              </thead>
              <tbody>
                {students.data?.students.items.map((student) => (
                  <tr
                    key={student.enrollmentId}
                    className="border-t border-border"
                  >
                    <td className="p-4">
                      <strong className="block">
                        {student.studentName ?? "Unknown"}
                      </strong>
                      <span className="font-mono text-sm text-muted-foreground">
                        {student.studentCode ?? student.studentId}
                      </span>
                    </td>
                    <td className="p-4">
                      {student.roomName ?? "—"} · {student.seatCode ?? "—"}
                    </td>
                    <td className="p-4">
                      {student.attendanceStatus ?? "Unknown"}
                    </td>
                    <td className="p-4">
                      {student.totalScore == null
                        ? "Not graded"
                        : `${student.totalScore}/${student.maxScore ?? "—"}`}
                    </td>
                    <td className="p-4">
                      <Badge variant="outline">
                        {student.integrityStatus ?? "Clear"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!students.data?.students.items.length && <p className="p-5 text-sm text-muted-foreground">No students match this search.</p>}
            {(students.data?.students.totalPages ?? 1) > 1 && (
              <div className="flex items-center justify-between gap-3 border-t border-border p-4 text-sm">
                <span>Page {studentPage} of {students.data?.students.totalPages}</span>
                <div className="flex gap-2">
                  <Button variant="outline" size="exam" disabled={studentPage === 1} onClick={() => setStudentPage((page) => page - 1)}>Previous</Button>
                  <Button variant="outline" size="exam" disabled={studentPage >= (students.data?.students.totalPages ?? 1)} onClick={() => setStudentPage((page) => page + 1)}>Next</Button>
                </div>
              </div>
            )}
          </section>
          <section className="rounded-xl border border-border">
            <header className="border-b border-border p-5">
              <h2 className="text-xl font-bold">Integrity incidents</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {incidents.data?.incidents.totalCount ?? 0} recorded events
              </p>
            </header>
            <div className="divide-y divide-border">
              {incidents.data?.incidents.items.map((incident) => (
                <article
                  className="grid gap-2 p-4 md:grid-cols-[minmax(180px,1fr)_minmax(220px,2fr)_auto]"
                  key={incident.eventId}
                >
                  <div>
                    <strong>{incident.studentName ?? "Unknown student"}</strong>
                    <p className="font-mono text-sm text-muted-foreground">
                      {incident.studentCode ?? incident.attemptId}
                    </p>
                  </div>
                  <div>
                    <p>
                      {incident.reason ??
                        incident.reasonCode ??
                        incident.reportKind ??
                        "No description"}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {incident.source ?? "Unknown source"} ·{" "}
                      {incident.roomName ?? "Unknown room"}
                    </p>
                  </div>
                  <time className="text-sm text-muted-foreground">
                    {new Date(incident.createdAt).toLocaleString()}
                  </time>
                </article>
              ))}
              {!incidents.data?.incidents.items.length && <p className="p-4 text-sm text-muted-foreground">No incidents recorded for this shift.</p>}
            </div>
            {(incidents.data?.incidents.totalPages ?? 1) > 1 && (
              <div className="flex items-center justify-between gap-3 border-t border-border p-4 text-sm">
                <span>Page {incidentPage} of {incidents.data?.incidents.totalPages}</span>
                <div className="flex gap-2">
                  <Button variant="outline" size="exam" disabled={incidentPage === 1} onClick={() => setIncidentPage((page) => page - 1)}>Previous</Button>
                  <Button variant="outline" size="exam" disabled={incidentPage >= (incidents.data?.incidents.totalPages ?? 1)} onClick={() => setIncidentPage((page) => page + 1)}>Next</Button>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}

type Enrollment = Awaited<ReturnType<typeof getExamEnrollments>>[number];

function AccommodationRow({
  scheduleId,
  enrollment,
}: {
  scheduleId: string;
  enrollment: Enrollment;
}) {
  const client = useQueryClient();
  const [minutes, setMinutes] = useState(String(enrollment.extraTimeMinutes));
  const [notes, setNotes] = useState(enrollment.accommodationNotes ?? "");
  useEffect(() => {
    setMinutes(String(enrollment.extraTimeMinutes));
    setNotes(enrollment.accommodationNotes ?? "");
  }, [enrollment.extraTimeMinutes, enrollment.accommodationNotes]);
  const save = useMutation({
    mutationFn: () =>
      updateExamEnrollment(scheduleId, enrollment.enrollmentId, {
        extraTimeMinutes: Number(minutes),
        accommodationNotes: notes.trim() || null,
      }),
    onSuccess: async () => {
      toast({
        title: "Extra time updated",
        description: `${enrollment.studentName ?? "The candidate"} now has ${minutes} additional minutes.`,
      });
      await client.invalidateQueries({
        queryKey: ["examiner", "accommodations", scheduleId],
      });
    },
    onError: () =>
      toast({
        title: "Update unsuccessful",
        description: "Check the candidate’s enrollment status and try again.",
      }),
  });
  const changed =
    Number(minutes) !== enrollment.extraTimeMinutes ||
    notes !== (enrollment.accommodationNotes ?? "");
  const validMinutes =
    minutes.trim() !== "" &&
    Number.isInteger(Number(minutes)) &&
    Number(minutes) >= 0 &&
    Number(minutes) <= 1440;
  return (
    <article className="grid gap-4 border-b border-border px-5 py-5 last:border-b-0 lg:grid-cols-[minmax(180px,1fr)_160px_minmax(220px,1.5fr)_auto] lg:items-end">
      <div>
        <p className="font-bold">{enrollment.studentName ?? "Candidate"}</p>
        <p className="mt-1 font-mono text-sm text-muted-foreground">
          {enrollment.studentId}
        </p>
        <Badge className="mt-2" variant="outline">
          {enrollment.status}
        </Badge>
      </div>
      <label
        htmlFor={`extra-minutes-${enrollment.enrollmentId}`}
        className="space-y-2 text-sm font-semibold"
      >
        Extra minutes
        <Input
          id={`extra-minutes-${enrollment.enrollmentId}`}
          min={0}
          max={1440}
          step={1}
          type="number"
          value={minutes}
          onChange={(event) => setMinutes(event.target.value)}
        />
        {!validMinutes ? (
          <span className="block text-xs text-destructive">
            Enter a whole number from 0 to 1440.
          </span>
        ) : null}
      </label>
      <label
        htmlFor={`accommodation-notes-${enrollment.enrollmentId}`}
        className="space-y-2 text-sm font-semibold"
      >
        Accommodation notes
        <Textarea
          id={`accommodation-notes-${enrollment.enrollmentId}`}
          className="min-h-11 resize-y"
          rows={1}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Reason or approved accommodation"
        />
      </label>
      <Button
        disabled={!changed || !validMinutes || save.isPending}
        onClick={() => save.mutate()}
      >
        {save.isPending ? "Saving…" : "Save"}
      </Button>
    </article>
  );
}

export function AccommodationsRoute() {
  const [scheduleId, setScheduleId] = useState("");
  const [query, setQuery] = useState("");
  const schedules = useQuery({
    queryKey: ["examiner", "accommodation-schedules"],
    queryFn: () => getExamSchedules({ PageSize: 100 }),
  });
  const enrollments = useQuery({
    queryKey: ["examiner", "accommodations", scheduleId],
    queryFn: () => getExamEnrollments(scheduleId),
    enabled: Boolean(scheduleId),
  });
  const rows = (enrollments.data ?? []).filter((item) =>
    `${item.studentName ?? ""} ${item.studentId}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  return (
    <main className="space-y-6">
      <header className="border-b border-border pb-5">
        <h1 className="text-3xl font-extrabold tracking-tight">
          Extra time assignments
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          Set approved additional time for candidates already enrolled in an
          exam schedule.
        </p>
      </header>
      <section className="grid gap-4 rounded-xl border border-border p-5 lg:grid-cols-[minmax(260px,420px)_minmax(240px,1fr)]">
        <div className="space-y-2 text-sm font-semibold">
          <span>Exam schedule</span>
          <Select value={scheduleId} onValueChange={setScheduleId}>
            <SelectTrigger aria-label="Exam schedule">
              <SelectValue placeholder="Select an exam schedule" />
            </SelectTrigger>
            <SelectContent>
              {schedules.data?.items.map((schedule) => (
                <SelectItem
                  key={schedule.examScheduleId}
                  value={schedule.examScheduleId}
                >
                  {schedule.examName ?? "Unnamed exam"} ·{" "}
                  {new Date(schedule.startsAt).toLocaleDateString()}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <label
          htmlFor="accommodation-search"
          className="space-y-2 text-sm font-semibold"
        >
          Search candidates
          <span className="relative block">
            <Search
              className="absolute left-3 top-3 size-5 text-muted-foreground"
              aria-hidden
            />
            <Input
              id="accommodation-search"
              className="pl-10"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by name or student ID"
            />
          </span>
        </label>
      </section>
      {!scheduleId ? (
        <Card className="shadow-none">
          <CardContent className="py-14 text-center">
            <UsersRound className="mx-auto size-10 text-primary" aria-hidden />
            <h2 className="mt-4 text-xl font-bold">Select an exam schedule</h2>
            <p className="mt-2 text-muted-foreground">
              Candidate accommodations are managed within each schedule.
            </p>
          </CardContent>
        </Card>
      ) : enrollments.isPending ? (
        <p role="status" className="rounded-xl border border-border p-6">
          Loading candidates…
        </p>
      ) : enrollments.error ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive p-6 text-destructive"
        >
          <p className="font-bold">We couldn’t load the enrolled candidates.</p>
          <Button
            className="mt-4"
            variant="outline"
            onClick={() => enrollments.refetch()}
          >
            Try again
          </Button>
        </div>
      ) : (
        <section className="overflow-hidden rounded-xl border border-border">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-5">
            <div>
              <h2 className="text-xl font-bold">Candidate accommodations</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {rows.length} candidates shown
              </p>
            </div>
            <span className="flex items-center gap-2 text-sm font-semibold">
              <CheckCircle2
                className="size-5 text-success-foreground"
                aria-hidden
              />
              Changes are saved per candidate
            </span>
          </header>
          {rows.map((enrollment) => (
            <AccommodationRow
              key={enrollment.enrollmentId}
              scheduleId={scheduleId}
              enrollment={enrollment}
            />
          ))}
          {rows.length === 0 ? (
            <p className="p-12 text-center text-muted-foreground">
              No candidates match this search.
            </p>
          ) : null}
        </section>
      )}
    </main>
  );
}
