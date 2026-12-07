import { Ban, CalendarCheck, CircleCheck, CircleHelp, DoorOpen } from "lucide-react";
import type { ExamSchedule } from "@/api/exams";
import { StatusTag, type StatusTone } from "@/features/shared/StatusTag";
import { vi } from "@/shared/strings/vi";

const icons: Record<ExamSchedule["status"], typeof Ban> = {
  Draft: CircleHelp,
  Published: CalendarCheck,
  Open: DoorOpen,
  Closed: CircleCheck,
  Cancelled: Ban,
};

/** An open room needs the student now; a scheduled exam is worth knowing; a finished one is done. */
const tones: Record<ExamSchedule["status"], StatusTone> = {
  Draft: "neutral",
  Published: "info",
  Open: "attention",
  Closed: "neutral",
  Cancelled: "negative",
};

/** Status in words and an icon, in the same tag as on the Results page. */
export function ScheduleStatus({ status }: { status: ExamSchedule["status"] }) {
  return (
    <StatusTag tone={tones[status]} icon={icons[status]}>
      {vi.schedule.status[status]}
    </StatusTag>
  );
}
