import { createCodingTestCase, createDraft, validateDraft } from "./index";
import { codingPointErrors, distributeCasePoints, pointWeights, pointUnits } from "./codingPoints";
import { codingConfiguration } from "./codingConfiguration";

it("turns decimal point allocations into exact integer ratios for the BE", () => {
  const draft = createDraft("code");
  if (draft.type !== "code") throw new Error("Expected coding draft");
  draft.points = "4";
  draft.testCases = [
    { ...createCodingTestCase(true), points: "0.5" },
    { ...createCodingTestCase(false), points: "1.25" },
    { ...createCodingTestCase(false), points: "2.25" },
  ];
  const saved = codingConfiguration(draft);
  expect(saved.testCases.map((test) => test.weight)).toEqual([2, 5, 9]);
  const total = saved.testCases.reduce((sum, test) => sum + test.weight, 0);
  expect(saved.testCases.map((test) => Number(draft.points) * test.weight / total)).toEqual([0.5, 1.25, 2.25]);
  expect(saved.testCases.every((test) => !("points" in test))).toBe(true);
});

it("blocks wrong totals, zero, excess decimals and unrepresentable splits", () => {
  const cases = [{ ...createCodingTestCase(true), points: "1" }, { ...createCodingTestCase(false), points: "1" }];
  expect(codingPointErrors(cases, "3")[0]).toContain("must add up to 3");
  expect(codingPointErrors([{ ...cases[0], points: "0" }, cases[1]], "1")[0]).toContain("at least 0.01");
  expect(pointUnits(".25")).toBe(25);
  expect(pointUnits("0.125")).toBeNull();
  expect(codingPointErrors([{ ...cases[0], points: "100.01" }, { ...cases[1], points: "0.01" }], "100.02")[0]).toContain("too precise");
});

it("distributes hundredths without losing a cent and preserves legacy ratios", () => {
  const cases = Array.from({ length: 3 }, (_, i) => createCodingTestCase(i === 0));
  const divided = distributeCasePoints(cases, "1");
  expect(divided.map((test) => test.points)).toEqual(["0.34", "0.33", "0.33"]);
  expect(codingPointErrors(divided, "1")).toEqual([]);
  expect(pointWeights(divided)).toEqual([34, 33, 33]);
  expect(codingPointErrors(cases, "1")).toEqual([]);
});

it("validates the allocated total again when the question maximum changes", () => {
  const draft = createDraft("code");
  if (draft.type !== "code") throw new Error("Expected coding draft");
  draft.points = "1";
  draft.testCases = distributeCasePoints(draft.testCases, "1");
  draft.points = "2";
  expect(validateDraft(draft, false)).toContain("Test case points total 1; they must add up to 2 question points.");
  expect(() => codingConfiguration(draft)).toThrow("must add up to 2");
});
