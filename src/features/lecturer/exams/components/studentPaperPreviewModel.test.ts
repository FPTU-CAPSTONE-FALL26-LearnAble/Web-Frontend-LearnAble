import { toStudentPreviewQuestion, type StudentPreviewQuestion } from "./studentPaperPreviewModel";

const base: StudentPreviewQuestion = { questionId: "q1", questionType: "Single", content: "Choose a structure.", maxScore: 2, options: [{ optionId: "o1", content: "Stack", isCorrect: true }] };
it("maps Single and Multiple without replacing option IDs", () => {
  expect(toStudentPreviewQuestion(base)).toMatchObject({ kind: "single", options: [{ id: "o1", text: "Stack" }] });
  expect(toStudentPreviewQuestion({ ...base, questionType: "Multiple" })).toMatchObject({ kind: "multi" });
});
it("distinguishes a text essay from a PlantUML workspace", () => {
  expect(toStudentPreviewQuestion({ ...base, questionType: "Essay", maxWords: 200 })).toMatchObject({ kind: "essay", essay: { format: "Text" }, prompt: expect.stringContaining("200 words") });
  expect(toStudentPreviewQuestion({ ...base, questionType: "Essay", answerFormat: "PlantUml" })).toMatchObject({ kind: "essay", essay: { format: "PlantUml" } });
});
it("keeps only public samples and puts starter code in the editor instead of the statement", () => {
  const result = toStudentPreviewQuestion({ ...base, questionType: "Coding", content: "Find x.\n\nProgramming language and public example:\nLanguage: C.\nStarter code:\nold", coding: {
    starterCode: "int main(void) {}", inputDescription: "An integer.", outputDescription: "Its index.",
    testCases: [{ input: "secret", expectedOutput: "private", isPublic: false }, { input: "5", expectedOutput: "0", isPublic: true }],
  } });
  expect(result).toMatchObject({ kind: "coding", coding: { starterCode: "int main(void) {}", samples: [{ input: "5", output: "0" }] } });
  expect(result?.prompt).not.toContain("Programming language");
  expect(JSON.stringify(result)).not.toContain("secret");
});
it("recovers public examples and starter code from legacy narrated snapshots", () => {
  const result = toStudentPreviewQuestion({ ...base, questionType: "Coding", content: "Find x.\n\nProgramming language and public example:\nLanguage: C.\nInput: Number.\nOutput: Index.\nConstraints: n <= 100.\nStarter code:\nint main(void) {\n return 0;\n}\n\nSample input:\n5 2\nSample expected output:\n1\n\nExample 2:\nSample input:\n3 4\nSample expected output:\n-1" });
  expect(result?.coding?.starterCode).toContain("return 0;");
  expect(result?.coding?.samples).toEqual([{ input: "5 2", output: "1" }, { input: "3 4", output: "-1" }]);
  expect(result?.prompt).toContain("**Input**");
  expect(result?.prompt).not.toContain("int main");
});
it("does not turn unsupported types into single choice", () => {
  expect(toStudentPreviewQuestion({ ...base, questionType: "Unknown" })).toBeNull();
});
it("selects the actual C runtime starter instead of losing the versioned key", () => {
  const result = toStudentPreviewQuestion({ ...base, questionType: "Coding", coding: {
    starterCodes: { python3: "print('not C')", "c-gcc-9.2.0": "int main(void) { return 7; }" },
    examples: [{ input: " 5\n", expectedOutput: " 0\n" }],
  } });
  expect(result?.coding?.starterCode).toBe("int main(void) { return 7; }");
  expect(result?.coding?.samples).toEqual([{ input: " 5\n", output: " 0\n" }]);
});
it("does not label Python starter code as a C workspace", () => {
  expect(toStudentPreviewQuestion({ ...base, questionType: "Coding", coding: { starterCodes: { python3: "print(1)" } } })).toBeNull();
});
it("uses public snapshot examples when its test-case collection is empty", () => {
  expect(toStudentPreviewQuestion({ ...base, questionType: "Coding", coding: {
    starterCodes: { "c-clang-7.0.1": "int main(void) {}" }, testCases: [], examples: [{ input: "1", expectedOutput: "1" }],
  } })?.coding?.samples).toEqual([{ input: "1", output: "1" }]);
});
