import { useId, type ReactNode } from "react";
import type { QuestionDraft } from "../model";
import { questionWarnings, type PreviewImage } from "./accessibilityReview";
import { StudentPaperPreview } from "@/features/lecturer/exams/components/StudentPaperPreview";
import type { StudentPreviewQuestion } from "@/features/lecturer/exams/components/studentPaperPreviewModel";

/** Use the same player as draft papers, sealed packages and the Desktop exam app. */
export function CodingQuestionPreview({ draft, images = [], audio, reviewUnavailable, codingDetails }: {
  draft: Extract<QuestionDraft, { type: "code" }>;
  images?: PreviewImage[];
  audio?: { question?: ReactNode };
  reviewUnavailable?: boolean;
  codingDetails?: { inputDescription?: string | null; outputDescription?: string | null; cpuSeconds?: number; memoryKb?: number };
}) {
  const id = useId();
  const warnings = [...questionWarnings(draft, images), ...(reviewUnavailable ? ["Question images could not be checked."] : [])];
  const question: StudentPreviewQuestion = {
    questionId: id, questionType: "Coding", content: draft.content || "Your coding question will appear here.",
    maxScore: Number(draft.points) || 0, options: [],
    coding: {
      starterCodes: { [draft.language]: draft.starterCode },
      inputDescription: codingDetails?.inputDescription ?? draft.inputDescription,
      outputDescription: codingDetails?.outputDescription ?? draft.outputDescription,
      constraints: draft.constraints, cpuSeconds: codingDetails?.cpuSeconds ?? draft.cpuSeconds ?? 2,
      memoryKb: codingDetails?.memoryKb ?? draft.memoryKb ?? 128000,
      testCases: draft.testCases.filter((test) => test.isPublic).map(({ input, expectedOutput }) => ({ input, expectedOutput, isPublic: true })),
    },
  };
  return <div className="min-w-0 space-y-3">
    {warnings.length ? <details className="rounded border border-warning-border bg-warning px-3 py-2 text-sm text-warning-foreground">
      <summary className="min-h-11 cursor-pointer py-2 font-semibold">Accessibility check · {warnings.length} issue{warnings.length === 1 ? "" : "s"}</summary>
      <ul className="mt-2 list-disc space-y-1 pl-5">{warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
    </details> : <p className="rounded border border-success-border bg-success px-3 py-2 text-sm font-semibold text-success-foreground">Accessibility check · Ready</p>}
    <StudentPaperPreview key={`${id}:${draft.language}:${draft.starterCode}`} title="Live student preview" code={draft.course || "Course assessment"}
      durationMinutes={0} totalScore={question.maxScore ?? 0} questions={[question]} showTimer={false}
      renderMedia={() => <>
        {images.map((image, index) => image.url ? <figure key={image.imageId}><img src={image.url} alt={image.description || ""} className="max-h-64 object-contain" /><figcaption className="text-sm text-muted-foreground">Image {index + 1}: {image.description || "Accessible description missing"}</figcaption></figure> : null)}
        {audio?.question}
      </>} />
  </div>;
}
