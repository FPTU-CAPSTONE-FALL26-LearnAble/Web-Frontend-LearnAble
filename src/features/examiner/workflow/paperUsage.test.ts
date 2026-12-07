import { describe, expect, it, vi } from "vitest";
import type { ExamSchedule, ShiftPaperSelection } from "@/api/exams";
const api = vi.hoisted(() => ({ getExamSchedules: vi.fn(), getShiftPaperSelection: vi.fn() }));
vi.mock("@/api/exams", () => api);
import { findPaperUsage, getPaperUsageSource } from "./paperUsage";
const schedule = (overrides = {}) => ({ examScheduleId: "room-a", examShiftId: "shift-a", examPaperId: "paper-a", examName: "CSD201 Final", startsAt: "2026-12-07T01:00:00Z", status: "Closed", roomName: "A", ...overrides }) as ExamSchedule;
const selection = (versionId: string) => ({ versionId, consumedAt: "2026-12-07", releasedAt: null }) as ShiftPaperSelection;
describe("paper exam usage", () => {
  it("matches the immutable sealed version and combines rooms of one shift", () => {
    const source = { schedules: [schedule(), schedule({ examScheduleId: "room-b", roomName: "B" }), schedule({ examShiftId: "shift-b" })], selections: { "shift-a": selection("VERSION-A"), "shift-b": selection("version-b") } };
    const rows = findPaperUsage(source, "paper-a", "version-a");
    expect(rows).toHaveLength(1); expect(rows[0]).toMatchObject({ name: "CSD201 Final", rooms: ["A", "B"], consumed: true });
    expect(findPaperUsage(source, "paper-a", "version-new")).toHaveLength(0);
  });
  it("supports direct assignment and preserves released links as history", () => {
    const source = { schedules: [schedule()], selections: { "shift-a": { ...selection("version-a"), consumedAt: null, releasedAt: "2026-12-07" } } };
    expect(findPaperUsage(source, "paper-a", "version-a")[0]).toMatchObject({ released: true, consumed: false });
    expect(findPaperUsage(source, "paper-a")).toHaveLength(1);
    expect(findPaperUsage(source, "another-paper")).toHaveLength(0);
  });
  it("reads every schedule page but checks one selection per shift", async () => {
    api.getExamSchedules.mockImplementation(async ({ Page }) => ({ items: [schedule({ examScheduleId: `room-${Page}` })], pageNumber: Page, pageSize: 100, totalCount: 2, totalPages: 2, hasPreviousPage: Page > 1, hasNextPage: Page < 2 }));
    api.getShiftPaperSelection.mockResolvedValue(selection("version-a"));
    const source = await getPaperUsageSource();
    expect(source.schedules).toHaveLength(2);
    expect(api.getShiftPaperSelection).toHaveBeenCalledTimes(1);
    expect(api.getShiftPaperSelection).toHaveBeenCalledWith("shift-a", true);
    expect(api.getExamSchedules).toHaveBeenCalledWith({ Page: 2, PageSize: 100 });
  });
  it("propagates permission failures rather than reporting never used", async () => {
    api.getExamSchedules.mockRejectedValueOnce(new Error("Forbidden"));
    await expect(getPaperUsageSource()).rejects.toThrow("Forbidden");
  });
});
