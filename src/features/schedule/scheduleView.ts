import { localDateFormat } from "@/shared/strings/catalog";
import type { MyExamSchedule } from "@/api/exams";

const dateFormat = localDateFormat({
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const timeFormat = localDateFormat({
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** "Monday 23 November 2026", in the device's time zone. */
export const formatExamDate = (iso: string) => dateFormat.format(new Date(iso));
/** "07:30", in the device's time zone. */
export const formatExamTime = (iso: string) => timeFormat.format(new Date(iso));

/**
 * Splits a student's exams into the ones still ahead (soonest first) and the
 * ones behind them (most recent first). An exam stays "upcoming" until it has
 * ended, so a running exam is not hidden under past exams.
 */
export function groupSchedules(items: MyExamSchedule[], now: number = Date.now()) {
  const time = (item: MyExamSchedule, key: "startsAt" | "endsAt") =>
    new Date(item.schedule[key]).getTime();
  const isPast = (item: MyExamSchedule) =>
    item.schedule.status === "Closed" || time(item, "endsAt") < now;
  return {
    upcoming: items
      .filter((item) => !isPast(item))
      .sort((a, b) => time(a, "startsAt") - time(b, "startsAt")),
    past: items
      .filter(isPast)
      .sort((a, b) => time(b, "startsAt") - time(a, "startsAt")),
  };
}

export type ExamWhen =
  | { kind: "now" }
  | { kind: "today" }
  | { kind: "tomorrow" }
  | { kind: "days"; days: number };

const startOfDay = (time: number) => {
  const date = new Date(time);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
};

/**
 * When an exam is, in the words a student would use: "Happening now",
 * "Today", "Tomorrow" or "In 3 days". Null once it has ended. Counted in
 * calendar days of the device's time zone, not in 24-hour blocks.
 */
export function examWhen(startsAt: string, endsAt: string, now: number = Date.now()): ExamWhen | null {
  const start = new Date(startsAt).getTime();
  const end = new Date(endsAt).getTime();
  if (end < now) return null;
  if (start <= now) return { kind: "now" };
  const days = Math.round((startOfDay(start) - startOfDay(now)) / 86_400_000);
  if (days <= 0) return { kind: "today" };
  if (days === 1) return { kind: "tomorrow" };
  return { kind: "days", days };
}

/** Length of an exam in whole minutes. */
export const examMinutes = (startsAt: string, endsAt: string) =>
  Math.max(0, Math.round((new Date(endsAt).getTime() - new Date(startsAt).getTime()) / 60_000));
