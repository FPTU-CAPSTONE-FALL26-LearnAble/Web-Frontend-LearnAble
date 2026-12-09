import { describe, expect, it } from "vitest";
import type { ExamSchedule } from "@/api/exams";
import type { ExamGradebook } from "@/api/grading";
import {
  isScheduleEligible,
  hasGradingResults,
} from "./GradingScheduleQueue";

const now = new Date("2026-11-23T10:00:00Z");
const schedule = (values: Partial<ExamSchedule> = {}) =>
  ({
    startsAt: "2026-11-22T08:00:00Z",
    endsAt: "2026-11-22T09:30:00Z",
    status: "Closed",
    ...values,
  }) as ExamSchedule;
const gradebook = (values: Partial<ExamGradebook> = {}) =>
  ({
    submitted: 2,
    ungraded: 1,
    needsManual: 1,
    unreviewed: 1,
    unconfirmedMarking: 0,
    pendingIntegrityReviews: 0,
    canRelease: false,
    releasedAt: null,
    ...values,
  }) as ExamGradebook;

describe("grading schedule queue", () => {
  it("keeps completed schedules, including earlier semesters", () => {
    expect(isScheduleEligible(schedule(), undefined, now)).toBe(true);
    expect(
      isScheduleEligible(schedule({ status: "Cancelled" }), undefined, now),
    ).toBe(false);
    expect(
      isScheduleEligible(
        schedule({ status: "Open", endsAt: "2026-11-24T09:30:00Z" }),
        undefined,
        now,
      ),
    ).toBe(false);
  });

  it("includes graded and published results while hiding empty gradebooks", () => {
    expect(hasGradingResults(gradebook())).toBe(true);
    expect(hasGradingResults(gradebook({ ungraded: 0, needsManual: 0, unreviewed: 0, canRelease: true }))).toBe(true);
    expect(hasGradingResults(gradebook({ releasedAt: now.toISOString() }))).toBe(
      true,
    );
    expect(hasGradingResults(gradebook({ submitted: 0 }))).toBe(false);
  });
  it("keeps ended rooms with enrollments and no submitted attempts available for finalization", () => {
    expect(hasGradingResults(gradebook({ registered: 3, submitted: 0, absent: 2 }))).toBe(true);
    expect(hasGradingResults(gradebook({ registered: 0, submitted: 0 }))).toBe(false);
  });
});
