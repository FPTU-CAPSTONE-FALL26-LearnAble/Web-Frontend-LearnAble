const colors: Record<string, string> = {
  Draft: "border-border bg-muted text-muted-foreground",
  Published: "border-primary/30 bg-primary/10 text-primary",
  Open: "border-success-border bg-success text-success-foreground",
  Closed: "border-border bg-secondary text-secondary-foreground",
  Cancelled: "border-destructive/30 bg-destructive/10 text-destructive",
};

export function ExamStatusLabel({ status, prefix }: { status?: string | null; prefix?: string }) {
  return <span className={`inline-flex shrink-0 items-center gap-2 rounded-md border px-2.5 py-1 text-xs font-semibold ${colors[status ?? ""] ?? colors.Draft}`}>
    <span aria-hidden className="size-1.5 rounded-full bg-current" />
    {prefix ? `${prefix}: ` : ""}{status ?? "Not available"}
  </span>;
}
