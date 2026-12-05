import type { ExamPaperPreview } from "@/api/exams";
import { StudentPaperPreview } from "@/features/lecturer/exams/components/StudentPaperPreview";
import { QuestionSequenceAudio } from "@/features/lecturer/questions/components/QuestionSequenceAudio";

/** Draft preview shares the student player; no attempt, submission or grading calls are made. */
export function PaperPreview({ preview, paperName, paperCode }: { preview: ExamPaperPreview; paperName: string; paperCode: string }) {
  return <StudentPaperPreview key={preview.examPaperId} title={paperName} code={paperCode} durationMinutes={preview.durationMinutes} totalScore={preview.totalScore}
    instructions={preview.instructions} scenario={preview.scenario} questions={preview.questions}
    renderMedia={(question) => <>
      <QuestionSequenceAudio questionId={question.questionId} optionIds={question.options.map((option) => option.optionId)} />
      {question.images?.map((image) => image.url ? <figure key={image.imageId} className="space-y-2"><img src={image.url} alt={image.description ?? "Question image"} className="max-h-80 max-w-full object-contain" /><figcaption className="text-sm text-muted-foreground">{image.description}</figcaption></figure> : null)}
    </>} />;
}
