import type { ExamPaperPreview } from "@/api/exams";
import type { getCodingQuestion } from "@/api/coding";

type PreviewQuestion = ExamPaperPreview["questions"][number];
type Definition = NonNullable<Awaited<ReturnType<typeof getCodingQuestion>>>;

export function needsCodingPreviewDetails(question: PreviewQuestion) {
  if (question.questionType !== "Coding") return false;
  const coding = question.coding;
  return !coding || (
    coding.starterCode == null && !Object.keys(coding.starterCodes ?? {}).length &&
    !coding.inputDescription && !coding.outputDescription &&
    !coding.testCases?.length && !coding.examples?.length
  );
}

/** Recover incomplete draft previews only; frozen Coding snapshots always win. */
export function completeCodingPreview(preview: ExamPaperPreview, definitions: ReadonlyMap<string, Definition>): ExamPaperPreview {
  return { ...preview, questions: preview.questions.map((question) => {
    const definition = definitions.get(question.questionId);
    if (!needsCodingPreviewDetails(question) || !definition) return question;
    return { ...question, coding: {
      ...definition,
      // Nothing in a student preview should contain the private test inputs/outputs.
      testCases: definition.testCases?.filter((test) => test.isPublic).map((test) => ({
        input: test.input ?? "", expectedOutput: test.expectedOutput ?? "", isPublic: true,
      })),
    } };
  }) };
}
