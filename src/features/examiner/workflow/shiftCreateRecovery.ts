import { z } from "zod";
import { ApiFailure } from "@/api/client";
import { getExamSchedule, getExamSchedules, getSharedExamShift, type ExamSchedule, type SharedExamShiftInput } from "@/api/exams";
import { fetchAllPages } from "@/api/pagination";

const pendingSchema = z.object({
  input: z.object({ examSubjectId: z.string().min(1), name: z.string().min(1), startsAt: z.string(), endsAt: z.string(), entryOpensAt: z.string(), entryClosesAt: z.string(), roomIds: z.array(z.string().min(1)).min(1) }),
  previousShiftIds: z.array(z.string()), knownShiftId: z.string().min(1).optional(),
});
export type PendingShiftCreate = z.infer<typeof pendingSchema>;
export type ShiftRecoveryRecord = PendingShiftCreate | { unreadable: true };

const key = (owner: string) => `learnable:examiner:pending-shift-create-v1:${encodeURIComponent(owner)}`;
export function readPendingShiftCreate(owner: string): ShiftRecoveryRecord | null {
  try {
    const raw = sessionStorage.getItem(key(owner));
    if (!raw) return null;
    const parsed = pendingSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : { unreadable: true };
  } catch { return { unreadable: true }; }
}
export function storePendingShiftCreate(owner: string, pending: PendingShiftCreate) {
  // Persist before issuing POST: a refresh while the request is in flight is also ambiguous.
  sessionStorage.setItem(key(owner), JSON.stringify(pending));
}
export function clearPendingShiftCreate(owner: string) {
  sessionStorage.removeItem(key(owner));
}

export async function readShiftSchedules() {
  const { items, totalCount } = await fetchAllPages((Page, PageSize) => getExamSchedules({ Page, PageSize }));
  if (items.length !== totalCount || new Set(items.map(row => row.examScheduleId)).size !== items.length) throw new Error("The schedule list could not be read completely. Check again before creating a shift.");
  return items;
}

/** Definitive HTTP refusals may be retried; a lost response, parse error or server failure may have committed. */
export function outcomeUnknown(error: unknown) {
  if (!(error instanceof ApiFailure)) return true;
  if (error.detail.kind === "unauthorized" || error.detail.kind === "not_found") return false;
  return error.detail.kind !== "server" || error.detail.status < 400 || error.detail.status >= 500 || error.detail.status === 408;
}

const sameTime = (a: string, b: string) => Number.isFinite(Date.parse(a)) && Date.parse(a) === Date.parse(b);
const roomMatch = (row: ExamSchedule, input: SharedExamShiftInput) =>
  row.examSubjectId === input.examSubjectId && row.status === "Draft" && input.roomIds.includes(row.examRoomId) &&
  sameTime(row.startsAt, input.startsAt) && sameTime(row.endsAt, input.endsAt) &&
  sameTime(row.entryOpensAt, input.entryOpensAt) && sameTime(row.entryClosesAt, input.entryClosesAt);

/** These are possible matches, never proof of this POST's identity: the API has no create operation ID. */
export async function findShiftCreateCandidates(pending: PendingShiftCreate) {
  if (pending.knownShiftId) return [pending.knownShiftId];
  const rows = await readShiftSchedules();
  const previous = new Set(pending.previousShiftIds);
  const possible = [...new Set(rows.filter(row => !previous.has(row.examShiftId) && roomMatch(row, pending.input)).map(row => row.examShiftId))];
  const matching = await Promise.all(possible.map(async id => {
    const shift = await getSharedExamShift(id);
    const input = pending.input;
    if (shift.shiftId !== id || shift.name !== input.name || shift.status !== "Draft" || shift.publishedAt || shift.openedAt ||
      shift.examSubjectId !== input.examSubjectId || !sameTime(shift.startsAt, input.startsAt) || !sameTime(shift.endsAt, input.endsAt) ||
      shift.scheduleIds.length !== input.roomIds.length || new Set(shift.scheduleIds).size !== shift.scheduleIds.length) return null;
    const detail = await Promise.all(shift.scheduleIds.map(getExamSchedule));
    if (!detail.every((row, index) => row.examScheduleId === shift.scheduleIds[index] && row.examShiftId === id && roomMatch(row, input)) ||
      new Set(detail.map(row => row.examRoomId)).size !== input.roomIds.length) return null;
    return id;
  }));
  return matching.filter((id): id is string => id !== null);
}
