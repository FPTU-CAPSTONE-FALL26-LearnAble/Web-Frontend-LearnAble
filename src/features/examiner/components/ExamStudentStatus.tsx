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
  return <span className={`inline-flex max-w-full items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${color}`}>{label}</span>;
}
