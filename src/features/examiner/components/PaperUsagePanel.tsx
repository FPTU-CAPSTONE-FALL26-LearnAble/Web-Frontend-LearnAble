import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, ChevronDown } from "lucide-react";
import { useAuthStore } from "@/features/auth/store/authStore";
import { Button } from "@/shared/ui/primitives/button";
import { findPaperUsage, getPaperUsageSource } from "../workflow/paperUsage";

/** Read on demand in the examiner workspace. */
export function PaperUsagePanel({ paperId, versionId }: { paperId: string; versionId?: string }) {
  const [open, setOpen] = useState(false);
  const user = useAuthStore(state => state.user);
  const usage = useQuery({
    queryKey: ["paper-exam-usage", user?.id, user?.role],
    queryFn: getPaperUsageSource,
    enabled: open,
    staleTime: 30_000,
    retry: false,
    meta: { silent: true },
  });
  const rows = usage.data ? findPaperUsage(usage.data, paperId, versionId) : [];
  return <div className="mt-3 border-t border-border pt-2">
    <button type="button" aria-expanded={open} onClick={() => setOpen(value => !value)} className="flex min-h-11 w-full items-center gap-2 text-left text-sm font-semibold text-primary focus-visible:outline-2 focus-visible:outline-ring">
      <CalendarDays className="size-4 shrink-0" aria-hidden />Exam usage
      <ChevronDown className={`ml-auto size-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
    </button>
    {open ? <div className="space-y-2 pb-2 text-sm">
      {usage.isPending ? <p role="status" className="text-muted-foreground">Checking exam shifts…</p> : usage.isError ? <div role="alert" className="space-y-2"><p className="text-muted-foreground">Exam usage could not be verified. This account may not have permission to view all schedules.</p><Button size="exam-compact" variant="outline" onClick={() => void usage.refetch()}>Retry exam usage</Button></div> : <>
        <p className="text-xs text-muted-foreground">{rows.length ? `${rows.length} linked exam shift${rows.length === 1 ? "" : "s"}` : "No assignment to this package version was returned by the available exam schedules."}</p>
        {!rows.length ? <p className="text-xs text-muted-foreground">Handed over means available to examiners; it does not mean assigned to an exam. Older usage cannot be confirmed if the server no longer returns its package selection.</p> : null}
        {rows.map(row => <div key={row.shiftId || row.name} className="space-y-1 rounded-lg bg-secondary/50 p-3">
          <p className="break-words font-semibold">{row.name}</p>
          <p className="text-xs text-muted-foreground">{new Date(row.startsAt).toLocaleString("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour12: false, dateStyle: "short", timeStyle: "short" })} · {row.status}</p>
          <p className="text-xs text-muted-foreground">{row.rooms.join(", ") || "Room not reported"}</p>
          <p className="text-xs font-semibold">{row.consumed ? "Package consumed by this shift" : row.released ? "Previous assignment · released" : row.status === "Cancelled" ? "Cancelled assignment" : "Assigned to this shift"}</p>
        </div>)}
        <Button size="exam-compact" variant="outline" disabled={usage.isFetching} onClick={() => void usage.refetch()}>{usage.isFetching ? "Refreshing…" : "Refresh exam usage"}</Button>
      </>}
    </div> : null}
  </div>;
}
