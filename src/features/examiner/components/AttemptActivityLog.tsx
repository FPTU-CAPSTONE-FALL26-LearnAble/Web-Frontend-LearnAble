import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { ClipboardList, RotateCcw } from "lucide-react";
import { getAttemptActivities } from "@/api/examOperations";
import { Button } from "@/shared/ui/primitives/button";

const PAGE_SIZE = 20;

function eventLabel(value: string | null | undefined) {
  if (!value) return "Activity";
  return value.replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ");
}

function eventTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("en-GB");
}

export function AttemptActivityLog({ attemptId }: { attemptId: string }) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const regionId = useId();
  const activities = useQuery({
    queryKey: ["examiner", "activities", attemptId, page],
    queryFn: () => getAttemptActivities(attemptId, page, PAGE_SIZE),
    enabled: open,
    retry: false,
    meta: { silent: true },
  });
  const events = activities.data?.events;

  return (
    <section aria-label="Student activity log" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ClipboardList className="size-5 text-primary" aria-hidden />
          <h3 className="font-semibold">Student activity log</h3>
        </div>
        <Button type="button" size="exam-compact" variant="outline" aria-expanded={open} aria-controls={regionId} onClick={() => setOpen((value) => !value)}>
          {open ? "Hide log" : "View log"}
        </Button>
      </div>
      {open ? (
        <div id={regionId} className="space-y-4">
          {activities.isPending ? <p role="status" className="text-sm text-muted-foreground">Loading student activity…</p> : null}
          {activities.isError ? (
            <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive">
              <span>The activity log could not be loaded.</span>
              <Button type="button" size="exam-compact" variant="outline" onClick={() => void activities.refetch()}><RotateCcw aria-hidden />Try again</Button>
            </div>
          ) : null}
          {events && events.totalCount === 0 ? <p className="text-sm text-muted-foreground">No activity has been recorded for this attempt.</p> : null}
          {events && events.totalCount > 0 ? (
            <>
              <p className="text-sm text-muted-foreground">{events.totalCount} recorded {events.totalCount === 1 ? "event" : "events"}</p>
              <ol className="divide-y divide-border rounded-lg border border-border" aria-label="Recorded activity">
                {events.items.map((event) => (
                  <li key={event.activityId} className="flex flex-wrap items-start justify-between gap-3 p-4">
                    <div className="min-w-0 space-y-1">
                      <p className="font-semibold">{eventLabel(event.eventType)}</p>
                      <p className="break-all text-xs text-muted-foreground">Session {event.sessionId} · Event {event.sequenceNumber}</p>
                      {event.metadata != null ? (
                        <details className="text-sm">
                          <summary className="cursor-pointer font-medium text-primary">Event details</summary>
                          <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded bg-muted p-3 text-xs text-foreground">{JSON.stringify(event.metadata, null, 2)}</pre>
                        </details>
                      ) : null}
                    </div>
                    <div className="text-right text-sm tabular-nums">
                      <time dateTime={event.occurredAt} className="block font-medium">{eventTime(event.occurredAt)}</time>
                      <span className="text-xs text-muted-foreground">Received {eventTime(event.receivedAt)}</span>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <span>Page {events.pageNumber} of {events.totalPages}</span>
                <div className="flex gap-2">
                  <Button type="button" size="exam-compact" variant="outline" disabled={!events.hasPreviousPage} onClick={() => setPage((value) => value - 1)}>Previous</Button>
                  <Button type="button" size="exam-compact" variant="outline" disabled={!events.hasNextPage} onClick={() => setPage((value) => value + 1)}>Next</Button>
                </div>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
