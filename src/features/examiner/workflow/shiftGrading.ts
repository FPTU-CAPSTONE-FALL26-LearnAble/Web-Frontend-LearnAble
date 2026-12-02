import { getExamSchedule, getSharedExamShift } from "@/api/exams";
import { assignAttemptGrader, getAttemptGrading, getExamGradebook, getGraderCandidates, getScheduleGradingAssignments, type ExamGradebook } from "@/api/grading";
import { fetchAllPages } from "@/api/pagination";
import { describeError } from "@/app/providers";
import { ApiFailure } from "@/api/client";

export type GradingCandidate = Awaited<ReturnType<typeof getGraderCandidates>>["items"][number];
type Assignment = Awaited<ReturnType<typeof getScheduleGradingAssignments>>["items"][number];
type Row = ExamGradebook["results"]["items"][number];
export type GradingRoom = { id: string; name: string; released: boolean; cancelled: boolean; rows: Row[]; assignments: Assignment[]; candidates: GradingCandidate[] };
export type ShiftGradingContext = { shiftId: string; name: string; rooms: GradingRoom[] };
export type PlannedAssignment = { attemptId: string; revision: string; lecturerId: string; previousLecturerId: string | null; roomId: string; roomName: string; studentName: string };
export type AssignmentPlan = { changes: PlannedAssignment[]; distribution: { lecturerId: string; total: number; changed: number }[]; preserved: number; excluded: number; signature: string };
const emptyRevision = "00000000-0000-0000-0000-000000000000";
export const assignmentFailureMessage = (error: unknown) => error instanceof Error && !(error instanceof ApiFailure) ? error.message : describeError(error);

export async function loadShiftGrading(scheduleId: string): Promise<ShiftGradingContext> {
  const base = await getExamSchedule(scheduleId);
  const shift = await getSharedExamShift(base.examShiftId);
  const ids = [...new Set(shift.scheduleIds)];
  if (!ids.includes(scheduleId)) throw new Error("This room no longer belongs to the shift. Reopen it from the grading queue.");
  const rooms: GradingRoom[] = [];
  // Bound room reads to four concurrent groups for large shifts.
  for (let start = 0; start < ids.length; start += 4) {
    rooms.push(...await Promise.all(ids.slice(start, start + 4).map(async (id) => {
      const [schedule, book, assignments, candidates] = await Promise.all([
        id === scheduleId ? Promise.resolve(base) : getExamSchedule(id),
        getExamGradebook(id), getScheduleGradingAssignments(id), getGraderCandidates(id),
      ]);
      if (schedule.examShiftId !== base.examShiftId) throw new Error("A room moved to another shift. Refresh the shift before assigning graders.");
      const rows = await fetchAllPages(async (page, size) => page === 1 ? book.results : (await getExamGradebook(id, page, size)).results);
      return { id, name: schedule.roomName ?? "Exam room", released: Boolean(book.releasedAt), cancelled: schedule.status === "Cancelled", rows: rows.items, assignments: assignments.items, candidates: candidates.items };
    })));
  }
  return { shiftId: shift.shiftId, name: shift.name ?? base.examName ?? "Exam shift", rooms };
}

function eligible(room: GradingRoom, row: Row) {
  return !room.released && !room.cancelled && Boolean(row.attemptId) && row.attemptStatus === "Submitted" && row.requiresMarkingConfirmation && !row.markingCompletedAt && !["PendingReview", "Invalidated"].includes(row.integrityStatus ?? "");
}
export function commonGraders(rooms: GradingRoom[]): GradingCandidate[] {
  const active = rooms.filter((room) => room.rows.some((row) => eligible(room, row)));
  if (!active.length) return [];
  return active[0].candidates.filter((candidate) => active.every((room) => room.candidates.some((item) => item.lecturerId === candidate.lecturerId))).sort((a, b) => a.fullName.localeCompare(b.fullName));
}

export function planShiftAssignment(rooms: GradingRoom[], lecturerIds: string[], replace: boolean): AssignmentPlan {
  const ids = [...new Set(lecturerIds)].sort();
  const allowed = new Set(commonGraders(rooms).map((candidate) => candidate.lecturerId));
  if (!ids.length || ids.some((id) => !allowed.has(id))) throw new Error("Choose lecturers who are eligible in every selected room.");
  const loads = new Map(ids.map((id) => [id, 0]));
  const changes: PlannedAssignment[] = [];
  let preserved = 0; let excluded = 0;
  const targets: { room: GradingRoom; row: Row; assignment?: Assignment; owner: string | null }[] = [];
  const seen = new Set<string>();
  for (const room of [...rooms].sort((a, b) => a.id.localeCompare(b.id))) {
    const assignments = new Map(room.assignments.map((item) => [item.attemptId, item]));
    for (const row of [...room.rows].sort((a, b) => (a.attemptId ?? a.enrollmentId).localeCompare(b.attemptId ?? b.enrollmentId))) {
      if (!eligible(room, row)) { if (row.attemptId && row.requiresMarkingConfirmation) excluded++; continue; }
      if (seen.has(row.attemptId!)) continue;
      seen.add(row.attemptId!);
      const assignment = assignments.get(row.attemptId!);
      if (row.lecturerId && !assignment) throw new Error("Some assignment details changed. Refresh the shift and try again.");
      const owner = assignment?.lecturerId ?? row.lecturerId ?? null;
      if (!replace && owner) {
        preserved++;
        if (loads.has(owner)) loads.set(owner, loads.get(owner)! + 1);
      } else targets.push({ room, row, assignment, owner });
    }
  }
  for (const { room, row, assignment, owner } of targets) {
    const lecturerId = ids.reduce((best, id) => loads.get(id)! < loads.get(best)! ? id : best, ids[0]);
    loads.set(lecturerId, loads.get(lecturerId)! + 1);
    if (lecturerId === owner) { preserved++; continue; }
    changes.push({ attemptId: row.attemptId!, revision: assignment?.revision ?? emptyRevision, lecturerId, previousLecturerId: owner, roomId: room.id, roomName: room.name, studentName: row.fullName });
  }
  const distribution = ids.map((lecturerId) => ({ lecturerId, total: loads.get(lecturerId)!, changed: changes.filter((item) => item.lecturerId === lecturerId).length }));
  return { changes, distribution, preserved, excluded, signature: JSON.stringify({ changes, distribution, preserved, excluded }) };
}

export async function applyShiftAssignment(plan: AssignmentPlan, note: string) {
  if (plan.changes.some((item) => item.previousLecturerId) && !note.trim()) throw new Error("Enter a reason for changing existing graders.");
  const failed: { assignment: PlannedAssignment; message: string }[] = [];
  let assigned = 0;
  for (const assignment of plan.changes) {
    try {
      const latest = await getAttemptGrading(assignment.attemptId);
      if (latest.markingCompletedAt || latest.attemptStatus !== "Submitted") throw new Error("This attempt is no longer available for assignment. Refresh and preview again.");
      await assignAttemptGrader(assignment.attemptId, assignment.revision, { lecturerId: assignment.lecturerId, note: note.trim() || null });
      assigned++;
    } catch (error) {
      failed.push({ assignment, message: assignmentFailureMessage(error) });
    }
  }
  return { assigned, failed };
}
