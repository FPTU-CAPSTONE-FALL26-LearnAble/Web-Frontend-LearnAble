import { getExamSchedule, getSharedExamShift } from "@/api/exams";
import { assignAttemptGrader, getAttemptGrading, getExamGradebook, getGraderCandidates, getScheduleGradingAssignments } from "@/api/grading";
import { applyShiftAssignment, commonGraders, loadShiftGrading, planShiftAssignment, type GradingRoom } from "./shiftGrading";
vi.mock("@/api/exams", () => ({ getExamSchedule: vi.fn(), getSharedExamShift: vi.fn() }));
vi.mock("@/api/grading", () => ({ assignAttemptGrader: vi.fn(), getAttemptGrading: vi.fn(), getExamGradebook: vi.fn(), getGraderCandidates: vi.fn(), getScheduleGradingAssignments: vi.fn() }));
const candidate = (id: string) => ({ lecturerId: id, fullName: id, userCode: id, departmentId: null });
const row = (id: string, values = {}) => ({ enrollmentId: id, attemptId: id, fullName: `Student ${id}`, userCode: id, attemptStatus: "Submitted", requiresMarkingConfirmation: true, markingCompletedAt: null, integrityStatus: null, lecturerId: null, ...values }) as GradingRoom["rows"][number];
const assignment = (id: string, lecturerId: string) => ({ attemptId: id, lecturerId, revision: `revision-${id}` }) as GradingRoom["assignments"][number];
const room = (id: string, rows: GradingRoom["rows"], assignments: GradingRoom["assignments"] = []): GradingRoom => ({ id, name: `Room ${id}`, released: false, cancelled: false, rows, assignments, candidates: [candidate("l1"), candidate("l2")] });
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(assignAttemptGrader).mockResolvedValue(undefined);
  vi.mocked(getAttemptGrading).mockResolvedValue({ attemptStatus: "Submitted", markingCompletedAt: null } as Awaited<ReturnType<typeof getAttemptGrading>>);
});
it("splits all rooms evenly with a deterministic plan", () => {
  const rooms = [room("r2", [row("a4"), row("a5")]), room("r1", [row("a1"), row("a2"), row("a3")])];
  const plan = planShiftAssignment(rooms, ["l2", "l1"], false);
  expect(plan.distribution.map((item) => item.total)).toEqual([3, 2]);
  expect(plan.changes).toHaveLength(5);
  expect(new Set(plan.changes.map((item) => item.attemptId)).size).toBe(5);
  expect(plan.signature).toBe(planShiftAssignment([...rooms].reverse(), ["l1", "l2"], false).signature);
});
it("gives one lecturer every unassigned Essay attempt across all rooms", () => {
  const plan = planShiftAssignment([room("r1", [row("a1")]), room("r2", [row("a2")])], ["l1"], false);
  expect(plan.changes.map((item) => item.lecturerId)).toEqual(["l1", "l1"]);
  expect(plan.changes.every((item) => item.revision === "00000000-0000-0000-0000-000000000000")).toBe(true);
});
it("keeps existing graders and balances new work against their pending workload", () => {
  const rows = [row("a1", { lecturerId: "l1" }), row("a2", { lecturerId: "l1" }), row("a3"), row("a4"), row("a5"), row("a6")];
  const plan = planShiftAssignment([room("r1", rows, [assignment("a1", "l1"), assignment("a2", "l1")])], ["l1", "l2"], false);
  expect(plan.preserved).toBe(2);
  expect(plan.changes).toHaveLength(4);
  expect(plan.distribution.map((item) => item.total)).toEqual([3, 3]);
});
it("excludes confirmed, non-Essay, unsubmitted, blocked, cancelled and released work", () => {
  const rows = [row("ok"), row("confirmed", { markingCompletedAt: "2026-01-01" }), row("coding", { requiresMarkingConfirmation: false }), row("active", { attemptStatus: "InProgress" }), row("pending", { integrityStatus: "PendingReview" }), row("invalid", { integrityStatus: "Invalidated" })];
  const released = { ...room("r2", [row("released")]), released: true };
  const cancelled = { ...room("r3", [row("cancelled")]), cancelled: true };
  expect(planShiftAssignment([room("r1", rows), released, cancelled], ["l1"], true).changes.map((item) => item.attemptId)).toEqual(["ok"]);
});
it("requires a lecturer eligible in every active room", () => {
  const rooms = [room("r1", [row("a1")]), { ...room("r2", [row("a2")]), candidates: [candidate("l1")] }];
  expect(commonGraders(rooms).map((item) => item.lecturerId)).toEqual(["l1"]);
  expect(() => planShiftAssignment(rooms, ["l2"], false)).toThrow(/eligible/);
});
it("requires a reason for changing existing graders and uses their exact revision", async () => {
  const plan = planShiftAssignment([room("r1", [row("a1", { lecturerId: "l2" })], [assignment("a1", "l2")])], ["l1"], true);
  await expect(applyShiftAssignment(plan, " ")).rejects.toThrow(/reason/);
  expect(assignAttemptGrader).not.toHaveBeenCalled();
  await applyShiftAssignment(plan, "Redistribute workload");
  expect(assignAttemptGrader).toHaveBeenCalledWith("a1", "revision-a1", { lecturerId: "l1", note: "Redistribute workload" });
});
it("reports partial failures and never repeats successful requests", async () => {
  const plan = planShiftAssignment([room("r1", [row("a1"), row("a2"), row("a3")])], ["l1"], false);
  vi.mocked(assignAttemptGrader).mockRejectedValueOnce(new Error("Revision changed"));
  vi.mocked(getAttemptGrading).mockResolvedValueOnce({ attemptStatus: "Submitted" } as Awaited<ReturnType<typeof getAttemptGrading>>).mockResolvedValueOnce({ attemptStatus: "Submitted", markingCompletedAt: "now" } as Awaited<ReturnType<typeof getAttemptGrading>>);
  const result = await applyShiftAssignment(plan, "");
  expect(result.assigned).toBe(1);
  expect(result.failed.map((item) => item.assignment.attemptId)).toEqual(["a1", "a2"]);
  expect(assignAttemptGrader).toHaveBeenCalledTimes(2);
  expect(assignAttemptGrader).not.toHaveBeenCalledWith("a2", expect.anything(), expect.anything());
});
it("refuses an assigned row whose revision was not loaded", () => {
  expect(() => planShiftAssignment([room("r1", [row("a1", { lecturerId: "l2" })])], ["l1"], true)).toThrow(/details changed/);
});
it("loads unassigned attempts from every gradebook page and keeps all shift rooms", async () => {
  vi.mocked(getExamSchedule).mockImplementation(async (id) => ({ examScheduleId: id, examShiftId: "shift", roomName: id, status: "Closed" }) as Awaited<ReturnType<typeof getExamSchedule>>);
  vi.mocked(getSharedExamShift).mockResolvedValue({ shiftId: "shift", name: "Exam", scheduleIds: ["r1", "r2"] } as Awaited<ReturnType<typeof getSharedExamShift>>);
  vi.mocked(getExamGradebook).mockImplementation(async (id, page = 1) => ({ releasedAt: null, results: { items: [row(`${id}-${page}`)], totalPages: 2 } }) as Awaited<ReturnType<typeof getExamGradebook>>);
  vi.mocked(getScheduleGradingAssignments).mockResolvedValue({ items: [], pageNumber: 1, pageSize: 100, totalCount: 0, totalPages: 0, hasPreviousPage: false, hasNextPage: false });
  vi.mocked(getGraderCandidates).mockResolvedValue({ items: [candidate("l1")] } as Awaited<ReturnType<typeof getGraderCandidates>>);
  const context = await loadShiftGrading("r1");
  expect(context.rooms).toHaveLength(2);
  expect(planShiftAssignment(context.rooms, ["l1"], false).changes).toHaveLength(4);
  expect(getExamGradebook).toHaveBeenCalledWith("r2", 2, 100);
});
it("fails the full read if any room cannot be loaded", async () => {
  vi.mocked(getExamSchedule).mockResolvedValue({ examShiftId: "shift" } as Awaited<ReturnType<typeof getExamSchedule>>);
  vi.mocked(getSharedExamShift).mockResolvedValue({ scheduleIds: ["r1", "r2"] } as Awaited<ReturnType<typeof getSharedExamShift>>);
  vi.mocked(getExamGradebook).mockRejectedValue(new Error("Offline"));
  await expect(loadShiftGrading("r1")).rejects.toThrow("Offline");
});
