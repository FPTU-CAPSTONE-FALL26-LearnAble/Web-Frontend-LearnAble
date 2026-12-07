import { describe, expect, it } from "vitest";
import type { SealedPaper } from "@/api/exams";
import { paperPackageState } from "./paperPackageState";
const packages = [{ paperId: "paper-a", versionNumber: 1, versionId: "sealed-a", sealedAt: "2026-12-06" }] as SealedPaper[];
describe("paper package identity", () => {
  it("matches paper ID and exact version", () => expect(paperPackageState({ examPaperId: "PAPER-A", version: 1 }, packages)?.versionId).toBe("sealed-a"));
  it("keeps newer drafts separate from historical sealed versions", () => expect(paperPackageState({ examPaperId: "paper-a", version: 2 }, packages)).toBeUndefined());
  it("does not confuse two papers sharing a title or version number", () => expect(paperPackageState({ examPaperId: "paper-b", version: 1 }, packages)).toBeUndefined());
});
