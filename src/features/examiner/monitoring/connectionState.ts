/** Presence comes from the student's heartbeat, never from attendance or an active attempt alone. */
export function connectionState(value?: string | null) {
  switch (value?.trim().toLowerCase()) {
    case "online": case "connected": return { kind: "online", label: "Online" } as const;
    case "offline": case "disconnected": return { kind: "offline", label: "Offline" } as const;
    case "stale": return { kind: "offline", label: "Heartbeat delayed" } as const;
    case "notapplicable": return { kind: "inactive", label: "Not applicable" } as const;
    default: return { kind: "unknown", label: "No heartbeat" } as const;
  }
}

export function candidateConnection(student?: { attemptId?: string | null; connectionStatus?: string | null }) {
  return student?.attemptId
    ? connectionState(student.connectionStatus)
    : { kind: "inactive", label: "Not started" } as const;
}
