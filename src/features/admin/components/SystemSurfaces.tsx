import { CircleAlert, CircleCheck, CircleHelp, CircleX, Info } from "lucide-react";
import type { MonitoringAlert } from "@/api/adminSystem";
import { cn } from "@/lib/utils";

/** Date and time in the admin's locale; an unparsable value stays honest. */
export const formatDateTime = (value: string | null | undefined) => {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not available"
    : date.toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
};

export type HealthLevel = "Healthy" | "Degraded" | "Unhealthy" | "Unknown";

/**
 * The monitoring API sends its statuses as free text (`"healthy"`, `"Degraded"`,
 * `"Disconnected"`…). Words it recognises map to a level; anything else is
 * shown as sent, never guessed into a better state.
 */
export function healthLevel(value: string | null | undefined): HealthLevel {
  const word = value?.trim().toLowerCase() ?? "";
  if (/^(healthy|ok|up|online|connected|available|pass(ed)?|running)$/.test(word)) return "Healthy";
  if (/^(degraded|warn(ing)?|slow)$/.test(word)) return "Degraded";
  if (/^(unhealthy|down|offline|disconnected|unavailable|unreachable|error|fail(ed|ing|ure)?|critical)$/.test(word)) {
    return "Unhealthy";
  }
  return "Unknown";
}

const toneStyles = {
  good: "bg-success text-success-foreground border-success-foreground/30",
  warn: "bg-warning text-warning-foreground border-warning-foreground/30",
  bad: "bg-destructive/15 text-destructive border-destructive/30",
  neutral: "bg-muted text-foreground border-border",
} as const;

const healthStyles: Record<HealthLevel, { icon: typeof CircleCheck; tone: keyof typeof toneStyles }> = {
  Healthy: { icon: CircleCheck, tone: "good" },
  Degraded: { icon: CircleAlert, tone: "warn" },
  Unhealthy: { icon: CircleX, tone: "bad" },
  Unknown: { icon: CircleHelp, tone: "neutral" },
};

/** First letter up, so `"healthy"` reads as `"Healthy"`. */
const capitalise = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

function Badge({ icon: Icon, tone, children }: { icon: typeof CircleCheck; tone: keyof typeof toneStyles; children: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-sm font-extrabold",
        toneStyles[tone],
      )}
    >
      <Icon aria-hidden className="size-4" />
      {children}
    </span>
  );
}

/** Status is carried by the word and the icon shape, never by colour alone. */
export function HealthBadge({ status }: { status: string | null | undefined }) {
  const level = healthLevel(status);
  const style = healthStyles[level];
  const label = level !== "Unknown" ? level : status?.trim() ? capitalise(status.trim()) : "Not reported";
  return <Badge icon={style.icon} tone={style.tone}>{label}</Badge>;
}

/** An alert's severity in words, with an icon whose shape matches how serious it is. */
export function SeverityBadge({ severity }: { severity: string | null | undefined }) {
  const word = severity?.trim().toLowerCase() ?? "";
  const style =
    /^(critical|error|high|fatal|severe)$/.test(word)
      ? { icon: CircleX, tone: "bad" as const }
      : /^(warn(ing)?|medium|moderate)$/.test(word)
        ? { icon: CircleAlert, tone: "warn" as const }
        : { icon: Info, tone: "neutral" as const };
  return <Badge icon={style.icon} tone={style.tone}>{word ? capitalise(severity!.trim()) : "Alert"}</Badge>;
}

/** Seconds as the two largest units: "3 days 4 hours", "12 minutes 5 seconds". */
export function formatDuration(totalSeconds: number | null | undefined): string {
  if (totalSeconds === null || totalSeconds === undefined || !Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return "Not available";
  }
  const units = [
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
    ["second", 1],
  ] as const;
  let rest = Math.floor(totalSeconds);
  const parts: string[] = [];
  for (const [name, size] of units) {
    const count = Math.floor(rest / size);
    rest -= count * size;
    if (count > 0 || (parts.length === 0 && size === 1)) parts.push(`${count} ${name}${count === 1 ? "" : "s"}`);
    if (parts.length === 2) break;
    if (parts.length === 1 && count === 0) break;
  }
  return parts.join(" ");
}

/** Bytes in the largest unit that keeps the number at least 1: "512 MB", "1.4 GB". */
export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return "Not available";
  const units = ["bytes", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toLocaleString("en-GB", { maximumFractionDigits: unit < 2 ? 0 : 1 })} ${units[unit]}`;
}

/** Numbers from the API may be null; show that plainly instead of zero. */
export const metric = (
  value: number | null | undefined,
  unit = "",
  digits = 0,
) =>
  value === null || value === undefined
    ? "Not available"
    : `${value.toLocaleString("en-GB", {
        maximumFractionDigits: digits,
        minimumFractionDigits: digits,
      })}${unit}`;

/** Active monitoring alerts, in the order the server sends them. */
export function MonitoringAlerts({ alerts }: { alerts: readonly MonitoringAlert[] | null | undefined }) {
  if (!alerts?.length) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <CircleCheck aria-hidden className="size-4" />
        No active alerts.
      </p>
    );
  }
  return (
    <ul className="space-y-2">
      {alerts.map((alert, index) => (
        <li
          key={`${alert.code ?? "alert"}-${index}`}
          className="flex flex-wrap items-start gap-x-3 gap-y-1 rounded-lg border border-border p-3"
        >
          <SeverityBadge severity={alert.severity} />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{alert.message?.trim() || "No details given."}</p>
            {alert.code && <p className="text-sm text-muted-foreground">Code: {alert.code}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}
