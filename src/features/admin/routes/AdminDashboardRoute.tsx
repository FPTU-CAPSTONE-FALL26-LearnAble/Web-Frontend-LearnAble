import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import {
  Activity,
  ArrowRight,
  AudioLines,
  Building2,
  GraduationCap,
  Inbox,
  Keyboard,
  LibraryBig,
  University,
  UserCog,
  UserRound,
  Users,
} from "lucide-react";
import {
  getAdminSubjects,
  getAdminUsers,
  getDepartments,
  getLecturerProfiles,
  getMajors,
  getStudentProfiles,
  getUniversities,
} from "@/api/admin";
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
  formatDateTime,
  formatDuration,
  metric,
} from "../components/SystemSurfaces";

/**
 * System-wide report (FR-27). Since 05/11/2026 the academic records behind
 * these counts are managed by University Staff, so the tiles are read-only
 * totals: no tile links to a Staff screen.
 *
 * There is no aggregate endpoint, so each tile reads `totalCount` from a
 * one-row page of the matching list — one cheap request per resource rather
 * than a fabricated number.
 */
const countQueries = [
  {
    key: "universities",
    label: "Universities",
    icon: University,
    read: () => getUniversities({ PageSize: 1 }),
  },
  {
    key: "users",
    label: "User accounts",
    icon: UserCog,
    read: () => getAdminUsers({ PageSize: 1 }),
  },
  {
    key: "studentProfiles",
    label: "Students",
    icon: UserRound,
    read: () => getStudentProfiles({ PageSize: 1 }),
  },
  {
    key: "lecturerProfiles",
    label: "Lecturers",
    icon: Users,
    read: () => getLecturerProfiles({ PageSize: 1 }),
  },
  {
    key: "departments",
    label: "Departments",
    icon: Building2,
    read: () => getDepartments({ PageSize: 1 }),
  },
  {
    key: "majors",
    label: "Majors",
    icon: GraduationCap,
    read: () => getMajors({ PageSize: 1 }),
  },
  {
    key: "subjects",
    label: "Subjects",
    icon: LibraryBig,
    read: () => getAdminSubjects({ PageSize: 1 }),
  },
] as const;

const adminTools = [
  {
    label: "Universities",
    description: "Add a university and activate or deactivate it.",
    path: "/admin/universities",
    icon: University,
  },
  {
    label: "University requests",
    description: "Review registrations sent from the home page and set each university up.",
    path: "/admin/university-requests",
    icon: Inbox,
  },
  {
    label: "User accounts",
    description: "Create Staff accounts and manage every other role.",
    path: "/admin/users",
    icon: UserCog,
  },
  {
    label: "System monitoring",
    description: "API and database status, request metrics and alerts.",
    path: "/admin/monitoring",
    icon: Activity,
  },
  {
    label: "Voices and themes",
    description: "Which reading voices, speeds and colour themes students can choose.",
    path: "/admin/voice-settings",
    icon: AudioLines,
  },
  {
    label: "Keyboard shortcuts",
    description: "Keys students use to operate the exam app.",
    path: "/admin/exam-shortcuts",
    icon: Keyboard,
  },
] as const;

function CountTile({
  label,
  icon: Icon,
  resource,
  read,
}: {
  label: string;
  icon: typeof Building2;
  resource: string;
  read: () => Promise<{ totalCount: number }>;
}) {
  const query = useQuery({
    queryKey: adminKeys.list(resource, ["count"]),
    queryFn: read,
  });
  useExpiredAdminSession(query.error);
  return (
    <SummaryCard
      label={label}
      value={
        query.isPending
          ? "…"
          : query.error
            ? "Not available"
            : query.data.totalCount
      }
      detail={query.error ? "Could not read this count" : "Total records"}
      icon={<Icon aria-hidden className="size-5" />}
    />
  );
}

function Stat({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm font-semibold text-muted-foreground">{term}</dt>
      <dd className="mt-1 text-lg font-extrabold tabular-nums">{children}</dd>
    </div>
  );
}

/** FR-28 at a glance, from `GET /monitoring`; the full view is on the monitoring page. */
function MonitoringSummary() {
  const monitoring = useQuery({
    queryKey: adminKeys.list("monitoring", ["dashboard"]),
    queryFn: getMonitoring,
  });
  useExpiredAdminSession(monitoring.error);
  const data = monitoring.data;
  const windowText = data?.metrics ? formatDuration(data.metrics.windowSeconds) : null;
  return (
    <Card>
      <CardContent>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="admin-kicker">System status</h2>
            {data && (
              <p className="text-sm text-muted-foreground">
                Checked {formatDateTime(data.timestamp)}
              </p>
            )}
          </div>
          <Button asChild variant="outline">
            <Link to="/admin/monitoring">
              Open monitoring
              <ArrowRight aria-hidden />
            </Link>
          </Button>
        </div>
        {monitoring.isPending || monitoring.error ? (
          <ReadState
            pending={monitoring.isPending}
            error={monitoring.error}
            retry={() => void monitoring.refetch()}
          />
        ) : (
          <>
            <dl className="mt-4 grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
              <Stat term="API">
                <HealthBadge status={monitoring.data.status} />
              </Stat>
              <Stat term="Database">
                <HealthBadge status={monitoring.data.databaseStatus} />
              </Stat>
              <Stat term="Running for">{formatDuration(monitoring.data.uptimeSeconds)}</Stat>
              <Stat term={windowText ? `Requests, last ${windowText}` : "Requests"}>
                {metric(monitoring.data.metrics?.requests)}
              </Stat>
              <Stat term="Error rate">
                {metric(monitoring.data.metrics?.errorRatePercent, "%", 2)}
              </Stat>
              <Stat term="Average response">
                {metric(monitoring.data.metrics?.averageDurationMs, " ms")}
              </Stat>
            </dl>
            <div className="mt-5 space-y-2">
              <h3 className="text-sm font-bold">
                Alerts{monitoring.data.alerts?.length ? ` (${monitoring.data.alerts.length})` : ""}
              </h3>
              <MonitoringAlerts alerts={monitoring.data.alerts} />
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function AdminDashboardRoute() {
  useRouteAnnouncer("Admin Dashboard · LearnAble", "Administration");

  return (
    <div className="space-y-6">
      <PageHeading
        title="Administration"
        description="System-wide report and configuration for LearnAble."
      >
        <Button asChild>
          <Link to="/admin/universities">
            <University aria-hidden />
            Manage universities
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/admin/monitoring">
            <Activity aria-hidden />
            System monitoring
          </Link>
        </Button>
      </PageHeading>

      <MonitoringSummary />

      <section aria-labelledby="totals-heading" className="space-y-3">
        <h2 id="totals-heading" className="text-lg font-bold">
          System totals
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {countQueries.map((item) => (
            <CountTile
              key={item.key}
              label={item.label}
              icon={item.icon}
              resource={item.key}
              read={item.read}
            />
          ))}
        </div>
      </section>

      <section aria-labelledby="tools-heading" className="space-y-3">
        <h2 id="tools-heading" className="text-lg font-bold">
          Administration tools
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {adminTools.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.path}>
                <CardContent className="min-h-28">
                  <div className="flex flex-col items-start gap-4">
                    <span className="summary-icon flex size-11 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
                      <Icon aria-hidden className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link
                        to={item.path}
                        className="inline-flex min-h-11 items-center font-bold hover:underline"
                      >
                        {item.label}
                        <ArrowRight aria-hidden className="ml-2 size-4" />
                      </Link>
                      <p className="text-sm text-muted-foreground">
                        {item.description}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}
