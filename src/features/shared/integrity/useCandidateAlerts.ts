import { useQueries, useQuery } from "@tanstack/react-query";
import {
  getAttemptIntegrity,
  getExamMonitoring,
  getScheduleIntegrityReviews,
} from "@/api/examOperations";
import { candidateAlert, type CandidateAlert } from "./candidateAlert";

async function scheduleReviews(scheduleId: string) {
  const first = await getScheduleIntegrityReviews(scheduleId, {
    Page: 1,
    PageSize: 100,
  });
  const items = [...first.items];
  for (let page = 2; page <= first.totalPages; page++)
    items.push(
      ...(
        await getScheduleIntegrityReviews(scheduleId, {
          Page: page,
          PageSize: 100,
        })
      ).items,
    );
  return items;
}
async function reportHistory(attemptId: string) {
  const first = await getAttemptIntegrity(attemptId);
  const items = [...first.events.items];
  for (let page = 2; page <= first.events.totalPages; page++)
    items.push(...(await getAttemptIntegrity(attemptId, page)).events.items);
  return { ...first, events: { ...first.events, items } };
}
export function useCandidateAlerts(scheduleId: string, enabled = true) {
  const monitoring = useQuery({
    queryKey: ["examiner", "monitoring", scheduleId],
    queryFn: () => getExamMonitoring(scheduleId),
    enabled: enabled && Boolean(scheduleId),
    refetchInterval: 10_000,
    retry: false,
    meta: { silent: true },
  });
  const integrity = useQuery({
    queryKey: ["candidate-alerts", scheduleId],
    queryFn: () => scheduleReviews(scheduleId),
    enabled: enabled && Boolean(scheduleId),
    refetchInterval: 10_000,
    retry: false,
    meta: { silent: true },
  });
  const pending = (integrity.data ?? []).filter(
    (item) => item.status === "PendingReview",
  );
  const histories = useQueries({
    queries: pending.map((item) => ({
      queryKey: ["candidate-alert-history", item.attemptId, item.revision],
      queryFn: () => reportHistory(item.attemptId),
      staleTime: 30_000,
      enabled,
      retry: false,
      meta: { silent: true },
    })),
  });
  const historyById = new Map(
    pending.map((item, index) => [item.attemptId, histories[index]?.data]),
  );
  const reviewById = new Map(
    (integrity.data ?? []).map((item) => [item.attemptId, item]),
  );
  const alerts = new Map<string, CandidateAlert>();
  const students = monitoring.data?.students ?? [];
  for (const student of students)
    alerts.set(
      student.studentId,
      candidateAlert(
        student,
        reviewById.get(student.attemptId ?? ""),
        historyById.get(student.attemptId ?? ""),
      ),
    );
  for (const review of integrity.data ?? [])
    if (!alerts.has(review.studentId))
      alerts.set(
        review.studentId,
        candidateAlert(undefined, review, historyById.get(review.attemptId)),
      );
  return {
    monitoring,
    alerts,
    students,
    error: integrity.error || histories.find((query) => query.isError)?.error,
  };
}
