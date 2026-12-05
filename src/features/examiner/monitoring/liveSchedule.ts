type ScheduleWindow = {
  status: string;
  startsAt: string;
  endsAt: string;
  entryOpensAt?: string;
};

/** A stale Open status must not keep an ended schedule in live operations. */
export function isScheduleLive(schedule: ScheduleWindow, now: number) {
  const startsAt = Date.parse(schedule.startsAt);
  const endsAt = Date.parse(schedule.endsAt);
  return (
    schedule.status === "Open" &&
    Number.isFinite(startsAt) &&
    Number.isFinite(endsAt) &&
    startsAt <= now &&
    now < endsAt
  );
}

/** Published rooms remain visible after check-in closes while waiting for the paper to open. */
export function isScheduleMonitorable(schedule: ScheduleWindow, now: number) {
  const startsAt = Date.parse(schedule.startsAt);
  const endsAt = Date.parse(schedule.endsAt);
  const entryOpensAt = Date.parse(schedule.entryOpensAt ?? schedule.startsAt);
  return (schedule.status === "Published" || schedule.status === "Open") &&
    Number.isFinite(startsAt) && Number.isFinite(endsAt) && Number.isFinite(entryOpensAt) &&
    startsAt < endsAt && Math.min(startsAt, entryOpensAt) <= now && now < endsAt;
}
