import { getExamSchedules, type ExamSchedule } from "@/api/exams";

export async function getMonitoringSchedules() {
  const items: ExamSchedule[] = [];
  let pageNumber = 1;
  let hasNextPage = true;
  while (hasNextPage) {
    const page = await getExamSchedules({ Page: pageNumber, PageSize: 100 });
    items.push(...page.items);
    hasNextPage = page.hasNextPage;
    pageNumber += 1;
  }
  return { items };
}
