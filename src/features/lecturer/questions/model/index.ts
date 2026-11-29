export const questionTypes = {
  single: "Single Choice",
  multiple: "Multiple Choice",
  essay: "Essay",
  code: "Write Code",
  math: "MathML / LaTeX",
  diagram: "Diagram",
} as const;
export type QuestionType = keyof typeof questionTypes;
export type QuestionPurpose = "exam" | "practice";
type ExamTypeDescriptor = {
  examTypeId: string;
  code?: string | null;
  name?: string | null;
};

export function isPracticeExamType(examType: ExamTypeDescriptor) {
  const label = `${examType.code ?? ""} ${examType.name ?? ""}`
    .trim()
    .toLowerCase();
  return /(^|[\s_-])practice([\s_-]|$)/.test(label);
}

export function examTypesForPurpose<T extends ExamTypeDescriptor>(
  examTypes: T[],
  purpose: QuestionPurpose,
) {
  return examTypes.filter((examType) =>
    purpose === "practice"
      ? isPracticeExamType(examType)
      : !isPracticeExamType(examType),
  );
}

export type ManagedQuestion = {
  id: string;
  purpose: QuestionPurpose;
  examTypeId?: string;
  examTypeName?: string;
  content: string;
  subjectCode: string;
  subjectName: string;
  topic: string;
  type: "Single Choice" | "Multiple Choice" | "Essay" | "Write Code";
  difficulty: "Easy" | "Medium" | "Hard";
  score: number;
  status: "Active" | "Draft" | "Archived";
  usageCount: number | null;
  readiness: "Ready" | "Needs review" | "Draft";
  updatedAt: string;
};
type Common = {
  examTypeId: string;
  course: string;
  topic: string;
  difficulty: "Easy" | "Medium" | "Hard";
  points: string;
  content: string;
  rationale?: string;
};
export type Option = { text: string; description: string; correct: boolean };
export type QuestionDraft = Common &
  (
    | { type: "single" | "multiple"; options: Option[] }
    | {
        type: "essay";
        instructions: string;
        /**
         * Kept from the loaded question so saving it does not change what the
         * form cannot edit. Absent on a new essay.
         */
        answerFormat?: "Text" | "PlantUml";
        maxWords?: number | null;
        gradingCriteria?: string | null;
      }
    | {
        type: "code";
        language: string;
        starterCode: string;
        constraints: string;
        testInput: string;
        expectedOutput: string;
        hiddenTestInput: string;
        hiddenExpectedOutput: string;
      }
    | {
        type: "math";
        format: "LaTeX" | "MathML";
        formula: string;
        description: string;
      }
    | { type: "diagram"; alt: string; description: string }
  );
export function createDraft(
  type: QuestionType = "single",
  common?: Common,
): QuestionDraft {
  const base = common ?? {
    examTypeId: "",
    course: "",
    topic: "",
    difficulty: "Medium",
    points: "1",
    content: "",
  };
  switch (type) {
    case "single":
    case "multiple":
      return {
        ...base,
        type,
        options: Array.from({ length: 4 }, () => ({
          text: "",
          description: "",
          correct: false,
        })),
      };
    case "essay":
      return { ...base, type, instructions: "" };
    case "code":
      return {
        ...base,
        type,
        language: "python3",
        starterCode: "",
        constraints: "",
        testInput: "",
        expectedOutput: "",
        hiddenTestInput: "",
        hiddenExpectedOutput: "",
      };
    case "math":
      return { ...base, type, format: "LaTeX", formula: "", description: "" };
    case "diagram":
      return { ...base, type, alt: "", description: "" };
  }
}
/** Word limit given to a new Text essay. */
export const DEFAULT_ESSAY_MAX_WORDS = 1000;

/**
 * Essay fields to send on create or update. A missing format is stored as
 * "Text" by the backend, and a PlantUml essay must not have a word limit, so
 * both are always sent; an existing limit (including none) is kept.
 */
export function essaySaveFields(
  draft: Extract<QuestionDraft, { type: "essay" }>,
): {
  answerFormat: "Text" | "PlantUml";
  maxWords: number | null;
  gradingCriteria: string | null;
} {
  const answerFormat = draft.answerFormat ?? "Text";
  return {
    answerFormat,
    maxWords:
      answerFormat === "PlantUml"
        ? null
        : draft.maxWords === undefined
          ? DEFAULT_ESSAY_MAX_WORDS
          : draft.maxWords,
    gradingCriteria: draft.gradingCriteria ?? null,
  };
}

/** Reads an essay's saved settings from the backend question. */
export function essayLoadFields(source: {
  answerFormat?: string | null;
  maxWords?: number | null;
  gradingCriteria?: string | null;
}): Pick<
  Extract<QuestionDraft, { type: "essay" }>,
  "answerFormat" | "maxWords" | "gradingCriteria"
> {
  return {
    answerFormat: source.answerFormat === "PlantUml" ? "PlantUml" : "Text",
    maxWords: source.maxWords ?? null,
    gradingCriteria: source.gradingCriteria ?? null,
  };
}
export function validateDraft(
  draft: QuestionDraft,
  hasImage: boolean,
): string[] {
  const errors: string[] = [];
  if (!draft.content.trim()) errors.push("Question content is required.");
  if (!draft.course.trim() || !draft.topic.trim())
    errors.push("Course and topic are required.");
  if (!draft.examTypeId.trim()) errors.push("Exam type is required.");
  if (!Number.isFinite(Number(draft.points)) || Number(draft.points) <= 0)
    errors.push("Points must be greater than zero.");
  if (draft.type === "single" || draft.type === "multiple") {
    if (
      draft.options.filter((o) => o.text.trim()).length < 2 ||
      draft.options.some((o) => !o.text.trim())
    )
      errors.push("Enter at least two complete answer options.");
    const correct = draft.options.filter((o) => o.correct).length;
    if (draft.type === "single" ? correct !== 1 : correct < 1)
      errors.push(
        draft.type === "single"
          ? "Select exactly one correct answer."
          : "Select at least one correct answer.",
      );
  }
  // Essays are graded by hand with a single total mark, so there is no rubric to enter.
  if (draft.type === "essay" && !draft.instructions.trim())
    errors.push("Answer instructions are required.");
  if (
    draft.type === "code" &&
    (!draft.starterCode.trim() ||
      !draft.constraints.trim() ||
      !draft.testInput.trim() ||
      !draft.expectedOutput.trim() ||
      !draft.hiddenTestInput.trim() ||
      !draft.hiddenExpectedOutput.trim())
  )
    errors.push(
      "Starter code, constraints, and both public and hidden test cases are required.",
    );
  if (draft.type === "code") {
    if (draft.starterCode.length > 16_384) errors.push("Starter code must be 16,384 characters or fewer.");
    if (draft.constraints.length > 4_000) errors.push("Constraints must be 4,000 characters or fewer.");
    if ([draft.testInput, draft.expectedOutput, draft.hiddenTestInput, draft.hiddenExpectedOutput].some((value) => value.length > 8_192 || value.includes("\0"))) {
      errors.push("Each test input and expected output must be 8,192 characters or fewer and cannot contain null characters.");
    }
  }
  if (
    draft.type === "math" &&
    (!draft.formula.trim() || !draft.description.trim())
  )
    errors.push("A formula and its text description are required.");
  if (
    draft.type === "diagram" &&
    (!hasImage || !draft.alt.trim() || !draft.description.trim())
  )
    errors.push(
      "Upload a diagram and provide alt text and a long description.",
    );
  return errors;
}
export const draftKey = (userId: string, purpose?: "exam" | "practice") =>
  `learnable.question-draft.${userId}${purpose ? `.${purpose}` : ""}`;
export function readDraft(
  userId: string,
  purpose?: "exam" | "practice",
): QuestionDraft | null {
  try {
    const stored = JSON.parse(
      localStorage.getItem(draftKey(userId, purpose)) ?? "null",
    );
    const value = stored && !stored.difficulty && typeof stored.bloom === "string"
      ? {
          ...stored,
          difficulty: ["Remember", "Understand"].includes(stored.bloom)
            ? "Easy"
            : ["Evaluate", "Create"].includes(stored.bloom)
              ? "Hard"
              : "Medium",
        }
      : stored;
    if (!value || !(value.type in questionTypes)) return null;
    const template = createDraft(value.type);
    if (
      Object.keys(template).some(
        (key) =>
          typeof value[key] !== typeof template[key as keyof typeof template],
      )
    )
      return null;
    if (
      (value.type === "single" || value.type === "multiple") &&
      (!Array.isArray(value.options) ||
        value.options.length < 2 ||
        value.options.some(
          (o: Option) =>
            !o ||
            typeof o.text !== "string" ||
            typeof o.description !== "string" ||
            typeof o.correct !== "boolean",
        ))
    )
      return null;
    return value;
  } catch {
    return null;
  }
}
