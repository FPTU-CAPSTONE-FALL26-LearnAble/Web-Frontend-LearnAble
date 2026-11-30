import { Ban, CalendarCheck, CircleCheck, CircleHelp, DoorOpen } from "lucide-react";
import type { ExamSchedule } from "@/api/exams";
import { vi } from "@/shared/strings/vi";

const icons: Record<ExamSchedule["status"], typeof Ban> = {
  Draft: CircleHelp,
  Published: CalendarCheck,
  Open: DoorOpen,
  Closed: CircleCheck,
  Cancelled: Ban,
};

/**
 * Status in words and an icon inside a bordered tag, the same tag as on the
 * Results page. It never relies on colour, so it reads in every contrast theme.
 */
export function ScheduleStatus({ status }: { status: ExamSchedule["status"] }) {
  const Icon = icons[status];
  return (
    <span className="inline-flex w-fit items-center gap-2 rounded-md border-2 border-foreground px-3 py-1 text-base font-extrabold tracking-wide uppercase">
      <Icon aria-hidden className="size-5 shrink-0" strokeWidth={2.5} />
      {vi.schedule.status[status]}
    </span>
  );
}
