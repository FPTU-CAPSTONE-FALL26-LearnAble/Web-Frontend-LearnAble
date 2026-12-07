import { eligiblePackages, packageMatchProblem, requireSelectedPackage } from "./packageSelection";
import { ApiFailure } from "@/api/client";
import type { ExamSubject, SealedPaper } from "@/api/exams";
const api = vi.hoisted(() => ({ getExamSchedules: vi.fn(), getExamSubject: vi.fn(), getSealedExamPaper: vi.fn(), getSharedExamShift: vi.fn(), getShiftPaperSelection: vi.fn() }));
vi.mock("@/api/exams", () => api);
const configuration = { examSubjectId: "configuration-fe", subjectId: "csd", semesterId: "fall", examTypeId: "fe" } as ExamSubject;
const paper = { ...configuration, versionId: "version-1", paperId: "paper-1", versionNumber: 1, publishedToPoolAt: "2026-12-01", sealedAt: "2026-12-01", totalScore: 8, questionCount: 8, status: "Available", name: "Misleading PE name" } as SealedPaper;
beforeEach(() => {
  vi.resetAllMocks();
  api.getSharedExamShift.mockResolvedValue({ shiftId: "shift", examSubjectId: configuration.examSubjectId, eTag: "fresh" });
  api.getShiftPaperSelection.mockResolvedValue({ shiftId: "shift", versionId: "version-1", releasedAt: null });
  api.getExamSubject.mockResolvedValue(configuration);
  api.getSealedExamPaper.mockResolvedValue(paper);
});
it("uses IDs rather than FE/PE text in a package name", () => {
  expect(packageMatchProblem(configuration, paper)).toBeNull();
  expect(packageMatchProblem(configuration, { ...paper, name: "Final FE", examTypeId: "pe" })).toMatch(/exam type/);
});
it.each(["subjectId", "semesterId", "examTypeId"] as const)("rejects a mismatched or missing %s", (field) => {
  expect(packageMatchProblem(configuration, { ...paper, [field]: "other" })).toBeTruthy();
  expect(packageMatchProblem(configuration, { ...paper, [field]: "" })).toMatch(/could not be verified/);
  expect(packageMatchProblem({ ...configuration, [field]: "" }, paper)).toMatch(/could not be verified/);
});
it("allows a compatible package from another reference configuration, but excludes unavailable versions", () => {
  const compatible = { ...paper, versionId: "another-fe", examSubjectId: "another-configuration" };
  expect(eligiblePackages(configuration, [paper, paper, compatible, { ...paper, versionId: "pe", examTypeId: "pe" }, { ...paper, versionId: "reserved", status: "Reserved" }, { ...paper, versionId: "used", status: "Consumed" }, { ...paper, versionId: "withdrawn", publishedToPoolAt: null }])).toEqual([paper, compatible]);
});
it.each(["durationMinutes", "passScore", "totalScore", "scoringPolicy", "cameraRequired"] as const)("refuses a package with a different %s", (field) => {
  const expected = field === "cameraRequired" ? true : field === "scoringPolicy" ? "AllOrNothing" : 10;
  const actual = field === "cameraRequired" ? false : field === "scoringPolicy" ? "Partial" : 20;
  expect(packageMatchProblem({ ...configuration, [field]: expected }, { ...paper, [field]: actual })).toMatch(/exam rules/);
});
it("requires Available status instead of treating Sealed as unused", () => {
  const sealed = { ...paper, status: "Sealed" };
  expect(eligiblePackages(configuration, [sealed, { ...sealed, versionId: "private", publishedToPoolAt: null }])).toEqual([]);
});
it("resolves an attached version directly even after it leaves the available pool", async () => {
  api.getSealedExamPaper.mockResolvedValue({ ...paper, status: "Consumed" });
  expect((await requireSelectedPackage("shift", "version-1")).paper.status).toBe("Consumed");
  expect(api.getSealedExamPaper).toHaveBeenCalledWith("version-1");
});
it("verifies a frozen configuration after the editable configuration returns 404", async () => {
  api.getExamSubject.mockRejectedValue(new ApiFailure({ kind: "not_found" }));
  const verified = await requireSelectedPackage("shift", "version-1");
  expect(verified.configuration.examSubjectId).toBe(paper.examSubjectId);
});
it("uses the sealed snapshot when the server requests the immutable version endpoint", async () => {
  api.getExamSubject.mockRejectedValue(new ApiFailure({ kind: "server", status: 409 }, "Use the immutable version endpoint for a sealed paper."));
  expect((await requireSelectedPackage("shift", "version-1")).configuration.examSubjectId).toBe(paper.examSubjectId);
});
it("does not bypass permission or connection failures with snapshot data", async () => {
  api.getExamSubject.mockRejectedValue(new Error("Unavailable"));
  await expect(requireSelectedPackage("shift")).rejects.toThrow("Unavailable");
});
it.each([
  { shiftId: "other", versionId: "version-1" },
  { shiftId: "shift", versionId: "version-2" },
  { shiftId: "shift", versionId: "version-1", releasedAt: "2026-12-06" },
  null,
])("refuses stale, foreign or released selection %#", async (selection) => {
  api.getShiftPaperSelection.mockResolvedValue(selection);
  await expect(requireSelectedPackage("shift", "version-1")).rejects.toThrow();
});
it("refuses an endpoint returning a different version or configuration", async () => {
  api.getSealedExamPaper.mockResolvedValue({ ...paper, versionId: "wrong" });
  await expect(requireSelectedPackage("shift")).rejects.toThrow(/changed/);
  api.getSealedExamPaper.mockResolvedValue(paper);
  api.getExamSubject.mockResolvedValue({ ...configuration, examSubjectId: "wrong" });
  await expect(requireSelectedPackage("shift")).rejects.toThrow(/changed/);
});
it("refuses unavailable metadata and a newly changed exam type", async () => {
  api.getSealedExamPaper.mockRejectedValueOnce(new Error("Offline"));
  await expect(requireSelectedPackage("shift")).rejects.toThrow("Offline");
  api.getExamSubject.mockResolvedValue({ ...configuration, examTypeId: "pe" });
  await expect(requireSelectedPackage("shift")).rejects.toThrow(/exam type/);
});
