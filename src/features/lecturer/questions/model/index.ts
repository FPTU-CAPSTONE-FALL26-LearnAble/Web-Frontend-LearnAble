import { codingPointErrors } from "./codingPoints";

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
export type CodingTestCaseDraft = { id: string; input: string; expectedOutput: string; weight: number; isPublic: boolean; points?: string };
export const createCodingTestCase = (isPublic = false): CodingTestCaseDraft => ({ id: crypto.randomUUID(), input: "", expectedOutput: "", weight: 1, isPublic });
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
        testCases: CodingTestCaseDraft[];
        inputDescription?: string;
        outputDescription?: string;
        cpuSeconds?: number;
        wallSeconds?: number;
        memoryKb?: number;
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
        testCases: [createCodingTestCase(true), createCodingTestCase(false)],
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
  if (draft.type === "code") {
    errors.push(...codingPointErrors(draft.testCases, draft.points));
    if (!draft.starterCode.trim()) errors.push("Starter code is required.");
    if (draft.starterCode.length > 16_384) errors.push("Starter code must be 16,384 characters or fewer.");
    if (draft.constraints.length > 4_000) errors.push("Constraints must be 4,000 characters or fewer.");
    if (draft.testCases.length < 2 || draft.testCases.length > 20) errors.push("Provide between 2 and 20 test cases.");
    if (!draft.testCases.some((test) => test.isPublic) || !draft.testCases.some((test) => !test.isPublic)) errors.push("Include at least one public and one hidden test case.");
    draft.testCases.forEach((test, index) => {
      if (test.points === undefined && (!Number.isInteger(test.weight) || test.weight < 1 || test.weight > 10_000)) errors.push(`Test case ${index + 1}: weight must be a whole number from 1 to 10,000.`);
      if ([test.input, test.expectedOutput].some((value) => value.length > 8_192 || value.includes("\0"))) errors.push(`Test case ${index + 1}: input and output must be 8,192 characters or fewer without null characters.`);
    });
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
    let value = stored && !stored.difficulty && typeof stored.bloom === "string"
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
    // Keep drafts saved by the old two-case form recoverable.
    if (value.type === "code" && value.testCases === undefined && [value.testInput, value.expectedOutput, value.hiddenTestInput, value.hiddenExpectedOutput].every((field) => typeof field === "string")) {
      value = { ...value, testCases: [
        { ...createCodingTestCase(true), input: value.testInput, expectedOutput: value.expectedOutput, weight: 50 },
        { ...createCodingTestCase(false), input: value.hiddenTestInput, expectedOutput: value.hiddenExpectedOutput, weight: 50 },
      ] };
      for (const key of ["testInput", "expectedOutput", "hiddenTestInput", "hiddenExpectedOutput"]) delete value[key];
    }
    if (value.type === "code" && (!Array.isArray(value.testCases) || value.testCases.length > 20 || value.testCases.some((test: CodingTestCaseDraft) => !test || typeof test.id !== "string" || typeof test.input !== "string" || typeof test.expectedOutput !== "string" || typeof test.weight !== "number" || typeof test.isPublic !== "boolean" || (test.points !== undefined && typeof test.points !== "string")) || new Set(value.testCases.map((test: CodingTestCaseDraft) => test.id)).size !== value.testCases.length)) return null;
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
