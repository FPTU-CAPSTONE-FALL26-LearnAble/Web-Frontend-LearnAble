import { describe, expect, it } from "vitest";
import { createDraft } from "./index";
import { codingSpokenContent, questionListPrompt, questionPromptWithoutGeneratedDetails } from "./codingSpokenContent";

describe("coding question spoken content", () => {
  it("includes only public coding details and replaces them on later edits", () => {
    const base = createDraft("code");
    if (base.type !== "code") throw new Error("Expected a Coding draft");
    const draft = {
      ...base,
      content: "Find the largest value.",
      language: "python3",
      constraints: "At most 100 integers.",
      testCases: [
        { id: "public", input: "4 9 2", expectedOutput: "9", weight: 1, isPublic: true },
        { id: "hidden", input: "secret input", expectedOutput: "secret output", weight: 3, isPublic: false },
        { id: "public-2", input: "4 12 2", expectedOutput: "12", weight: 1, isPublic: true },
      ],
      starterCode: "print('starter')",
    };
    const spoken = codingSpokenContent(draft);
    expect(spoken).toContain("Language: Python 3.");
    expect(spoken).toContain("Sample expected output:\n9");
    expect(spoken).not.toContain("secret input");
    expect(spoken).toContain("Starter code:\nprint('starter')");
    expect(spoken).toContain("Input: Read from standard input.");
    expect(spoken).toContain("Output: Print to standard output.");
    expect(spoken).toContain("Constraints: At most 100 integers.");
    expect(spoken).toContain("Example 2:");
    expect(spoken).not.toContain("secret output");
    expect(questionPromptWithoutGeneratedDetails(spoken)).toBe(draft.content);
    expect(questionPromptWithoutGeneratedDetails(spoken.replace(/\n/g, "\r\n"))).toBe(draft.content);
    expect(questionPromptWithoutGeneratedDetails(spoken.replace(/\s+/g, " "))).toBe(draft.content);
    expect(questionListPrompt(spoken, "Coding")).toBe(draft.content);
    expect(questionListPrompt(spoken, "Essay")).toBe(spoken);
    expect(questionListPrompt(null, "Coding")).toBe("Question content unavailable");
    expect(codingSpokenContent({ ...draft, content: spoken, testCases: draft.testCases.map((test) => test.id === "public" ? { ...test, expectedOutput: "12" } : test) })).not.toContain("Sample expected output:\n9");
  });
});
