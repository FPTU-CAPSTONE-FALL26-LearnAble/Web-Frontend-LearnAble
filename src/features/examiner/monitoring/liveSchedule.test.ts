import { describe, expect, it } from "vitest";
import { isScheduleLive, isScheduleMonitorable } from "./liveSchedule";

const now = Date.parse("2026-11-23T09:00:00Z");

describe("isScheduleMonitorable", () => {
  const schedule = { status: "Published", startsAt: "2026-11-23T09:30:00Z", endsAt: "2026-11-23T11:00:00Z", entryOpensAt: "2026-11-23T08:30:00Z" };
  it("includes published rooms during early check-in and while waiting for opening", () => {
    expect(isScheduleMonitorable(schedule, now)).toBe(true);
    expect(isScheduleMonitorable(schedule, Date.parse("2026-11-23T10:00:00Z"))).toBe(true);
    expect(isScheduleMonitorable({ ...schedule, status: "Open" }, now)).toBe(true);
  });
  it("excludes future, ended, draft, closed, cancelled and invalid rooms", () => {
    expect(isScheduleMonitorable(schedule, Date.parse("2026-11-23T08:29:59Z"))).toBe(false);
    for (const status of ["Published", "Open"]) {
      expect(isScheduleMonitorable({ ...schedule, status }, Date.parse(schedule.endsAt))).toBe(false);
    }
    for (const status of ["Draft", "Closed", "Cancelled"]) {
      expect(isScheduleMonitorable({ ...schedule, status }, now)).toBe(false);
    }
    expect(isScheduleMonitorable({ ...schedule, entryOpensAt: "invalid" }, now)).toBe(false);
    expect(isScheduleMonitorable({ ...schedule, endsAt: schedule.startsAt }, now)).toBe(false);
  });
});

describe("isScheduleLive", () => {
  it("shows only an open schedule inside its time window", () => {
    expect(
      isScheduleLive(
        {
          status: "Open",
          startsAt: "2026-11-23T08:00:00Z",
          endsAt: "2026-11-23T10:00:00Z",
        },
        now,
      ),
    ).toBe(true);
  });

  it("hides stale open schedules after their end time", () => {
    expect(
      isScheduleLive(
        {
          status: "Open",
          startsAt: "2026-11-17T08:00:00Z",
          endsAt: "2026-11-17T10:00:00Z",
        },
        now,
      ),
    ).toBe(false);
  });

  it("hides future, closed and invalid schedules", () => {
    expect(
      isScheduleLive(
        {
          status: "Open",
          startsAt: "2026-11-24T08:00:00Z",
          endsAt: "2026-11-24T10:00:00Z",
        },
        now,
      ),
    ).toBe(false);
    expect(
      isScheduleLive(
        {
          status: "Closed",
          startsAt: "2026-11-23T08:00:00Z",
          endsAt: "2026-11-23T10:00:00Z",
        },
        now,
      ),
    ).toBe(false);
    expect(
      isScheduleLive(
        { status: "Open", startsAt: "invalid", endsAt: "invalid" },
        now,
      ),
    ).toBe(false);
  });
});
