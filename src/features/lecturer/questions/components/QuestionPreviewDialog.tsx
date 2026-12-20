import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { getQuestion, getQuestionImages } from "@/api/lecturer";
import { getCodingQuestion } from "@/api/coding";
import { QuestionAudioStatus } from "@/features/lecturer/questions/components/AudioGenerationStatus";
import { QuestionPreview } from "@/features/lecturer/questions/components/QuestionPreview";
import { QuestionSequenceAudio } from "@/features/lecturer/questions/components/QuestionSequenceAudio";
import { readingOrder } from "@/features/lecturer/questions/components/accessibilityReview";
import { createDraft, essayLoadFields, type QuestionDraft, type QuestionType } from "@/features/lecturer/questions/model";
import { questionPromptWithoutGeneratedDetails } from "@/features/lecturer/questions/model/codingSpokenContent";
import { loadCodingConfiguration } from "../model/codingConfiguration";
import { formatQuestionId } from "@/shared/strings/questionId";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/features/shared/AcademicDialog";
import { Button } from "@/shared/ui/primitives/button";

/** Shows a saved question exactly as the live review shows it while writing, with its audio playable. */
export function QuestionPreviewDialog({ questionId, course, topic, purpose = "exam", onClose, onActivate, activating = false }: {
  questionId: string | null;
  course: string;
  topic: string;
  purpose?: "exam" | "practice";
  onClose: () => void;
  onActivate?: () => void;
  activating?: boolean;
}) {
  const question = useQuery({
    queryKey: ["question", questionId],
    queryFn: () => getQuestion(questionId!),
    enabled: Boolean(questionId),
    meta: { silent: true },
  });
  const source = question.data;
  const coding = useQuery({ queryKey: ["coding-question", questionId], queryFn: () => getCodingQuestion(questionId!), enabled: Boolean(questionId) && source?.questionType === "Coding", retry: false, meta: { silent: true } });
  const images = useQuery({ queryKey: ["question-images", questionId], queryFn: () => getQuestionImages(questionId!), enabled: Boolean(questionId), retry: false, meta: { silent: true } });
  const options = useMemo(() => [...(source?.options ?? [])].sort((a, b) => a.displayOrder - b.displayOrder), [source]);
  const draft = useMemo((): QuestionDraft | null => {
    if (!source || (source.questionType === "Coding" && coding.isPending)) return null;
    const type: QuestionType = source.questionType === "Multiple" ? "multiple" : source.questionType === "Essay" ? "essay" : source.questionType === "Coding" ? "code" : "single";
    const difficulty = (["Easy", "Medium", "Hard"].includes(source.difficulty) ? source.difficulty : "Medium") as "Easy" | "Medium" | "Hard";
    const common = { examTypeId: source.examTypeId, course, topic, difficulty, points: String(source.defaultScore), content: source.content };
    const base = createDraft(type, common);
    if (base.type === "essay") return { ...base, instructions: source.referenceAnswer ?? "", ...essayLoadFields(source) };
    if (base.type === "code") {
      // The Desktop player selects C; keep preview selection consistent when several runtimes exist.
      const starters = coding.data?.starterCodes;
      const cRuntime = Object.keys(starters ?? {}).find((runtime) => runtime.startsWith("c-"));
      const definition = coding.data && starters && cRuntime
        ? { ...coding.data, starterCodes: { [cRuntime]: starters[cRuntime], ...starters } }
        : coding.data;
      return loadCodingConfiguration({ ...base, content: questionPromptWithoutGeneratedDetails(source.content) }, definition);
    }
    if (base.type === "single" || base.type === "multiple") {
      return { ...base, options: options.map((option) => ({ text: option.content, description: "", correct: option.isCorrect })) };
    }
    return base;
  }, [coding.data, coding.isPending, course, options, source, topic]);
  return (
    <Dialog open={Boolean(questionId)} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[94vh] overflow-y-auto sm:max-w-6xl">
        {/* The title and description stay for screen readers; the live review below says the rest. */}
        <DialogHeader className="sr-only">
          <DialogTitle>Live review · {questionId ? formatQuestionId(questionId) : "question"}</DialogTitle>
          <DialogDescription>The question as a student sees it. Press play to hear the audio.</DialogDescription>
        </DialogHeader>
        {question.isPending ? (
          <div role="status" aria-label="Loading the question" className="animate-pulse space-y-3">
            <div className="h-10 rounded-lg bg-muted" />
            <div className="h-32 rounded-xl bg-muted" />
            <div className="h-16 rounded-xl bg-muted" />
            <div className="h-16 rounded-xl bg-muted" />
          </div>
        ) : null}
        {question.isError ? <p role="alert" className="text-sm text-destructive">The question could not be loaded. Close this window and try again.</p> : null}
        {draft && questionId ? (
          <div className="space-y-5">
            <QuestionPreview
              draft={draft}
              images={images.data?.images ?? []}
              reviewUnavailable={images.isError || images.isPending}
              codingDetails={coding.data ?? undefined}
              compact
              audio={{
                question: <QuestionSequenceAudio questionId={questionId} optionIds={options.map((option) => option.optionId)} />,
              }}
            />
            {purpose === "exam" && draft.type === "code" && !draft.language.startsWith("c-") ? <p role="alert" className="rounded-lg border border-warning-border bg-warning p-3 text-sm text-warning-foreground">This question uses {draft.language}. The current Desktop exam app accepts only C runtimes, so it cannot open this question in an exam.</p> : null}
            {images.isError ? <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive">Images and their descriptions could not be checked. <Button variant="outline" onClick={() => void images.refetch()}>Retry image check</Button></div> : null}
            {coding.isError ? <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive">Coding instructions could not be loaded. <Button variant="outline" onClick={() => void coding.refetch()}>Retry coding preview</Button></div> : null}
            <section aria-label="Screen reader reading order" className="space-y-2 rounded-xl border border-border p-4">
              <h3 className="text-sm font-bold">How a screen reader reads this</h3>
              <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
                {readingOrder(draft, images.data?.images ?? []).map((line, index) => <li key={index}>{line}</li>)}
              </ol>
            </section>
            <QuestionAudioStatus questionId={questionId} />
            {onActivate ? <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <p className="text-sm text-muted-foreground">After listening, activate this question to make it available for the paper. The server checks its audio and other requirements.</p>
              <Button type="button" size="exam-compact" disabled={activating} onClick={onActivate}>{activating ? "Activating…" : "Activate question"}</Button>
            </div> : null}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
