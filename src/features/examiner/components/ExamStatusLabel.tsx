import { CheckCircle2, CircleHelp, FilePenLine, LockKeyhole, Send, XCircle } from "lucide-react";

const icons: Record<string, typeof CircleHelp> = { Draft: FilePenLine, Published: Send, Open: CheckCircle2, Closed: LockKeyhole, Cancelled: XCircle };
const colors: Record<string, string> = {
  Draft: "border-border bg-muted text-muted-foreground",
  Published: "border-primary/30 bg-primary/10 text-primary",
  Open: "border-success-border bg-success text-success-foreground",
  Closed: "border-border bg-secondary text-secondary-foreground",
  Cancelled: "border-destructive/30 bg-destructive/10 text-destructive",
};

export function ExamStatusLabel({ status, prefix }: { status?: string | null; prefix?: string }) {
  const Icon = icons[status ?? ""] ?? CircleHelp;
  return <span className={`inline-flex shrink-0 items-center gap-2 rounded-md border px-2.5 py-1 text-xs font-semibold ${colors[status ?? ""] ?? colors.Draft}`}>
    <Icon aria-hidden className="size-3.5 shrink-0" />
    {prefix ? `${prefix}: ` : ""}{status ?? "Not available"}
  </span>;
}
