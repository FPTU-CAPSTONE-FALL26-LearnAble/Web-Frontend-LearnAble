export const questionCategoryOptions = [
  { value: "Multiple", label: "Multiple choice" },
  { value: "Essay", label: "Essay" },
  { value: "Diagram", label: "PlantUML" },
  { value: "Coding", label: "Coding" },
] as const;

/** Diagram remains Essay + PlantUml in API payloads; only its presentation is separate. */
export function questionCategory(question: { questionType: string; answerFormat?: string | null }) {
  return question.questionType === "Essay" && question.answerFormat?.trim().toLowerCase() === "plantuml"
    ? "Diagram"
    : question.questionType;
}

export function questionCategoryLabel(question: { questionType: string; answerFormat?: string | null }) {
  if (question.questionType === "Single") return "Single choice";
  return questionCategoryOptions.find((option) => option.value === questionCategory(question))?.label ?? question.questionType;
}

/** The choice filter covers both answer modes; stored types and grading stay distinct. */
export function matchesQuestionCategory(question: { questionType: string; answerFormat?: string | null }, filter: string) {
  return filter === "all" || questionCategory(question) === filter || (filter === "Multiple" && question.questionType === "Single");
}
