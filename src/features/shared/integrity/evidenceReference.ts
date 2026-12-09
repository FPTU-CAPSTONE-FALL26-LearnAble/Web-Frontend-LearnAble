export type EvidenceReference =
  | { type: "video"; id: string; sequence: number; offsetMs: number }
  | { type: "activity"; id: string; sequence: number; attemptOffsetMs?: number | null };

export function evidenceTime(ms: number) {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
}
export function evidenceLabel(ref: EvidenceReference) {
  return ref.type === "video" ? `Video · segment ${ref.sequence} · ${evidenceTime(ref.offsetMs)}` : `Activity · sequence ${ref.sequence}`;
}
/** The report API accepts a reason and optional attempt offset, not a video/activity ID.
 * Keep the exact evidence reference in the persisted reason so it survives refresh. */
export function evidenceReason(ref: EvidenceReference, reason: string) {
  return ref.type === "video"
    ? `[Video recordingId=${encodeURIComponent(ref.id)} segment=${ref.sequence} atMs=${Math.round(ref.offsetMs)}]\n${reason}`
    : `[Activity id=${encodeURIComponent(ref.id)} sequence=${ref.sequence}]\n${reason}`;
}
export function readEvidence(reason?: string | null): EvidenceReference | null {
  const video = reason?.match(/^\[Video recordingId=([^ ]+) segment=(\d+) atMs=(\d+)\]/);
  const activity = reason?.match(/^\[Activity id=([^ ]+) sequence=(\d+)\]/);
  try {
    if (video) return { type: "video", id: decodeURIComponent(video[1]), sequence: Number(video[2]), offsetMs: Number(video[3]) };
    if (activity) return { type: "activity", id: decodeURIComponent(activity[1]), sequence: Number(activity[2]) };
  } catch { /* A malformed reference remains visible as the original report reason. */ }
  return null;
}
export function readableEvidenceReason(reason?: string | null) {
  const ref = readEvidence(reason);
  return ref ? `${evidenceLabel(ref)} · ${reason!.slice(reason!.indexOf("]") + 1).trim()}` : reason;
}
