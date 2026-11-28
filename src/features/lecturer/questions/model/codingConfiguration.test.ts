import { codingConfiguration, loadCodingConfiguration } from "./codingConfiguration";
import { createCodingTestCase, createDraft, draftKey, readDraft, validateDraft } from "./index";

function draft() {
  const value = createDraft("code", { examTypeId: "final", course: "CSD201", topic: "Arrays", content: "Add the values.", points: "3", difficulty: "Easy" });
  if (value.type !== "code") throw new Error("Expected Coding draft");
  return { ...value, starterCode: "int main(void) { return 0; }" };
}

it("keeps every case, order, weight, whitespace and saved limits when editing", () => {
  const configuration = {
    inputDescription: "Read n values.", outputDescription: "Print their sum.", constraints: "n <= 100", starterCodes: { "c-gcc-9.2.0": "int main(void) { return 0; }" }, cpuSeconds: 1, wallSeconds: 3, memoryKb: 65536,
    testCases: Array.from({ length: 20 }, (_, i) => ({ input: ` ${i}\n`, expectedOutput: `${i}\n`, weight: i + 1, isPublic: i % 3 === 0 })),
  };
  const loaded = loadCodingConfiguration(draft(), configuration);
  const saved = codingConfiguration(loaded);
  expect(saved.testCases).toEqual(configuration.testCases);
  expect(saved.cpuSeconds).toBe(1);
  expect(saved.wallSeconds).toBe(3);
  expect(saved.inputDescription).toBe(configuration.inputDescription);
  expect(saved.starterCodes).toEqual(configuration.starterCodes);
  expect(saved.testCases.every((test) => !("id" in test))).toBe(true);
});

it("validates BE case limits and weights and permits empty standard input/output", () => {
  const value = draft();
  expect(validateDraft(value, false)).toEqual([]);
  value.testCases[1].weight = 1.5;
  expect(validateDraft(value, false)).toContain("Test case 2: weight must be a whole number from 1 to 10,000.");
  value.testCases[1].weight = 10001;
  expect(validateDraft(value, false)).toContain("Test case 2: weight must be a whole number from 1 to 10,000.");
  value.testCases = Array.from({ length: 21 }, () => createCodingTestCase(true));
  expect(validateDraft(value, false)).toContain("Provide between 2 and 20 test cases.");
  expect(validateDraft(value, false)).toContain("Include at least one public and one hidden test case.");
  value.testCases = [{ ...createCodingTestCase(true), input: "x".repeat(8193) }, { ...createCodingTestCase(false), expectedOutput: "\0" }];
  expect(validateDraft(value, false).filter((error) => error.includes("without null characters"))).toHaveLength(2);
});

it("restores legacy drafts as two cases and retains new multi-case drafts", () => {
  const value = draft();
  const legacy = { ...value, testCases: undefined };
  localStorage.setItem(draftKey("migration", "exam"), JSON.stringify({ ...legacy, testInput: "1 2", expectedOutput: "3", hiddenTestInput: "5 6", hiddenExpectedOutput: "11" }));
  const restored = readDraft("migration", "exam");
  expect(restored?.type === "code" && restored.testCases.map(({ input, weight, isPublic }) => ({ input, weight, isPublic }))).toEqual([{ input: "1 2", weight: 50, isPublic: true }, { input: "5 6", weight: 50, isPublic: false }]);
  value.testCases.push({ ...createCodingTestCase(false), input: "10", weight: 8 });
  localStorage.setItem(draftKey("new", "exam"), JSON.stringify(value));
  expect(readDraft("new", "exam")).toEqual(value);
});
