import {
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Gauge,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import type { z } from "zod";
import type { examReportOverviewSchema } from "@/api/examOperations";

type Overview = z.infer<typeof examReportOverviewSchema>;

export function ReportSummary({
  report,
  shiftName,
  roomCount,
}: {
  report: Overview;
  shiftName: string;
  roomCount: number;
}) {
  const { summary: s, metadata: m } = report;
  const metrics = [
    {
      label: "Registered",
      value: s.registered,
      note: `${s.present ?? 0} present · ${s.absent ?? 0} absent`,
      icon: UsersRound,
    },
    {
      label: "Grading complete",
      value: s.gradingComplete,
      note: `${s.submitted ?? 0} submitted`,
      icon: ClipboardCheck,
    },
    {
      label: "Average /10",
      value: s.averageScore == null ? "—" : s.averageScore.toFixed(1),
      note: `${s.eligibleScores} eligible scores`,
      icon: Gauge,
    },
    {
      label: "Pass rate",
      value: s.passRate == null ? "—" : `${(s.passRate * 100).toFixed(1)}%`,
      note: `${s.passed} passed · ${s.failed} failed`,
      icon: CheckCircle2,
    },
    {
      label: "Flagged attempts",
      value: s.flaggedAttempts,
      note: `${s.pendingReviews ?? 0} pending reviews`,
      icon: ShieldCheck,
    },
  ];
  return (
    <section
      aria-label="Shift overview"
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-5">
        <div className="min-w-0">
          <h2 className="break-words text-xl font-bold">{shiftName}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {[m.subjectName, m.semesterName].filter(Boolean).join(" · ")}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Building2 aria-hidden className="size-3.5" />
              {roomCount} {roomCount === 1 ? "room" : "rooms"}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays aria-hidden className="size-3.5" />
              Generated{" "}
              {m.generatedAt
                ? new Date(m.generatedAt).toLocaleString("en-GB", {
                    timeZone: "Asia/Ho_Chi_Minh",
                  })
                : "—"}
            </span>
          </div>
        </div>
        <span
          className={`rounded-md px-3 py-1.5 text-xs font-semibold ${m.releaseStatus === "Released" ? "bg-success text-success-foreground" : "bg-warning text-warning-foreground"}`}
        >
          {m.releaseStatus === "Released"
            ? "Results released"
            : "Provisional report"}
        </span>
      </header>
      <dl className="grid grid-cols-2 divide-y divide-border sm:grid-cols-3 xl:grid-cols-5 xl:divide-y-0">
        {metrics.map(({ label, value, note, icon: Icon }) => (
          <div
            key={label}
            className="p-5 last:col-span-2 sm:last:col-span-1 xl:border-r xl:border-border xl:last:border-0"
          >
            <dt className="flex items-center justify-between gap-2 text-xs font-semibold text-muted-foreground">
              {label}
              <Icon aria-hidden className="size-4" />
            </dt>
            <dd className="mt-2 text-3xl font-bold tracking-tight tabular-nums">
              {value}
            </dd>
            <dd className="mt-1 text-xs text-muted-foreground">{note}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
