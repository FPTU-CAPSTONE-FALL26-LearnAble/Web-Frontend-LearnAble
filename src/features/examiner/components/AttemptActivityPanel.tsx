import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Download,
  RefreshCw,
} from "lucide-react";
import {
  getAllAttemptActivities,
  getAttemptActivitySummary,
  type AttemptActivityFilters,
} from "@/api/examOperations";
import { describeError } from "@/app/providers";
import { Button } from "@/shared/ui/primitives/button";
import { toast } from "@/shared/ui/primitives/toast";

const control =
  "min-h-11 w-full rounded-lg border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring";
const date = (value: string) =>
  new Date(value).toLocaleString("en-GB", { hour12: false });
const csvCell = (value: unknown) => {
  const text =
    typeof value === "object" ? JSON.stringify(value) : String(value ?? "");
  return `"${(/^[=+@\-\t\r]/.test(text) ? "'" + text : text).replaceAll('"', '""')}"`;
};

export function AttemptActivityPanel({ attemptId }: { attemptId: string }) {
  const [eventType, setEventType] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [exporting, setExporting] = useState(false);
  const invalid = Boolean(
    (from && (!Number.isFinite(Number(from)) || Number(from) < 0)) ||
    (to && (!Number.isFinite(Number(to)) || Number(to) < 0)) ||
    (from && to && Number(from) > Number(to)),
  );
  const filters: AttemptActivityFilters = {
    EventType: eventType || undefined,
    SessionId: sessionId || undefined,
    FromOffsetMs: from ? Number(from) * 1000 : undefined,
    ToOffsetMs: to ? Number(to) * 1000 : undefined,
  };
  const events = useQuery({
    queryKey: ["attempt-activity-events", attemptId, filters],
    queryFn: async () => {
      const summary = await getAttemptActivitySummary(attemptId);
      const log = await getAllAttemptActivities(attemptId, { ...filters, AsOfReceivedAt: summary.asOfReceivedAt });
      return { ...log, summary, events: log.events.sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt) || Date.parse(b.receivedAt) - Date.parse(a.receivedAt) || b.sequenceNumber - a.sequenceNumber) };
    },
    enabled: !invalid,
    refetchInterval: 10_000,
    meta: { silent: true },
  });
  const summary = { ...events, data: events.data?.summary };
  const change = (set: (value: string) => void, value: string) => {
    set(value);
    setPage(1);
  };
  const refresh = async () => {
    const result = await events.refetch();
    if (result.error) {
      toast({
        title: "Activity log could not be refreshed",
        description: describeError(result.error),
        variant: "error",
      });
    }
  };
  const download = async (format: "csv" | "json") => {
    setExporting(true);
    try {
      const data = await getAllAttemptActivities(attemptId, { ...filters, AsOfReceivedAt: events.data?.asOfReceivedAt });
      data.events.sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt) || Date.parse(b.receivedAt) - Date.parse(a.receivedAt) || b.sequenceNumber - a.sequenceNumber);
      const columns = [
        "activityId",
        "sessionId",
        "clientEventId",
        "sequenceNumber",
        "eventType",
        "occurredAt",
        "receivedAt",
        "clientElapsedMs",
        "attemptOffsetMs",
        "timeBasis",
        "metadata",
        "video",
      ] as const;
      const content =
        format === "json"
          ? JSON.stringify(data, null, 2)
          : "\uFEFF" +
            [
              columns.join(","),
              ...data.events.map((event) =>
                columns.map((key) => csvCell(event[key])).join(","),
              ),
            ].join("\r\n");
      const url = URL.createObjectURL(
        new Blob([content], {
          type:
            format === "csv" ? "text/csv;charset=utf-8" : "application/json",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `activity-${attemptId}.${format}`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast({
        title: "Activity log exported",
        description: `${data.events.length} events downloaded.`,
      });
    } catch (error) {
      toast({
        title: "Activity log could not be exported",
        description: describeError(error),
        variant: "error",
      });
    } finally {
      setExporting(false);
    }
  };
  const total = events.data?.events.length ?? 0;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, pages);
  const visibleEvents = events.data?.events.slice((currentPage - 1) * pageSize, currentPage * pageSize) ?? [];
  return (
    <section
      aria-label="Candidate activity log"
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-5">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-primary">
            <Activity aria-hidden className="size-5" />
            Activity log
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Newest actions first · updates every 10 seconds.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="exam-compact"
            variant="outline"
            disabled={summary.isFetching || events.isFetching}
            onClick={() => void refresh()}
          >
            <RefreshCw aria-hidden />
            Refresh log
          </Button>
          {(["csv", "json"] as const).map((format) => (
            <Button
              key={format}
              size="exam-compact"
              variant="outline"
              disabled={exporting || invalid || !events.data}
              onClick={() => void download(format)}
            >
              <Download aria-hidden />
              {exporting ? "Exporting…" : format.toUpperCase()}
            </Button>
          ))}
        </div>
      </header>
      {events.error && events.data ? <p role="status" className="border-b border-border bg-warning px-5 py-3 text-sm text-warning-foreground">The latest update could not be loaded. Showing the last received log; updates will retry automatically.</p> : null}
      {summary.data ? (
        <div className="flex flex-wrap gap-x-6 gap-y-2 border-b border-border bg-secondary/30 px-5 py-3 text-sm">
          <span>
            <strong>{summary.data.totalCount}</strong> events
          </span>
          <span>
            <strong>{summary.data.sessions?.length ?? 0}</strong> sessions
          </span>
          <span>
            {summary.data.enabled
              ? "Activity collection enabled"
              : "Activity collection disabled"}
          </span>
          <span className="text-muted-foreground">
            Snapshot: {date(summary.data.asOfReceivedAt)}
          </span>
        </div>
      ) : null}
      {(summary.data?.sessions ?? []).some(
        (session) => session.missingRanges?.length,
      ) ? (
        <p
          role="status"
          className="m-5 rounded-lg bg-warning p-3 text-sm text-warning-foreground"
        >
          Some event sequences are missing. The received log may be incomplete.
        </p>
      ) : null}
      <div className="grid gap-3 p-5 sm:grid-cols-2 xl:grid-cols-4">
        <label className="space-y-1 text-sm font-medium">
          Event type
          <select
            className={control}
            value={eventType}
            onChange={(e) => change(setEventType, e.target.value)}
          >
            <option value="">All event types</option>
            {Object.entries(summary.data?.countsByEventType ?? {}).map(
              ([type, count]) => (
                <option key={type} value={type}>
                  {type} ({count})
                </option>
              ),
            )}
          </select>
        </label>
        <label className="space-y-1 text-sm font-medium">
          Session
          <select
            className={control}
            value={sessionId}
            onChange={(e) => change(setSessionId, e.target.value)}
          >
            <option value="">All sessions</option>
            {summary.data?.sessions?.map((session, i) => (
              <option key={session.sessionId} value={session.sessionId}>
                Session {i + 1} · {session.eventCount} events
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm font-medium">
          From elapsed seconds
          <input
            className={control}
            type="number"
            min="0"
            value={from}
            onChange={(e) => change(setFrom, e.target.value)}
            aria-invalid={invalid}
          />
        </label>
        <label className="space-y-1 text-sm font-medium">
          To elapsed seconds
          <input
            className={control}
            type="number"
            min="0"
            value={to}
            onChange={(e) => change(setTo, e.target.value)}
            aria-invalid={invalid}
          />
        </label>
      </div>
      {invalid ? (
        <p role="alert" className="px-5 pb-4 text-sm text-destructive">
          Enter a valid elapsed-time range; the end must be after the start.
        </p>
      ) : events.error && !events.data ? (
        <div role="alert" className="px-5 pb-5 text-sm text-destructive">
          Activity logs could not be loaded.{" "}
          {describeError(summary.error ?? events.error)}{" "}
          <Button size="exam-compact" variant="outline" onClick={() => void refresh()}>
            Try again
          </Button>
        </div>
      ) : events.isPending ? (
        <p role="status" className="p-8 text-center text-muted-foreground">
          Loading activity log…
        </p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">
                Student exam activity events
              </caption>
              <thead className="border-y border-border bg-secondary/40">
                <tr>
                  {["Time", "Action", "Elapsed", "Sequence", "Details"].map(
                    (label) => (
                      <th
                        key={label}
                        scope="col"
                        className="px-5 py-3 font-semibold"
                      >
                        {label}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visibleEvents.map((event) => (
                  <tr key={event.activityId} className="align-top">
                    <td className="whitespace-nowrap px-5 py-4 tabular-nums">
                      <time dateTime={event.occurredAt}>
                        {date(event.occurredAt)}
                      </time>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Received {date(event.receivedAt)}
                      </p>
                    </td>
                    <td className="px-5 py-4 font-medium">
                      {event.eventType ?? "Unknown action"}
                    </td>
                    <td className="px-5 py-4 tabular-nums">
                      {(
                        (event.attemptOffsetMs ?? event.clientElapsedMs) / 1000
                      ).toLocaleString()}
                      s
                      <p className="text-xs text-muted-foreground">
                        {event.timeBasis}
                      </p>
                    </td>
                    <td className="px-5 py-4 tabular-nums">
                      {event.sequenceNumber}
                      <p
                        className="text-xs text-muted-foreground"
                        title={event.sessionId}
                      >
                        {event.sessionId.slice(0, 8)}
                      </p>
                    </td>
                    <td className="px-5 py-4">
                      <details>
                        <summary className="min-h-11 cursor-pointer py-2 font-medium text-primary">
                          Event details
                        </summary>
                        <pre className="mt-2 max-h-64 max-w-md overflow-auto whitespace-pre-wrap break-all rounded-lg bg-muted p-3 text-xs">
                          {JSON.stringify(
                            { metadata: event.metadata, video: event.video },
                            null,
                            2,
                          )}
                        </pre>
                      </details>
                    </td>
                  </tr>
                ))}
                {!visibleEvents.length ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="p-10 text-center text-muted-foreground"
                    >
                      No activity events match these filters. Events appear
                      after the exam app uploads them.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-4">
            <label className="inline-flex items-center gap-2 whitespace-nowrap text-sm">
              Rows per page
              <select
                className={control}
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
              >
                {[20, 50, 100].map((size) => (
                  <option key={size}>{size}</option>
                ))}
              </select>
            </label>
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">
                {total} events · Page {currentPage} of {pages}
              </span>
              <Button
                size="icon-exam"
                variant="outline"
                aria-label="Previous log page"
                disabled={currentPage <= 1}
                onClick={() => setPage(currentPage - 1)}
              >
                <ChevronLeft aria-hidden />
              </Button>
              <Button
                size="icon-exam"
                variant="outline"
                aria-label="Next log page"
                disabled={currentPage >= pages}
                onClick={() => setPage(currentPage + 1)}
              >
                <ChevronRight aria-hidden />
              </Button>
            </div>
          </footer>
        </>
      )}
    </section>
  );
}
