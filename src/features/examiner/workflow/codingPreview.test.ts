import { examPaperPreviewSchema } from "@/api/exams";
import { completeCodingPreview, needsCodingPreviewDetails } from "./codingPreview";

const preview = () => examPaperPreviewSchema.parse({ examPaperId: "paper", version: 1, durationMinutes: 90, totalScore: 2, questions: [
  { maxScore: 2, snapshot: { questionId: "palindrome", questionType: "Coding", content: "Compare letters without regard to case." } },
] });
const definition = { starterCodes: { "c-gcc-9.2.0": "#include <stdio.h>\nint main(void) {}" }, inputDescription: "One word.", outputDescription: "YES or NO.", constraints: "1..100 letters", cpuSeconds: 2, wallSeconds: 5, memoryKb: 128000, testCases: [
  { input: "Level\n", expectedOutput: "YES\n", weight: 1, isPublic: true },
  { input: "secret", expectedOutput: "private", weight: 1, isPublic: false },
] };
it("restores code, statement sections and public tests by question ID", () => {
  const paper = preview();
  expect(needsCodingPreviewDetails(paper.questions[0])).toBe(true);
  const result = completeCodingPreview(paper, new Map([["palindrome", definition]]));
  expect(result.questions[0].coding).toMatchObject({ starterCodes: definition.starterCodes, inputDescription: "One word.", outputDescription: "YES or NO.", testCases: [{ input: "Level\n", expectedOutput: "YES\n", isPublic: true }] });
  expect(JSON.stringify(result)).not.toContain("secret");
  expect(needsCodingPreviewDetails(result.questions[0])).toBe(false);
});
it("does not replace a frozen configuration with a newer bank version", () => {
  const paper = preview();
  paper.questions[0].coding = { starterCode: "frozen code", testCases: [{ input: "frozen", expectedOutput: "frozen result", isPublic: true }] };
  expect(completeCodingPreview(paper, new Map([["palindrome", definition]])).questions[0].coding).toBe(paper.questions[0].coding);
});
it("never matches definitions to a different question's position", () => {
  const paper = preview();
  expect(completeCodingPreview(paper, new Map([["other-question", definition]])).questions[0].coding).toBeUndefined();
});
