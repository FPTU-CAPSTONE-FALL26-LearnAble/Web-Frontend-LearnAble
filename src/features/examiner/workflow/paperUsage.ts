import { getExamSchedules, getShiftPaperSelection, type ExamSchedule, type ShiftPaperSelection } from "@/api/exams";
import { fetchAllPages } from "@/api/pagination";

export type PaperUsageSource = {
  schedules: ExamSchedule[];
  selections: Record<string, ShiftPaperSelection | null>;
};

/** Load once per workspace, including every schedule page. Limit selection reads to four at a time. */
export async function getPaperUsageSource(): Promise<PaperUsageSource> {
  const schedules = (await fetchAllPages((Page, PageSize) => getExamSchedules({ Page, PageSize }))).items;
  const shiftIds = [...new Set(schedules.map(row => row.examShiftId).filter(Boolean))];
  const selections: PaperUsageSource["selections"] = {};
  for (let index = 0; index < shiftIds.length; index += 4) {
    await Promise.all(shiftIds.slice(index, index + 4).map(async id => {
      selections[id] = await getShiftPaperSelection(id, true);
    }));
  }
  return { schedules, selections };
}

const sameId = (a: string | null | undefined, b: string | null | undefined) => Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());

export function findPaperUsage(source: PaperUsageSource, paperId: string, versionId?: string) {
  const groups = new Map<string, { shiftId: string; name: string; startsAt: string; status: string; consumed: boolean; released: boolean; rooms: string[] }>();
  for (const schedule of source.schedules) {
    const selection = source.selections[schedule.examShiftId];
    // A sealed version must match its immutable version ID, never just the exam subject or title.
    const matches = versionId
      ? sameId(selection?.versionId, versionId)
      : sameId(schedule.examPaperId, paperId);
    if (!matches) continue;
    const key = schedule.examShiftId || schedule.examScheduleId;
    const existing = groups.get(key);
    if (existing) {
      if (schedule.roomName && !existing.rooms.includes(schedule.roomName)) existing.rooms.push(schedule.roomName);
      continue;
    }
    groups.set(key, {
      shiftId: schedule.examShiftId,
      name: schedule.examName ?? "Unnamed exam shift",
      startsAt: schedule.startsAt,
      status: schedule.status,
      consumed: Boolean(selection?.consumedAt),
      released: Boolean(selection?.releasedAt),
      rooms: schedule.roomName ? [schedule.roomName] : [],
    });
  }
  return [...groups.values()].sort((a, b) => b.startsAt.localeCompare(a.startsAt));
}
