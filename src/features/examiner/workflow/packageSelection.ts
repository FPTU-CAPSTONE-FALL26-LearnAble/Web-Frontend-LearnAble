import {
  getExamSubject, getSealedExamPaper, getSharedExamShift, getShiftPaperSelection,
  type ExamSubject, type SealedPaper, type SharedExamShift, type ShiftPaperSelection,
} from "@/api/exams";
import { ApiFailure } from "@/api/client";

type Configuration = Pick<ExamSubject, "examSubjectId" | "subjectId" | "semesterId" | "examTypeId"> & Partial<Pick<SealedPaper, "durationMinutes" | "passScore" | "scoringPolicy" | "cameraRequired" | "totalScore">>;
export function sealedConfiguration(paper: SealedPaper) {
  return { examSubjectId: paper.examSubjectId, subjectId: paper.subjectId, semesterId: paper.semesterId, examTypeId: paper.examTypeId, name: paper.name, durationMinutes: paper.durationMinutes, passScore: paper.passScore, totalScore: paper.totalScore, scoringPolicy: paper.scoringPolicy, cameraRequired: paper.cameraRequired };
}
export async function resolveSchedulingConfiguration(id: string, papers: SealedPaper[]) {
  try { return await getExamSubject(id); }
  catch (error) {
    const immutableEndpoint = error instanceof ApiFailure && error.detail.kind === "server" && error.detail.status === 409 && /immutable version endpoint/i.test(error.serverMessage ?? error.detail.message ?? "");
    if (!(error instanceof ApiFailure) || error.detail.kind !== "not_found" && !immutableEndpoint) throw error;
    const paper = papers.find((item) => sameId(item.examSubjectId, id));
    if (!paper) throw error;
    return sealedConfiguration(paper);
  }
}
const sameId = (a: string | undefined | null, b: string | undefined | null) =>
  Boolean(a?.trim() && b?.trim() && a.toLowerCase() === b.toLowerCase());
export function examRuleKey(configuration: Configuration & Partial<Pick<ExamSubject, "shuffleQuestions" | "shuffleOptions" | "cameraUnavailablePolicy">>) {
  return JSON.stringify([configuration.subjectId, configuration.semesterId, configuration.examTypeId, configuration.durationMinutes, configuration.totalScore, configuration.passScore, configuration.scoringPolicy, configuration.cameraRequired, configuration.shuffleQuestions, configuration.shuffleOptions, configuration.cameraUnavailablePolicy]);
}

/** The reference defines compatible rules, not the identity of the randomly chosen package.
 * Hidden policies (shuffle and camera fallback) are verified by BE, never guessed by FE. */
export function packageMatchProblem(configuration: Configuration, paper: SealedPaper): string | null {
  const checks = [
    ["subject", configuration.subjectId, paper.subjectId],
    ["semester", configuration.semesterId, paper.semesterId],
    ["exam type (FE/PE)", configuration.examTypeId, paper.examTypeId],
  ];
  for (const [label, expected, actual] of checks) {
    if (!expected?.trim() || !actual?.trim()) return `The package's ${label} could not be verified. Reload the package details before continuing.`;
    if (!sameId(expected, actual)) return `The selected package does not match this shift's ${label}. Publishing and opening are blocked. Contact the exam coordinator.`;
  }
  for (const field of ["durationMinutes", "passScore", "totalScore", "scoringPolicy", "cameraRequired"] as const) {
    if (configuration[field] != null && paper[field] != null && configuration[field] !== paper[field]) return "The selected package does not match the requested exam rules. Reload the shift before continuing.";
  }
  return null;
}

export function eligiblePackages(configuration: Configuration, papers: SealedPaper[]): SealedPaper[] {
  return [...new Map(papers.filter((paper) => paper.versionId && paper.publishedToPoolAt
    && paper.status?.toLowerCase() === "available" && !packageMatchProblem(configuration, paper))
    .map((paper) => [paper.versionId, paper])).values()];
}

export async function verifySelectedPackage(shift: SharedExamShift, selection: ShiftPaperSelection) {
  if (!sameId(selection.shiftId, shift.shiftId) || selection.releasedAt || !selection.versionId) {
    throw new Error("The attached package does not belong to this shift or has been released. Reload the shift before continuing.");
  }
  const paper = await getSealedExamPaper(selection.versionId);
  const configuration = await resolveSchedulingConfiguration(shift.examSubjectId, [paper]);
  if (!sameId(configuration.examSubjectId, shift.examSubjectId) || !sameId(paper.examSubjectId, shift.examSubjectId) || !sameId(paper.versionId, selection.versionId)) {
    throw new Error("The package or exam configuration changed. Reload and check the selected version before continuing.");
  }
  const problem = packageMatchProblem(configuration, paper);
  if (problem) throw new Error(problem);
  return { shift, selection, configuration, paper };
}

/** Fresh reads before writes; never trust a cached package or silently select another one. */
export async function requireSelectedPackage(shiftId: string, expectedVersionId?: string) {
  const [shift, selection] = await Promise.all([getSharedExamShift(shiftId), getShiftPaperSelection(shiftId)]);
  if (!sameId(shift.shiftId, shiftId) || !selection) throw new Error("No verified package is attached. Reload the shift and attach a package before continuing.");
  if (expectedVersionId && !sameId(selection.versionId, expectedVersionId)) throw new Error("The selected package changed. Reload and review its name and version before continuing.");
  return verifySelectedPackage(shift, selection);
}
