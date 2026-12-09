import { useListPagination } from "@/components/workbench/useListPagination";
import { ReportIncidentButton } from "@/features/shared/integrity/ReportIncidentButton";
import { readEvidence, readableEvidenceReason } from "@/features/shared/integrity/evidenceReference";
import { ChoiceSelect } from "@/components/workbench/Fields";
import { useEffect, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDebouncedSearch } from "@/lib/useDebouncedSearch";
import { getReportableShifts } from "@/features/examiner/reports/reportableShifts";
import { fetchAllPages } from "@/api/pagination";
import { ReportShiftPicker } from "@/features/examiner/reports/ReportShiftPicker";
import { ReportSummary } from "@/features/examiner/reports/ReportSummary";
import { ReportCharts } from "@/features/examiner/reports/ReportCharts";
import {
  Activity,
  BarChart3,
  RefreshCw,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  FileText,
  ListFilter,
  Radio,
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
  getAttemptActivities,
  getAttemptIntegrity,
  getExamReportIncidents,
  getExamReportOverview,
  getExamReportStudents,
  getIntegrityReviews,
  getScheduleIntegrityReviews,
  resolveAttemptIntegrity,
} from "@/api/examOperations";
import { ApiFailure } from "@/api/client";
import { describeError } from "@/app/providers";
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
import { AttemptRecordingsPanel } from "../components/AttemptRecordingsPanel";
export { GradeReleaseRoute } from "./GradeReleaseRoute";

function integrityLabel(value: string | null | undefined) {
  if (!value) return "Pending review";
  return value
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .replace(/^./, (letter) => letter.toUpperCase());
}

function IntegrityStatus({ value }: { value: string | null | undefined }) {
  const tone =
    value === "Dismissed"
      ? "bg-success text-success-foreground"
      : value === "Invalidated"
        ? "bg-destructive/10 text-destructive"
        : "bg-warning text-warning-foreground";
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold ${tone}`}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {integrityLabel(value)}
    </span>
  );
}

function integrityTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      }).format(date);
}

const REVIEW_STATUSES = ["PendingReview", "Dismissed", "Invalidated"];

function IntegrityWorkspace() {
  const client = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const scheduleId = searchParams.get("scheduleId")?.trim() ?? "";
  const incidentsOnly = searchParams.get("incident") === "ongoing";
  // Flagged Sessions opens this list on the reviews still waiting for a decision (?status=PendingReview).
  const [status, setStatus] = useState(() => {
    const requested = searchParams.get("status");
    return requested && REVIEW_STATUSES.includes(requested) ? requested : "all";
  });
  const [page, setPage] = useState(1);
  const [selectedAttempt, setSelectedAttempt] = useState("");
  const { query, setQuery, search, searchNow } = useDebouncedSearch(() => {
    setPage(1);
    setSelectedAttempt("");
  });
  const [evidenceFilter, setEvidenceFilter] = useState("all");
  const [evidenceLimit, setEvidenceLimit] = useState(30);
  useEffect(() => setEvidenceLimit(30), [selectedAttempt, evidenceFilter]);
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
    placeholderData: keepPreviousData,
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
  const decisionError = (error: unknown) => {
    if (error instanceof ApiFailure) {
      if (error.serverMessage) return error.serverMessage;
      if (error.detail.kind === "server") {
        const message = error.detail.errors?.filter(Boolean).join("; ") || error.detail.message;
        if (message) return message;
        if ([409, 412, 428].includes(error.detail.status)) return "The review has changed or its revision was not accepted. Refresh the review, check the latest evidence, then save again.";
        return `The server rejected the decision (HTTP ${error.detail.status}). Refresh the review and try again.`;
      }
      if (error.detail.kind === "parse") return "The server response could not be read. Refresh the review to check whether your decision was saved.";
    }
    return describeError(error);
  };
  const resolve = useMutation({
    mutationFn: (submission: { attemptId: string; revision: string; decision: string; reason: string }) =>
      resolveAttemptIntegrity(submission.attemptId, submission.revision, {
        decision: submission.decision,
        reason: submission.reason,
      }),
    onSuccess: async (updated, submission) => {
      client.setQueryData(["examiner", "integrity", submission.attemptId], updated);
      client.setQueriesData<Awaited<ReturnType<typeof getIntegrityReviews>>>(
        { queryKey: ["examiner", "integrity-reviews"] },
        (cached) => cached ? { ...cached, items: cached.items.map((row) => row.attemptId === submission.attemptId ? { ...row, status: updated.status, revision: updated.revision } : row) } : cached,
      );
      toast({
        title: "Integrity decision saved",
        description: "The review and its audit history were updated.",
      });
      if (selectedAttempt === submission.attemptId) setReason("");
      await Promise.all([
        client.invalidateQueries({ queryKey: ["candidate-alerts"] }),
        client.invalidateQueries({ queryKey: ["examiner", "integrity-reviews"] }),
      ]);
    },
    onError: (error) => toast({
      title: "Could not confirm decision",
      description: decisionError(error),
      variant: "error",
    }),
  });
  const selectedReview = reviews.data?.items.find(
    (review) => review.attemptId === selectedAttempt,
  );
  const timeline = [
    ...(detail.data?.events.items ?? []).map((event) => ({
      id: event.eventId,
      at: event.createdAt,
      kind: "reports",
      reportKind: event.reportKind,
      offset: event.attemptOffsetMs,
      sequence: 0,
      title: event.eventType ?? event.reportKind ?? "Integrity event",
      text: readableEvidenceReason(event.reason) ?? event.reasonCode ?? event.source ?? "No details",
    })),
    ...(activities.data?.events.items ?? []).map((event) => ({
      id: event.activityId,
      at: event.occurredAt,
      kind: "activities",
      reportKind: detail.data?.events.items.filter(item => { const ref = readEvidence(item.reason); return ref?.type === "activity" && ref.id === event.activityId; }).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.reportKind,
      offset: event.attemptOffsetMs,
      sequence: event.sequenceNumber,
      title: event.eventType ?? "Activity",
      text: `Sequence ${event.sequenceNumber}`,
    })),
  ]
    .filter(
      (event) => evidenceFilter === "all" || (evidenceFilter === "marked" ? Boolean(event.reportKind) : event.kind === evidenceFilter),
    )
    .sort((a, b) => b.at.localeCompare(a.at));
  return (
    <main className="space-y-5">
      <header className="flex items-start gap-3 border-b border-border pb-5">
        <ShieldCheck
          className="mt-1 size-7 shrink-0 text-primary"
          aria-hidden
        />
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-primary">
            Integrity review
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Review candidate reports and evidence, then record your decision.
          </p>
        </div>
      </header>
      <section
        aria-label="Review filters"
        className="space-y-4 rounded-xl border border-border bg-card p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <h2 className="flex items-center gap-2 text-sm font-bold text-primary">
            <ListFilter className="size-4" aria-hidden />
            Review filters
          </h2>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="flex items-center gap-2 text-muted-foreground">
              <CalendarDays className="size-4" aria-hidden />
              {scheduleId ? "Selected exam schedule" : "All exam schedules"}
            </span>
            {scheduleId ? (
              <Button variant="outline" size="exam-compact" asChild>
                <Link
                  to={
                    incidentsOnly
                      ? "/examiner/reviews?incident=ongoing"
                      : "/examiner/reviews"
                  }
                >
                  Show all schedules
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
        <div className="grid items-end gap-3 lg:grid-cols-[minmax(0,1fr)_auto_auto]">
          <label
            htmlFor="integrity-student-search"
            className="min-w-0 space-y-1.5 text-sm font-semibold"
          >
            <span className="flex items-center gap-2">
              <Search className="size-4 text-primary" aria-hidden />
              Search students
            </span>
            <Input
              size="exam"
              id="integrity-student-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") searchNow();
              }}
              placeholder="Student name or code"
            />
          </label>
          <div className="space-y-1.5 text-sm font-semibold">
            <span>Review status</span>
            <Select
              value={status}
              onValueChange={(value) => {
                setStatus(value);
                setPage(1);
                setSelectedAttempt("");
              }}
            >
              <SelectTrigger size="exam" aria-label="Review status">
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
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="Incident filter"
          >
            <Button
              size="exam-compact"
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
              size="exam-compact"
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
              <Radio aria-hidden />
              Ongoing signal incidents
            </Button>
          </div>
        </div>
      </section>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(260px,0.7fr)_minmax(0,1.65fr)]">
        <section
          className="min-w-0 overflow-hidden rounded-xl border border-border bg-card"
          aria-label="Integrity review queue"
          aria-busy={reviews.isFetching}
        >
          <header className="flex items-center justify-between gap-2 border-b border-border p-4">
            <h2 className="flex items-center gap-2 text-base font-bold text-primary">
              <UsersRound className="size-4" aria-hidden />
              Review queue
            </h2>
            <span className="text-xs text-muted-foreground" role="status">
              {reviews.isFetching
                ? "Loading…"
                : `${reviews.data?.totalCount ?? 0} attempts`}
            </span>
          </header>
          {reviews.isPending ? (
            <p role="status" className="p-6 text-sm text-muted-foreground">
              Loading reviews…
            </p>
          ) : reviews.error ? (
            <div
              role="alert"
              className="space-y-3 p-4 text-sm text-destructive"
            >
              <p>Reviews could not be loaded.</p>
              <Button
                variant="outline"
                size="exam-compact"
                onClick={() => reviews.refetch()}
              >
                Retry
              </Button>
            </div>
          ) : reviews.data?.items.length ? (
            <div className="max-h-80 divide-y divide-border overflow-y-auto lg:max-h-[640px]">
              {reviews.data.items.map((review) => (
                <button
                  type="button"
                  key={review.attemptId}
                  aria-pressed={selectedAttempt === review.attemptId}
                  onClick={() => {
                    setSelectedAttempt(review.attemptId);
                    resolve.reset();
                    setReason("");
                    setDecision("Dismissed");
                  }}
                  className={`min-h-11 w-full space-y-2 p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${selectedAttempt === review.attemptId ? "bg-primary/5" : "hover:bg-accent"}`}
                >
                  <span className="flex items-start justify-between gap-2">
                    <strong className="min-w-0 break-words text-sm">
                      {review.studentName ?? "Unknown student"}
                    </strong>
                    <ChevronRight
                      className={`size-4 shrink-0 ${selectedAttempt === review.attemptId ? "text-primary" : "text-muted-foreground"}`}
                      aria-hidden
                    />
                  </span>
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">
                      {review.userCode ?? review.studentId}
                    </span>
                    <IntegrityStatus value={review.status} />
                  </span>
                  <span className="line-clamp-2 block text-sm text-muted-foreground">
                    {review.latestReason ?? "No reason supplied"}
                  </span>
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <FileText className="size-3.5" aria-hidden />
                    {review.reportCount} {review.reportCount === 1 ? "report" : "reports"}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="space-y-2 px-4 py-10 text-center">
              <ShieldCheck
                className="mx-auto size-7 text-muted-foreground"
                aria-hidden
              />
              <p className="text-sm text-muted-foreground">
                {incidentsOnly
                  ? "No ongoing signal incidents."
                  : "No matching integrity reviews."}
              </p>
            </div>
          )}
          {reviews.data && reviews.data.totalPages > 1 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border p-3">
              <Button
                size="exam-compact"
                variant="outline"
                disabled={!reviews.data.hasPreviousPage}
                onClick={() => {
                  setPage((current) => current - 1);
                  setSelectedAttempt("");
                }}
              >
                Previous
              </Button>
              <span className="text-xs">
                Page {reviews.data.pageNumber} of {reviews.data.totalPages}
              </span>
              <Button
                size="exam-compact"
                variant="outline"
                disabled={!reviews.data.hasNextPage}
                onClick={() => {
                  setPage((current) => current + 1);
                  setSelectedAttempt("");
                }}
              >
                Next
              </Button>
            </div>
          ) : null}
        </section>
        <section
          className="min-w-0 overflow-hidden rounded-xl border border-border bg-card"
          aria-label="Integrity review details"
        >
          {!selectedAttempt ? (
            <div className="px-5 py-20 text-center">
              <ShieldCheck
                className="mx-auto size-9 text-primary"
                aria-hidden
              />
              <h2 className="mt-4 text-base font-bold text-primary">
                Select an attempt
              </h2>
              <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
                Choose a student from the review queue to inspect their evidence
                and record a decision.
              </p>
            </div>
          ) : detail.isPending ? (
            <p role="status" className="p-6 text-sm text-muted-foreground">
              Loading synchronized evidence…
            </p>
          ) : detail.error ? (
            <div
              role="alert"
              className="space-y-3 p-5 text-sm text-destructive"
            >
              <p>The attempt review could not be loaded.</p>
              <Button
                size="exam-compact"
                variant="outline"
                onClick={() => detail.refetch()}
              >
                Retry evidence
              </Button>
            </div>
          ) : detail.data ? (
            <>
              <header className="space-y-3 border-b border-border p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="flex items-center gap-2 text-base font-bold text-primary">
                      <ShieldCheck className="size-4" aria-hidden />
                      Attempt evidence
                    </h2>
                    <p className="mt-2 text-lg font-bold">
                      {selectedReview?.studentName ?? "Candidate"}
                      <span className="ml-2 text-sm font-normal text-muted-foreground">
                        {selectedReview?.userCode ?? selectedReview?.studentId}
                      </span>
                    </p>
                  </div>
                  <IntegrityStatus value={detail.data.status} />
                </div>
                <details className="text-xs text-muted-foreground">
                  <summary className="min-h-11 cursor-pointer py-3">
                    Attempt reference
                  </summary>
                  <p className="break-all font-mono">{selectedAttempt}</p>
                </details>
                <dl className="grid grid-cols-3 divide-x divide-border rounded-lg bg-secondary/50 py-3 text-center">
                  <div>
                    <dt className="text-xs text-muted-foreground">Reports</dt>
                    <dd className="mt-1 text-lg font-bold tabular-nums">
                      {detail.data.events.totalCount}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      Signal incidents
                    </dt>
                    <dd className="mt-1 text-lg font-bold tabular-nums">
                      {detail.data.signalIncidents.length}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      Activities
                    </dt>
                    <dd className="mt-1 text-lg font-bold tabular-nums">
                      {activities.isPending
                        ? "…"
                        : activities.error
                          ? "—"
                          : (activities.data?.events.totalCount ?? 0)}
                    </dd>
                  </div>
                </dl>
              </header>
              <div className="space-y-5 p-4 sm:p-5">
                {resolve.error && resolve.variables?.attemptId === selectedAttempt ? <div role="alert" className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
                  <p className="font-semibold text-destructive">Could not confirm decision</p>
                  <p>{decisionError(resolve.error)}</p>
                  <Button size="exam-compact" variant="outline" disabled={detail.isFetching} onClick={async () => { const result = await detail.refetch(); if (result.isSuccess) { resolve.reset(); await reviews.refetch(); } }}>{detail.isFetching ? "Refreshing…" : "Refresh review"}</Button>
                </div> : null}
                {detail.data.signalIncidents.length ? (
                  <section aria-label="Signal incidents">
                    <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-primary">
                      <Radio className="size-4" aria-hidden />
                      Signal incidents
                    </h3>
                    <ul className="divide-y divide-border rounded-lg border border-border">
                      {detail.data.signalIncidents.map((incident) => (
                        <li
                          key={incident.incidentId}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
                        >
                          <span>
                            {integrityLabel(incident.status)} ·{" "}
                            {Math.max(
                              0,
                              Math.round(incident.durationMs / 1000),
                            )}
                            s
                          </span>
                          <time
                            className="text-xs text-muted-foreground"
                            dateTime={incident.detectedAt}
                          >
                            {integrityTime(incident.detectedAt)}
                          </time>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}
                <AttemptRecordingsPanel key={selectedAttempt} attemptId={selectedAttempt} embedded />
                <section aria-label="Evidence timeline">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-sm font-bold text-primary">
                      <Clock3 className="size-4" aria-hidden />
                      Evidence timeline
                    </h3>
                    <Select
                      value={evidenceFilter}
                      onValueChange={setEvidenceFilter}
                    >
                      <SelectTrigger size="exam" aria-label="Evidence type">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All evidence</SelectItem>
                        <SelectItem value="reports">Reports only</SelectItem>
                        <SelectItem value="marked">Marked evidence</SelectItem>
                        <SelectItem value="activities">
                          Activities only
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {activities.error ? (
                    <div
                      role="alert"
                      className="mt-3 flex flex-wrap items-center gap-2 text-sm text-destructive"
                    >
                      Candidate activity could not be loaded.
                      <Button
                        size="exam-compact"
                        variant="outline"
                        onClick={() => activities.refetch()}
                      >
                        Retry activity
                      </Button>
                    </div>
                  ) : null}
                  <ol className="mt-3 max-h-96 divide-y divide-border overflow-y-auto">
                    {timeline.slice(0, evidenceLimit).map((event) => (
                      <li
                        key={`${event.kind}-${event.id}`}
                        className={`flex gap-3 rounded-md px-2 py-3 ${event.reportKind === "Observed" ? "bg-destructive/10" : event.reportKind === "Suspected" ? "bg-warning/40" : ""}`}
                      >
                        <span className="mt-0.5 text-muted-foreground">
                          {event.kind === "reports" ? (
                            <FileText className="size-4" aria-hidden />
                          ) : (
                            <Activity className="size-4" aria-hidden />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                            <strong className="break-words text-sm">
                              {integrityLabel(event.title)}
                            </strong>
                            <time
                              className="text-xs tabular-nums text-muted-foreground"
                              dateTime={event.at}
                            >
                              {integrityTime(event.at)}
                            </time>
                          </div>
                          <p className="mt-1 break-words text-sm text-muted-foreground">
                            {event.text}
                          </p>
                          {event.reportKind ? <p className={`mt-1 text-xs font-semibold ${event.reportKind === "Observed" ? "text-destructive" : "text-warning-foreground"}`}>{event.reportKind === "Observed" ? "Violation reported" : "Suspected incident"}</p> : null}
                        </div>
                        {event.kind === "activities" ? <ReportIncidentButton iconOnly framed attemptId={selectedAttempt} studentName={`activity ${event.sequence}`} evidence={{ type: "activity", id: event.id, sequence: event.sequence, attemptOffsetMs: event.offset }} /> : null}
                      </li>
                    ))}
                  </ol>
                  {!timeline.length ? (
                    <p className="py-5 text-sm text-muted-foreground">
                      {activities.isPending
                        ? "Loading activity…"
                        : "No evidence matches this view."}
                    </p>
                  ) : (
                    <p className="mt-2 text-xs text-muted-foreground">
                      Showing {Math.min(timeline.length, evidenceLimit)} of{" "}
                      {timeline.length} loaded events, newest first.
                    </p>
                  )}
                </section>
                {timeline.length > evidenceLimit ? <Button size="exam-compact" variant="outline" onClick={() => setEvidenceLimit(limit => limit + 30)}>Show more events</Button> : null}
                {detail.data.status === "PendingReview" ? (
                  <section
                    className="space-y-3 border-t border-border pt-4"
                    aria-label="Review decision"
                  >
                    <h3 className="flex items-center gap-2 text-sm font-bold text-primary">
                      <ClipboardCheck className="size-4" aria-hidden />
                      Review decision
                    </h3>
                    <div className="grid items-start gap-3 sm:grid-cols-[auto_minmax(0,1fr)]">
                      <div className="space-y-1.5 text-sm font-semibold">
                        <Select value={decision} onValueChange={setDecision}>
                          <SelectTrigger
                            size="exam"
                            aria-label="Integrity decision"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Dismissed">
                              Dismiss flag
                            </SelectItem>
                            <SelectItem value="Invalidated">
                              Invalidate attempt
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <label
                        htmlFor="integrity-decision-reason"
                        className="space-y-1.5 text-sm font-semibold"
                      >
                        <span className="sr-only">Decision reason</span>
                        <Textarea
                          id="integrity-decision-reason"
                          rows={3}
                          value={reason}
                          maxLength={2000}
                          onChange={(event) => setReason(event.target.value)}
                          placeholder="Record the evidence behind this decision"
                        />
                      </label>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-muted-foreground">
                        A reason is required. Your decision is recorded in the
                        audit history.
                      </p>
                      <Button
                        size="exam-compact"
                        disabled={!reason.trim() || !detail.data.revision || detail.isFetching || resolve.isPending}
                        onClick={() => resolve.mutate({ attemptId: selectedAttempt, revision: detail.data!.revision, decision, reason: reason.trim() })}
                      >
                        <CheckCircle2 aria-hidden />
                        {resolve.isPending ? "Saving…" : "Save decision"}
                      </Button>
                    </div>
                  </section>
                ) : detail.data.decisionReason ? (
                  <section className="space-y-2 border-t border-border pt-4">
                    <h3 className="flex items-center gap-2 text-sm font-bold text-primary">
                      <ClipboardCheck className="size-4" aria-hidden />
                      Recorded decision
                    </h3>
                    <p className="whitespace-pre-wrap break-words text-sm">
                      {detail.data.decisionReason}
                    </p>
                  </section>
                ) : null}
              </div>
            </>
          ) : null}
        </section>
      </div>
    </main>
  );
}

export function IntegrityReviewRoute() {
  return <IntegrityWorkspace />;
}
/**
 * Flagged Sessions (SCR-50): every session waiting for a decision, whatever raised the flag: a staff report, the app's
 * signal lost (APP_SIGNAL_LOST), no working camera (CAMERA_UNAVAILABLE, un-proctored) or another person in the
 * camera frame (MULTIPLE_PERSONS). Not only ongoing signal incidents: the camera and presence flags have none.
 */
export function FlaggedSessionsRoute() {
  const [searchParams] = useSearchParams();
  const next = new URLSearchParams(searchParams);
  next.delete("incident");
  next.set("status", "PendingReview");
  return <Navigate to={`/examiner/reviews?${next.toString()}`} replace />;
}

export function ExamReportsRoute() {
  const [selectedReportId, setSelectedReportId] = useState("");
  const [studentPage, setStudentPage] = useState(1);
  const [incidentPage, setIncidentPage] = useState(1);
  const { query, setQuery, search, searchNow, reset: resetSearch } = useDebouncedSearch(() => {
    setStudentPage(1);
    setIncidentPage(1);
  });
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
  const scoreStudents = useQuery({
    queryKey: ["examiner", "report-score-students", examSubjectId, shiftId],
    queryFn: () => fetchAllPages((Page, PageSize) => getExamReportStudents(examSubjectId, { ShiftId: shiftId, Page, PageSize }).then(response => response.students)),
    enabled: Boolean(selectedShift),
    staleTime: 60_000,
    meta: { silent: true },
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
    placeholderData: keepPreviousData,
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
    placeholderData: keepPreviousData,
    enabled: Boolean(selectedShift),
  });
  const exportReport = async () => {
    if (!selectedShift) return;
    setIsExporting(true);
    try {
      // Export the entire selected shift, independent of table search/pagination.
      const [report, allStudents, allIncidents, writer] = await Promise.all([
        getExamReportOverview(examSubjectId, { ShiftId: shiftId }),
        fetchAllPages((Page, PageSize) => getExamReportStudents(examSubjectId, { ShiftId: shiftId, Page, PageSize }).then(response => response.students)),
        fetchAllPages((Page, PageSize) => getExamReportIncidents(examSubjectId, { ShiftId: shiftId, Page, PageSize }).then(response => response.incidents)),
        import("@/features/examiner/reports/reportWorkbook"),
      ]);
      await writer.downloadReportWorkbook(report, allStudents.items, allIncidents.items, selectedShift.examName);
    } catch {
      toast({ title: "Export failed", description: "The complete report could not be prepared. Please try again.", variant: "error" });
    } finally {
      setIsExporting(false);
    }
  };
  return (
    <main className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div><h1 className="flex items-center gap-3 text-3xl font-extrabold tracking-tight text-primary"><BarChart3 aria-hidden className="size-7" />Exam reports</h1><p className="mt-1 text-sm text-muted-foreground">Results, attendance and integrity across the entire shift.</p></div>
        <Button variant="outline" size="exam-compact" disabled={reportShifts.isFetching || overview.isFetching || scoreStudents.isFetching || students.isFetching || incidents.isFetching} onClick={() => { void reportShifts.refetch(); if (selectedShift) { void overview.refetch(); void scoreStudents.refetch(); void students.refetch(); void incidents.refetch(); } }}><RefreshCw aria-hidden />Refresh report</Button>
      </header>
      <section className="grid gap-4 rounded-xl border border-border bg-card p-5 lg:grid-cols-[minmax(280px,1fr)_minmax(220px,1fr)_auto] lg:items-end">
        <div className="min-w-0 space-y-2 font-semibold">
          <span>Graded shift</span>
          <ReportShiftPicker shifts={reportShifts.data ?? []} value={selectedReportId} onChange={(value) => { setSelectedReportId(value); setStudentPage(1); setIncidentPage(1); resetSearch(); }} />
        </div>
        <label
          htmlFor="report-student-search"
          className="grid min-w-0 gap-2 font-semibold"
        >
          Find a student
          <Input
            id="report-student-search"
            size="exam"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter") searchNow(); }}
            placeholder="Name or student code"
          />
        </label>
        <Button size="exam-compact" disabled={!selectedShift || overview.isPending || overview.isError || isExporting} onClick={() => void exportReport()}>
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
              <Button variant="outline" size="exam-compact" onClick={() => void reportShifts.refetch()}>Try again</Button>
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
      ) : overview.isPending ? (
        <p role="status" className="rounded-xl border border-border p-6">
          Generating report…
        </p>
      ) : overview.error ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive p-6 text-destructive"
        >
          <p>The report could not be generated.</p><Button variant="outline" size="exam-compact" onClick={() => void overview.refetch()}>Retry report</Button>
        </div>
      ) : (
        <>
          {overview.data && <ReportSummary report={overview.data} shiftName={selectedShift.examName} roomCount={selectedShift.rooms} />}
          {overview.data && <ReportCharts report={overview.data} students={scoreStudents.data?.items} scoresLoading={scoreStudents.isPending} scoresError={scoreStudents.isError} onRetryScores={() => void scoreStudents.refetch()} />}
          <section className="overflow-x-auto rounded-xl border border-border">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-5"><h2 className="flex items-center gap-2 font-bold text-primary"><UsersRound aria-hidden className="size-5" />Student results</h2><span className="text-sm text-muted-foreground">{students.data?.students.totalCount ?? 0} students{search ? " matching search" : ""}</span></header>
            {students.isPending ? <p role="status" className="p-5 text-sm text-muted-foreground">Loading student results…</p> : students.isError ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-5"><p>Student results could not be loaded.</p><Button variant="outline" size="exam-compact" onClick={() => void students.refetch()}>Retry students</Button></div> : <>
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-secondary">
                <tr>
                  <th className="p-4">Student</th>
                  <th className="p-4">Room / seat</th>
                  <th className="p-4">Attendance</th>
                  <th className="p-4">Score</th>
                  <th className="p-4">Result</th>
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
                      {student.attendanceStatus ? integrityLabel(student.attendanceStatus) : "Unknown"}
                    </td>
                    <td className="p-4">
                      {student.totalScore == null
                        ? "Not graded"
                        : <><strong className="tabular-nums">{student.totalScore}/{student.maxScore ?? "—"}</strong>{student.normalizedScore != null && <p className="mt-1 text-xs text-muted-foreground">{student.normalizedScore.toFixed(1)} / 10 normalized</p>}</>}
                    </td>
                    <td className="p-4"><span className={`inline-flex rounded-md px-2 py-1 text-xs font-semibold ${student.scoreEligible && student.passed != null ? (student.passed ? "bg-success text-success-foreground" : "bg-destructive/10 text-destructive") : "bg-muted text-muted-foreground"}`}>{student.scoreEligible && student.passed != null ? (student.passed ? "Passed" : "Failed") : "Not eligible"}</span><p className="mt-1 text-xs text-muted-foreground">{student.gradingStatus ? integrityLabel(student.gradingStatus) : "Not graded"}</p></td>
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
                  <Button variant="outline" size="exam-compact" disabled={studentPage === 1} onClick={() => setStudentPage((page) => page - 1)}>Previous</Button>
                  <Button variant="outline" size="exam-compact" disabled={studentPage >= (students.data?.students.totalPages ?? 1)} onClick={() => setStudentPage((page) => page + 1)}>Next</Button>
                </div>
              </div>
            )}
            </>}
          </section>
          <section className="rounded-xl border border-border">
            <header className="border-b border-border p-5">
              <h2 className="flex items-center gap-2 font-bold text-primary"><ShieldCheck aria-hidden className="size-5" />Integrity incidents</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {incidents.data?.incidents.totalCount ?? 0} recorded events
              </p>
            </header>
            {incidents.isPending ? <p role="status" className="p-5 text-sm text-muted-foreground">Loading incidents…</p> : incidents.isError ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-5"><p>Incidents could not be loaded.</p><Button variant="outline" size="exam-compact" onClick={() => void incidents.refetch()}>Retry incidents</Button></div> : <>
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
                    {new Date(incident.createdAt).toLocaleString("en-GB", { timeZone: "Asia/Ho_Chi_Minh" })}
                  </time>
                </article>
              ))}
              {!incidents.data?.incidents.items.length && <p className="p-4 text-sm text-muted-foreground">{search ? "No incidents match this search." : "No incidents recorded for this shift."}</p>}
            </div>
            {(incidents.data?.incidents.totalPages ?? 1) > 1 && (
              <div className="flex items-center justify-between gap-3 border-t border-border p-4 text-sm">
                <span>Page {incidentPage} of {incidents.data?.incidents.totalPages}</span>
                <div className="flex gap-2">
                  <Button variant="outline" size="exam-compact" disabled={incidentPage === 1} onClick={() => setIncidentPage((page) => page - 1)}>Previous</Button>
                  <Button variant="outline" size="exam-compact" disabled={incidentPage >= (incidents.data?.incidents.totalPages ?? 1)} onClick={() => setIncidentPage((page) => page + 1)}>Next</Button>
                </div>
              </div>
            )}
            </>}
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
    queryFn: () => fetchAllPages((Page, PageSize) => getExamSchedules({ Page, PageSize })),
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
  const candidateList = useListPagination(rows, `${scheduleId}:${query}`, "Accommodation pages");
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
          <ChoiceSelect
            label="Exam schedule"
            aria-label="Exam schedule"
            value={scheduleId}
            onChange={setScheduleId}
            placeholder="Select an exam schedule"
            options={(schedules.data?.items ?? []).map((schedule) => ({
              value: schedule.examScheduleId,
              label: `${schedule.examName ?? "Unnamed exam"} · ${new Date(schedule.startsAt).toLocaleDateString()}`,
            }))}
          />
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
          {(enrollments.data ?? []).map((enrollment) => (
            <div key={enrollment.enrollmentId} hidden={!candidateList.items.includes(enrollment)}><AccommodationRow
              key={enrollment.enrollmentId}
              scheduleId={scheduleId}
              enrollment={enrollment}
            /></div>
          ))}
          {candidateList.pagination}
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
