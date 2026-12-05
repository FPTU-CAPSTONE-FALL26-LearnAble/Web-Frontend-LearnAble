export const questionCategoryOptions = [
  { value: "Single", label: "Single choice" },
  { value: "Multiple", label: "Multiple choice" },
  { value: "Essay", label: "Essay" },
  { value: "Diagram", label: "Diagram (PlantUML)" },
  { value: "Coding", label: "Coding" },
] as const;

/** Diagram remains Essay + PlantUml in API payloads; only its presentation is separate. */
export function questionCategory(question: { questionType: string; answerFormat?: string | null }) {
  return question.questionType === "Essay" && question.answerFormat?.trim().toLowerCase() === "plantuml"
    ? "Diagram"
    : question.questionType;
}

export function questionCategoryLabel(question: { questionType: string; answerFormat?: string | null }) {
  return questionCategoryOptions.find((option) => option.value === questionCategory(question))?.label ?? question.questionType;
}
