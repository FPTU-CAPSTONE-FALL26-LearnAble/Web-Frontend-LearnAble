import type { ReactNode } from "react";
import {
  BarChart3,
  ChartPie,
  ClipboardCheck,
  ShieldCheck,
  UsersRound,
  Building2,
} from "lucide-react";
import type { examReportOverviewSchema } from "@/api/examOperations";
import type { z } from "zod";

type Overview = z.infer<typeof examReportOverviewSchema>;
const percent = (value: number, total: number) =>
  total > 0 ? `${((value / total) * 100).toFixed(0)}%` : "—";
const score = (value: number | null | undefined) =>
  value == null ? "—" : value.toFixed(1);
function Panel({
  title,
  detail,
  icon,
  children,
  className = "",
}: {
  title: string;
  detail: string;
  icon: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-label={title}
      className={`min-w-0 rounded-xl border border-border bg-card p-5 ${className}`}
    >
      <header className="mb-5">
        <h2 className="flex items-center gap-2 font-bold text-primary">
          {icon}
          {title}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
      </header>
      {children}
    </section>
  );
}
function Bars({
  rows,
}: {
  rows: { label: string; count: number; color: string }[];
}) {
  const max = Math.max(1, ...rows.map((row) => row.count));
  return (
    <dl className="space-y-4">
      {rows.map((row) => (
        <div key={row.label}>
          <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
            <dt>{row.label}</dt>
            <dd className="font-bold tabular-nums">{row.count}</dd>
          </div>
          <div
            aria-hidden
            className="h-2 overflow-hidden rounded-full bg-muted"
          >
            <div
              className={`h-full rounded-full ${row.color}`}
              style={{ width: `${(row.count / max) * 100}%` }}
            />
          </div>
        </div>
      ))}
    </dl>
  );
}

export function ReportCharts({ report }: { report: Overview }) {
  const { summary: s, histogram } = report;
  const total = s.passed + s.failed;
  const maxBin = Math.max(1, ...histogram.map((bin) => bin.count));
  const ticks = [...new Set([0, Math.ceil(maxBin / 2), maxBin])];
  const step = 520 / Math.max(1, histogram.length);
  const rooms = report.rooms ?? [];
  return (
    <section aria-label="Result analysis" className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel
          title="Score distribution"
          detail={`${s.eligibleScores} eligible scores · Normalized to 10 points`}
          icon={<BarChart3 aria-hidden className="size-5" />}
          className="lg:col-span-2"
        >
          {s.eligibleScores === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No reviewed scores are available yet.
            </p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <svg
                  viewBox="0 0 600 240"
                  role="img"
                  aria-label={`Score distribution: ${histogram.map((bin) => `${bin.label}: ${bin.count}`).join(", ")}`}
                  className="w-full min-w-[460px]"
                >
                  {ticks.map((tick) => {
                    const y = 190 - (tick / maxBin) * 150;
                    return (
                      <g key={tick}>
                        <line
                          x1="48"
                          x2="580"
                          y1={y}
                          y2={y}
                          stroke="var(--border)"
                          strokeDasharray={tick ? "4 5" : undefined}
                        />
                        <text
                          x="36"
                          y={y + 4}
                          textAnchor="end"
                          fill="var(--muted-foreground)"
                          fontSize="12"
                        >
                          {tick}
                        </text>
                      </g>
                    );
                  })}
                  {histogram.map((bin, i) => {
                    const height = (bin.count / maxBin) * 150,
                      x = 54 + i * step + step * 0.16,
                      width = step * 0.64;
                    return (
                      <g key={`${bin.label}-${i}`}>
                        <title>
                          {bin.label}: {bin.count} students (
                          {percent(bin.count, s.eligibleScores)})
                        </title>
                        <rect
                          x={x}
                          y={190 - height}
                          width={width}
                          height={height}
                          rx="4"
                          fill="var(--chart-3)"
                        />
                        <text
                          x={x + width / 2}
                          y={Math.max(26, 180 - height)}
                          textAnchor="middle"
                          fill="var(--foreground)"
                          fontSize="13"
                          fontWeight="600"
                        >
                          {bin.count}
                        </text>
                        <text
                          x={x + width / 2}
                          y="216"
                          textAnchor="middle"
                          fill="var(--muted-foreground)"
                          fontSize="12"
                        >
                          {bin.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
              <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
                <span>Students per score band</span>
                <span>
                  Raw pass threshold: {report.metadata.passScore ?? "—"} points
                </span>
              </div>
            </>
          )}
          <dl className="mt-4 grid grid-cols-3 divide-x divide-border border-t border-border pt-4 text-center">
            {[
              ["Lowest", s.minimumScore],
              ["Median", s.medianScore],
              ["Highest", s.maximumScore],
            ].map(([label, value]) => (
              <div key={String(label)}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-1 text-lg font-bold tabular-nums">
                  {score(value as number | null)}
                </dd>
              </div>
            ))}
          </dl>
        </Panel>
        <Panel
          title="Pass and fail"
          detail="Submitted, fully graded and reviewed results"
          icon={<ChartPie aria-hidden className="size-5" />}
        >
          <div className="relative mx-auto w-44">
            <svg
              viewBox="0 0 180 180"
              role="img"
              aria-label={
                total
                  ? `${s.passed} passed, ${s.failed} failed`
                  : "No reviewed scores"
              }
              className="w-full -rotate-90"
            >
              <circle
                cx="90"
                cy="90"
                r="70"
                fill="none"
                stroke="var(--muted)"
                strokeWidth="18"
              />
              {total > 0 ? (
                <>
                  <circle
                    cx="90"
                    cy="90"
                    r="70"
                    fill="none"
                    stroke="var(--destructive)"
                    strokeWidth="18"
                  />
                  <circle
                    cx="90"
                    cy="90"
                    r="70"
                    pathLength="100"
                    fill="none"
                    stroke="var(--chart-3)"
                    strokeWidth="18"
                    strokeDasharray={`${(s.passed / total) * 100} 100`}
                  />
                </>
              ) : null}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <strong className="text-3xl tabular-nums">
                {percent(s.passed, total)}
              </strong>
              <span className="mt-1 text-xs text-muted-foreground">passed</span>
            </div>
          </div>
          <dl className="mt-5 space-y-3 text-sm">
            {[
              ["Passed", s.passed, "bg-chart-3"],
              ["Failed", s.failed, "bg-destructive"],
            ].map(([label, count, color]) => (
              <div
                key={String(label)}
                className="flex items-center justify-between"
              >
                <dt className="flex items-center gap-2">
                  <span
                    aria-hidden
                    className={`size-2.5 rounded-full ${color}`}
                  />
                  {label}
                </dt>
                <dd className="font-bold tabular-nums">
                  {count}{" "}
                  <span className="ml-2 font-normal text-muted-foreground">
                    {percent(Number(count), total)}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">
            {total} eligible scores. Unreviewed or invalidated results are
            excluded.
          </p>
        </Panel>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel
          title="Attendance"
          detail={`${s.registered} registered students`}
          icon={<UsersRound aria-hidden className="size-5" />}
        >
          <Bars
            rows={[
              { label: "Present", count: s.present ?? 0, color: "bg-chart-3" },
              {
                label: "Absent",
                count: s.absent ?? 0,
                color: "bg-destructive",
              },
              {
                label: "Not checked in",
                count: s.notCheckedIn ?? 0,
                color: "bg-primary",
              },
              {
                label: "Unknown",
                count: s.unknownAttendance ?? 0,
                color: "bg-muted-foreground",
              },
            ]}
          />
          <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">
            Participation rate:{" "}
            <strong>
              {s.participationRate == null
                ? "—"
                : `${(s.participationRate * 100).toFixed(1)}%`}
            </strong>
          </p>
        </Panel>
        <Panel
          title="Grading progress"
          detail={`${s.submitted ?? 0} submitted · ${s.eligibleScores} score-eligible`}
          icon={<ClipboardCheck aria-hidden className="size-5" />}
        >
          <Bars
            rows={[
              {
                label: "Grading complete",
                count: s.gradingComplete,
                color: "bg-chart-3",
              },
              {
                label: "Needs manual grading",
                count: s.needsManual ?? 0,
                color: "bg-primary",
              },
              {
                label: "Ungraded",
                count: s.ungraded ?? 0,
                color: "bg-muted-foreground",
              },
              {
                label: "Awaiting review",
                count: s.unreviewedResults ?? 0,
                color: "bg-chart-1",
              },
            ]}
          />
          <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">
            {s.unconfirmedMarking ?? 0} awaiting marking confirmation. Grading
            and review counts may overlap.
          </p>
        </Panel>
        <Panel
          title="Integrity overview"
          detail={`${s.reportCount ?? 0} recorded incident reports`}
          icon={<ShieldCheck aria-hidden className="size-5" />}
        >
          <Bars
            rows={[
              {
                label: "Manual reports",
                count: s.manualReports ?? 0,
                color: "bg-chart-3",
              },
              {
                label: "System reports",
                count: s.systemReports ?? 0,
                color: "bg-chart-1",
              },
              {
                label: "Pending reviews",
                count: s.pendingReviews ?? 0,
                color: "bg-primary",
              },
              {
                label: "Invalidated attempts",
                count: s.invalidatedAttempts ?? 0,
                color: "bg-destructive",
              },
            ]}
          />
          <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">
            {s.dismissedReviews ?? 0} dismissed reviews · {s.flaggedAttempts}{" "}
            flagged attempts. Reports and attempts are different counts.
          </p>
        </Panel>
      </div>
      <Panel
        title="Room comparison"
        detail="Average normalized scores and attendance for every room in this shift"
        icon={<Building2 aria-hidden className="size-5" />}
      >
        {!rooms.length ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Room-level statistics are not available for this report.
          </p>
        ) : (
          <div className="max-h-96 overflow-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="sticky top-0 bg-card text-xs text-muted-foreground">
                <tr>
                  {[
                    "Room",
                    "Average /10",
                    "Registered",
                    "Present",
                    "Eligible",
                    "Flagged",
                  ].map((label) => (
                    <th key={label} className="pb-3 pr-4 font-semibold">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rooms.map((room) => (
                  <tr key={room.id} className="border-t border-border">
                    <th className="py-3 pr-4 font-semibold">
                      {room.name ?? "Unnamed room"}
                    </th>
                    <td className="min-w-48 py-3 pr-6">
                      <div className="flex items-center gap-3">
                        <div
                          aria-hidden
                          className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
                        >
                          <div
                            className="h-full rounded-full bg-chart-3"
                            style={{
                              width: `${Math.min(100, Math.max(0, (room.averageScore ?? 0) * 10))}%`,
                            }}
                          />
                        </div>
                        <strong className="w-9 text-right tabular-nums">
                          {score(room.averageScore)}
                        </strong>
                      </div>
                    </td>
                    {[
                      room.registered,
                      room.present,
                      room.eligibleScores,
                      room.flaggedAttempts,
                    ].map((count, i) => (
                      <td key={i} className="py-3 pr-4 tabular-nums">
                        {count}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </section>
  );
}
