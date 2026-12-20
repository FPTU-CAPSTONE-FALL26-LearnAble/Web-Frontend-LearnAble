import { CheckCircle2, CircleHelp, Clock3, LogIn, LogOut, UserRound, XCircle } from "lucide-react";

/** One status palette for the roster, seat tiles, table and legend. */
export function examStudentStatus(value: string | null | undefined) {
  const status = value?.trim() || "Unknown";
  const labels: Record<string, string> = { NotCheckedIn: "Not checked in", CheckedIn: "Checked in", CheckedOut: "Checked out", InProgress: "In progress", NotUsable: "Not usable" };
  const color = ["Registered", "Seated", "CheckedIn", "Submitted"].includes(status)
    ? "border-success-border bg-success text-success-foreground"
    : status === "NotCheckedIn"
      ? "border-warning-foreground/30 bg-warning text-warning-foreground"
      : status === "Absent"
        ? "border-destructive/30 bg-destructive/10 text-destructive"
        : status === "InProgress"
          ? "border-primary/30 bg-primary/10 text-primary"
          : status === "Free"
            ? "border-border bg-background text-foreground"
            : status === "NotUsable"
              ? "border-dashed border-border bg-muted text-muted-foreground"
              : "border-border bg-muted text-muted-foreground";
  return { label: labels[status] ?? status, color };
}

export function ExamStudentStatus({ status }: { status: string | null | undefined }) {
  const { label, color } = examStudentStatus(status);
  const icons: Record<string, typeof CircleHelp> = { Registered: UserRound, Seated: UserRound, CheckedIn: LogIn, CheckedOut: LogOut, Submitted: CheckCircle2, InProgress: Clock3, NotCheckedIn: Clock3, Absent: XCircle, NotUsable: XCircle };
  const Icon = icons[status?.trim() ?? ""] ?? CircleHelp;
  return <span className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-semibold ${color}`}><Icon aria-hidden className="size-3.5 shrink-0" />{label}</span>;
}
