import { describe, expect, it } from "vitest";
import { formatNarrationText } from "./formatNarrationText";

describe("formatNarrationText", () => {
  it("separates common PDF headings and sentences without changing spoken characters", () => {
    const raw = "LearnAble | CSD201 upload testPage 1 of 3CSD201 / DATA STRUCTURES AND ALGORITHMSArrays and Algorithmic ComplexityThree-page practice handout for testing audio narration.Learning goalsExplain how an array stores values.1. ArraysAn array stores elements.";
    const formatted = formatNarrationText(raw);
    expect(formatted).toContain("test\n\nPage 1 of 3\n\nCSD201");
    expect(formatted).toContain("ALGORITHMS\n\nArrays");
    expect(formatted).toContain("Complexity\n\nThree-page");
    expect(formatted).toContain("Learning goals\n\nExplain");
    expect(formatted.replace(/\s/gu, "")).toBe(raw.replace(/\s/gu, ""));
  });

  it("preserves paragraphs already edited by the lecturer", () => {
    expect(formatNarrationText("First paragraph.\n\nSecond paragraph.")).toBe("First paragraph.\n\nSecond paragraph.");
  });
});
