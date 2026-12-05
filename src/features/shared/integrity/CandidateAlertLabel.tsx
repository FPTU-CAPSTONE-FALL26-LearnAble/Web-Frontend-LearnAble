import { AlertTriangle, Flag } from "lucide-react";
import type { CandidateAlert } from "./candidateAlert";

export function CandidateAlertLabel({ alert }: { alert?: CandidateAlert }) {
  if (!alert?.labels.length) return null;
  return (
    <ul
      aria-label="Candidate alerts"
      className={`mt-2 grid gap-1 text-xs font-semibold ${alert.tone === "danger" ? "text-destructive" : "text-warning-foreground"}`}
    >
      {alert.labels.map((label) => (
        <li key={label} className="flex items-start gap-1.5">
          {alert.tone === "danger" ? (
            <Flag aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          ) : (
            <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          )}
          <span>{label}</span>
        </li>
      ))}
    </ul>
  );
}
