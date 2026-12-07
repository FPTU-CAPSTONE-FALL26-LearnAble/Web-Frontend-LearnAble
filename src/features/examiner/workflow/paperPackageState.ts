import type { SealedPaper } from "@/api/exams";
/** Match immutable identity and version, never title/code or another draft version. */
export function paperPackageState(paper: { examPaperId: string; version: number }, packages: SealedPaper[]) {
  return packages.filter(item => item.paperId.toLowerCase() === paper.examPaperId.toLowerCase() && item.versionNumber === paper.version)
    .sort((a, b) => b.sealedAt.localeCompare(a.sealedAt))[0];
}
