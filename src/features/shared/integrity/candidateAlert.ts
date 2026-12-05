export type CandidateAlert = {
  tone: "neutral" | "warning" | "danger";
  labels: string[];
  className: string;
};
type Candidate = {
  attemptId?: string | null;
  attemptStatus?: string | null;
  connectionStatus?: string | null;
  cameraStatus?: string | null;
};
type Integrity = {
  status?: string | null;
  ongoingIncidentCount?: number;
  events?: {
    items: Array<{
      eventType?: string | null;
      reportKind?: string | null;
      createdAt: string;
    }>;
  };
};

export function candidateAlert(
  student?: Candidate,
  integrity?: Integrity,
  detail?: Integrity,
): CandidateAlert {
  const labels: string[] = [];
  let tone: CandidateAlert["tone"] = "neutral";
  if (integrity?.status === "Invalidated") {
    tone = "danger";
    labels.push("Attempt invalidated");
  } else if (integrity?.status === "PendingReview") {
    const events = detail?.events?.items ?? [];
    const lastDismissal = Math.max(
      0,
      ...events
        .filter((event) => event.eventType === "Dismissed")
        .map((event) => Date.parse(event.createdAt)),
    );
    const observed = events.some(
      (event) =>
        event.eventType === "Reported" &&
        event.reportKind === "Observed" &&
        Date.parse(event.createdAt) >= lastDismissal,
    );
    tone = observed ? "danger" : "warning";
    labels.push(observed ? "Violation reported" : "Suspected incident");
  }
  if ((integrity?.ongoingIncidentCount ?? 0) > 0) {
    if (tone !== "danger") tone = "warning";
    labels.push("Ongoing signal issue");
  }
  if (student?.attemptId && student.attemptStatus === "Active") {
    const connection = student.connectionStatus?.trim().toLowerCase();
    if (["offline", "disconnected", "stale"].includes(connection ?? "")) {
      if (tone !== "danger") tone = "warning";
      labels.push("Signal lost or delayed");
    } else if (!connection || connection === "unknown") {
      if (tone !== "danger") tone = "warning";
      labels.push("No heartbeat");
    }
    if (
      [
        "permissiondenied",
        "deviceunavailable",
        "stopped",
        "unavailable",
        "blocked",
        "failed",
        "off",
      ].includes(student.cameraStatus?.trim().toLowerCase() ?? "")
    ) {
      if (tone !== "danger") tone = "warning";
      labels.push("Camera unavailable");
    }
  }
  const className =
    tone === "danger"
      ? "border-destructive/50 bg-destructive/10"
      : tone === "warning"
        ? "border-warning-foreground/40 bg-warning/40"
        : "";
  return { tone, labels, className };
}
