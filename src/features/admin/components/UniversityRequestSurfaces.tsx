import { useQuery } from "@tanstack/react-query";
import {
  getContactRequests,
  type ContactRequest,
  type ContactStatus,
} from "@/api/universityContact";
import { StatusBadge } from "@/components/workbench/Workbench";
import { adminKeys, useExpiredAdminSession } from "../api/useAdminData";

/**
 * FR-63/FR-64 on top of the deployed contact-request API. The server has four
 * statuses and one free-text admin note, so the review workflow maps onto them:
 *
 *   New        → "New"         the university has just sent the form
 *   InProgress → "In review"   only on older requests: one admin handles
 *                              requests, so New is approved directly
 *   Contacted  → "Setting up"  approved; the setup checklist is under way
 *   Closed     → "Closed"      rejected (with a reason) or completed
 *
 * What the server has no field for is kept in the admin note as labelled
 * lines, so every admin sees the same outcome and setup progress.
 */

export const contactRequestResource = "university-requests";

export const statusLabels: Record<ContactStatus, string> = {
  New: "New",
  InProgress: "In review",
  Contacted: "Setting up",
  Closed: "Closed",
};

export type AdminNote = {
  outcome: "Rejected" | "Completed" | null;
  /** The rejection reason, or what completed. */
  outcomeText: string;
  /** The university created for this request in setup step 1. */
  universityId: string | null;
  universityCode: string | null;
  signInDetailsSent: boolean;
  /** Any other note text. */
  notes: string;
};

const rejectedPrefix = "Rejected:";
const completedPrefix = "Completed:";
const universityPrefix = "University:";
const signInPrefix = "Sign-in details sent:";

export function readAdminNote(note: string | null | undefined): AdminNote {
  const result: AdminNote = {
    outcome: null,
    outcomeText: "",
    universityId: null,
    universityCode: null,
    signInDetailsSent: false,
    notes: "",
  };
  const rest: string[] = [];
  for (const line of (note ?? "").replace(/\r\n/g, "\n").split("\n")) {
    const trimmed = line.trim();
    if (trimmed.startsWith(rejectedPrefix)) {
      result.outcome = "Rejected";
      result.outcomeText = trimmed.slice(rejectedPrefix.length).trim();
    } else if (trimmed.startsWith(completedPrefix)) {
      result.outcome = "Completed";
      result.outcomeText = trimmed.slice(completedPrefix.length).trim();
    } else if (trimmed.startsWith(universityPrefix)) {
      const match = /^([0-9a-f-]{32,36})(?:\s+\(([^)]+)\))?$/i.exec(trimmed.slice(universityPrefix.length).trim());
      if (match) {
        result.universityId = match[1];
        result.universityCode = match[2] ?? null;
      } else rest.push(line);
    } else if (trimmed.startsWith(signInPrefix)) {
      result.signInDetailsSent = /^yes$/i.test(trimmed.slice(signInPrefix.length).trim());
    } else rest.push(line);
  }
  result.notes = rest.join("\n").trim();
  return result;
}

export function writeAdminNote(note: AdminNote): string | null {
  const lines: string[] = [];
  if (note.outcome) lines.push(`${note.outcome === "Rejected" ? rejectedPrefix : completedPrefix} ${note.outcomeText}`.trim());
  if (note.universityId) {
    lines.push(`${universityPrefix} ${note.universityId}${note.universityCode ? ` (${note.universityCode})` : ""}`);
  }
  if (note.signInDetailsSent) lines.push(`${signInPrefix} yes`);
  if (note.notes.trim()) lines.push(note.notes.trim());
  const text = lines.join("\n").slice(0, 4000);
  return text || null;
}

/** "Closed" alone hides what happened, so the badge names the outcome too. */
export function requestStatusText(row: Pick<ContactRequest, "status" | "adminNote">) {
  const outcome = row.status === "Closed" ? readAdminNote(row.adminNote).outcome : null;
  return outcome ? `${statusLabels.Closed} · ${outcome}` : statusLabels[row.status];
}

export function RequestStatusBadge({ row }: { row: Pick<ContactRequest, "status" | "adminNote"> }) {
  const outcome = row.status === "Closed" ? readAdminNote(row.adminNote).outcome : null;
  const tone =
    row.status === "New"
      ? "warning"
      : row.status === "Closed"
        ? outcome === "Rejected"
          ? "danger"
          : outcome === "Completed"
            ? "success"
            : "neutral"
        : "info";
  return <StatusBadge value={requestStatusText(row)} tone={tone} />;
}

/**
 * How many requests wait in "New", for the navigation badge. It refreshes when
 * the window regains focus and after every request write, not on a timer.
 */
export function useNewContactRequestCount() {
  const query = useQuery({
    queryKey: adminKeys.list(contactRequestResource, ["new-count"]),
    queryFn: () => getContactRequests({ Status: "New", PageSize: 1 }),
  });
  useExpiredAdminSession(query.error);
  return query.data?.totalCount ?? 0;
}
