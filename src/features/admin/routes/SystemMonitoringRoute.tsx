import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  Gauge,
  MemoryStick,
  Pause,
  Play,
  RefreshCw,
  ServerCrash,
  Timer,
} from "lucide-react";
import { getMonitoring } from "@/api/adminSystem";
import { Button } from "@/shared/ui/primitives/button";
import { Card, CardContent } from "@/shared/ui/primitives/card";
import {
  PageHeading,
  ReadState,
  SummaryCard,
} from "@/components/workbench/Workbench";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { adminKeys, useExpiredAdminSession } from "../api/useAdminData";
import {
  HealthBadge,
  MonitoringAlerts,
  formatBytes,
  formatDateTime,
  formatDuration,
  metric,
} from "../components/SystemSurfaces";

/** Refresh cadence while live updates are on. */
export const MONITORING_REFRESH_MS = 30_000;

/** FR-28 — API and database status, recent request metrics and alerts, from `GET /monitoring`. */
export function SystemMonitoringRoute() {
  useRouteAnnouncer("System monitoring · LearnAble Admin", "System monitoring");
  // WCAG 2.2.2: content that updates on its own must be pausable.
  const [live, setLive] = useState(true);
  const monitoring = useQuery({
    queryKey: adminKeys.list("monitoring", ["monitoring"]),
    queryFn: getMonitoring,
    refetchInterval: live ? MONITORING_REFRESH_MS : false,
  });
  useExpiredAdminSession(monitoring.error);
  const data = monitoring.data;
  const metrics = data?.metrics;
  const windowText = metrics ? formatDuration(metrics.windowSeconds) : null;

  return (
    <div className="space-y-6">
      <PageHeading
        title="System monitoring"
        description="API and database status, recent request metrics and active alerts."
      >
        <Button
          variant="outline"
          aria-pressed={live}
          onClick={() => setLive((value) => !value)}
        >
          {live ? <Pause aria-hidden /> : <Play aria-hidden />}
          {live ? "Pause live updates" : "Resume live updates"}
        </Button>
        <Button
          onClick={() => void monitoring.refetch()}
          disabled={monitoring.isFetching}
        >
          <RefreshCw
            aria-hidden
            className={
              monitoring.isFetching
                ? "animate-spin motion-reduce:animate-none"
                : undefined
            }
          />
          Refresh now
        </Button>
      </PageHeading>

      {(monitoring.isPending || monitoring.error) && (
        <ReadState
          pending={monitoring.isPending}
          error={monitoring.error}
          retry={() => void monitoring.refetch()}
        />
      )}

      {data && (
        <>
          <Card>
            <CardContent>
              <h2 className="admin-kicker">Overall status</h2>
              <dl className="mt-3 flex flex-wrap items-center gap-x-8 gap-y-3">
                <div className="flex items-center gap-2">
                  <dt className="font-semibold">API</dt>
                  <dd>
                    <HealthBadge status={data.status} />
                  </dd>
                </div>
                <div className="flex items-center gap-2">
                  <dt className="font-semibold">Database</dt>
                  <dd>
                    <HealthBadge status={data.databaseStatus} />
                  </dd>
                </div>
              </dl>
              <p className="mt-3 text-sm text-muted-foreground">
                Last checked {formatDateTime(data.timestamp)}.{" "}
                {live
                  ? `Updates every ${MONITORING_REFRESH_MS / 1000} seconds.`
                  : "Live updates are paused."}
              </p>
            </CardContent>
          </Card>

          <section aria-labelledby="requests-heading" className="space-y-3">
            <h2 id="requests-heading" className="text-lg font-bold">
              {windowText ? `Requests in the last ${windowText}` : "Requests"}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <SummaryCard
                label="Requests"
                value={metric(metrics?.requests)}
                detail="Requests the API answered"
                icon={<Gauge aria-hidden className="size-5" />}
              />
              <SummaryCard
                label="Server errors"
                value={metric(metrics?.serverErrors)}
                detail="Requests answered with a 5xx error"
                icon={<ServerCrash aria-hidden className="size-5" />}
              />
              <SummaryCard
                label="Error rate"
                value={metric(metrics?.errorRatePercent, "%", 2)}
                detail="Share of requests that failed on the server"
                icon={<Activity aria-hidden className="size-5" />}
              />
              <SummaryCard
                label="Average response"
                value={metric(metrics?.averageDurationMs, " ms")}
                detail="Mean time to answer a request"
                icon={<Timer aria-hidden className="size-5" />}
              />
            </div>
          </section>

          <section aria-labelledby="server-heading" className="space-y-3">
            <h2 id="server-heading" className="text-lg font-bold">
              API server
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <SummaryCard
                label="Running for"
                value={formatDuration(data.uptimeSeconds)}
                detail="Time since the API last started"
                icon={<Timer aria-hidden className="size-5" />}
              />
              <SummaryCard
                label="Memory in use"
                value={formatBytes(data.workingSetBytes)}
                detail="Working set of the API process"
                icon={<MemoryStick aria-hidden className="size-5" />}
              />
            </div>
          </section>

          <section aria-labelledby="alerts-heading" className="space-y-3">
            <h2 id="alerts-heading" className="text-lg font-bold">
              Alerts{data.alerts?.length ? ` (${data.alerts.length})` : ""}
            </h2>
            <MonitoringAlerts alerts={data.alerts} />
          </section>
        </>
      )}
    </div>
  );
}
