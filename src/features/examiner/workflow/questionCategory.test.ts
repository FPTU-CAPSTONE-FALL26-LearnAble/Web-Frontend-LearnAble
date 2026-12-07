import { expect, it } from "vitest";
import { availableExamQuestionSchema } from "@/api/exams";
import { questionCategory, questionCategoryLabel, questionCategoryOptions, matchesQuestionCategory } from "./questionCategory";

it("preserves answerFormat from BE rather than stripping Diagram metadata", () => {
  const question = availableExamQuestionSchema.parse({ questionId: "q", questionType: "Essay", answerFormat: "PlantUml", difficulty: "Medium", defaultScore: 1, eligible: true, reasons: [], examTypeId: "exam" });
  expect(questionCategory(question)).toBe("Diagram");
  expect(questionCategoryLabel(question)).toBe("Diagram (PlantUML)");
  expect(question.questionType).toBe("Essay");
});
it("keeps Multiple and text essays distinct from diagrams", () => {
  expect(questionCategoryLabel({ questionType: "Multiple" })).toBe("Multiple choice");
  expect(questionCategory({ questionType: "Essay", answerFormat: "Text" })).toBe("Essay");
  expect(questionCategory({ questionType: "Essay" })).toBe("Essay");
  expect(questionCategory({ questionType: "Coding", answerFormat: "PlantUml" })).toBe("Coding");
});

it("groups both choice modes in one filter without changing their types", () => {
  expect(questionCategoryOptions.map(item=>item.value)).toEqual(["Multiple", "Essay", "Diagram", "Coding"]);
  for (const questionType of ["Single", "Multiple"]) {
    expect(matchesQuestionCategory({questionType}, "Multiple")).toBe(true);
    expect(questionCategory({questionType})).toBe("Multiple");
  }
  expect(questionCategoryLabel({questionType:"Single"})).toBe("Multiple choice");
  expect(matchesQuestionCategory({questionType:"Essay"}, "Multiple")).toBe(false);
  expect(matchesQuestionCategory({questionType:"Essay",answerFormat:"PlantUml"}, "Essay")).toBe(false);
});
