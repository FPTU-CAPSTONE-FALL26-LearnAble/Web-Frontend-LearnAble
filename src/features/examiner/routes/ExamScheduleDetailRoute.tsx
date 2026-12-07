import { useQuery } from "@tanstack/react-query";
import { Navigate, useParams } from "react-router";
import { getExamSchedule } from "@/api/exams";
import { Button } from "@/shared/ui/primitives/button";

/** Preserve old room links while making the shared shift the canonical detail page. */
export function ExamScheduleDetailRoute() {
  const { scheduleId = "" } = useParams();
  const room = useQuery({ queryKey: ["examiner", "shared-room", scheduleId, "schedule"], queryFn: () => getExamSchedule(scheduleId), enabled: Boolean(scheduleId) });
  if (room.isPending) return <p role="status">Loading exam room…</p>;
  if (room.isError || !room.data) return <div role="alert"><p>This exam room could not be loaded.</p><Button size="exam-compact" variant="outline" onClick={() => void room.refetch()}>Retry</Button></div>;
  return <Navigate replace to={`/examiner/schedule/shared/${encodeURIComponent(room.data.examShiftId)}?room=${encodeURIComponent(scheduleId)}`} />;
}
