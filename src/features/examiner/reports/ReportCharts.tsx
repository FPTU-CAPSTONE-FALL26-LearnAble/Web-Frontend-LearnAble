import type { examReportOverviewSchema } from "@/api/examOperations";
import type { z } from "zod";

type Overview = z.infer<typeof examReportOverviewSchema>;

export function ReportCharts({ report }: { report: Overview }) {
  const { summary, histogram } = report;
  const total = summary.passed + summary.failed;
  const maxBin = Math.max(1, ...histogram.map((bin) => bin.count));

  return (
    <section aria-label="Result analysis" className="grid gap-4 lg:grid-cols-2">
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="mb-5 flex items-baseline justify-between gap-3">
          <h2 className="text-lg font-bold">Score distribution</h2>
          <span className="text-sm text-muted-foreground">Scores out of 10</span>
        </div>
        {summary.eligibleScores === 0 ? (
          <p className="text-sm text-muted-foreground">No reviewed scores are available yet.</p>
        ) : (
          <div className="space-y-3">
            {histogram.map((bin) => (
              <div key={bin.label} className="grid grid-cols-[4.5rem_1fr_2rem] items-center gap-3 text-sm">
                <span>{bin.label}</span>
                <div className="h-3 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                  <div className="h-full rounded-full bg-chart-1" style={{ width: `${bin.count / maxBin * 100}%` }} />
                </div>
                <strong className="text-right tabular-nums">{bin.count}</strong>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="mb-5 flex items-baseline justify-between gap-3">
          <h2 className="text-lg font-bold">Pass and fail</h2>
          <span className="text-sm text-muted-foreground">{total} eligible scores</span>
        </div>
        {total === 0 ? (
          <p className="text-sm text-muted-foreground">No reviewed scores are available yet.</p>
        ) : (
          <>
            <div className="flex h-4 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
              <div className="bg-chart-2" style={{ width: `${summary.passed / total * 100}%` }} />
              <div className="bg-chart-4" style={{ width: `${summary.failed / total * 100}%` }} />
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
              <div><span className="block text-muted-foreground">Passed</span><strong className="text-xl tabular-nums">{summary.passed}</strong></div>
              <div><span className="block text-muted-foreground">Failed</span><strong className="text-xl tabular-nums">{summary.failed}</strong></div>
            </div>
            <p className="mt-4 text-xs text-muted-foreground">Only submitted, fully graded and reviewed results count toward these charts.</p>
          </>
        )}
      </div>
    </section>
  );
}
