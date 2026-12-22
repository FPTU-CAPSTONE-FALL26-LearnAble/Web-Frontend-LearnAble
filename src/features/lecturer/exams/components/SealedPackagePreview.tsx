import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Volume2 } from "lucide-react";
import { getSealedScenarioAudio, getSealedPaperAudio, getSealedPaperImage, getSealedPaperPreview, type SealedPaper } from "@/api/exams";
import { describeError } from "@/app/providers";
import { StudentPaperPreview } from "./StudentPaperPreview";
import { Button } from "@/shared/ui/primitives/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/features/shared/AcademicDialog";

/** The locked audio of one question or answer. The link is fetched only when the lecturer asks to hear it. */
function LockedAudio({ paper, examQuestionId, optionId, label }: { paper: SealedPaper; examQuestionId: string; optionId?: string; label: string }) {
  const [wanted, setWanted] = useState(false);
  const audio = useQuery({
    queryKey: ["sealed-audio", paper.versionId, examQuestionId, optionId ?? "question"],
    queryFn: () => getSealedPaperAudio(paper.paperId, paper.versionId, examQuestionId, optionId),
    enabled: wanted,
    staleTime: 8 * 60 * 1000,
    retry: false,
    meta: { silent: true },
  });
  if (!wanted) return <Button variant="outline" onClick={() => setWanted(true)}><Volume2 aria-hidden />Listen<span className="sr-only"> to {label}</span></Button>;
  if (audio.isPending) return <p className="text-xs text-muted-foreground">Loading audio…</p>;
  if (audio.isError || !audio.data.url) return <p className="text-xs text-muted-foreground">This audio could not be loaded. {audio.isError ? describeError(audio.error) : ""}</p>;
  return <audio controls autoPlay preload="metadata" aria-label={label} src={audio.data.url} className="w-full"><track kind="captions" /></audio>;
}

function LockedScenarioAudio({ paper }: { paper: SealedPaper }) {
  const [wanted, setWanted] = useState(false);
  const audio = useQuery({ queryKey: ["sealed-scenario-audio", paper.versionId], queryFn: () => getSealedScenarioAudio(paper.paperId, paper.versionId), enabled: wanted, retry: false, staleTime: 0, meta: { silent: true } });
  return <div className="flex flex-col gap-2">
    <Button size="exam-compact" variant="outline" disabled={audio.isFetching} onClick={() => { if (wanted) void audio.refetch(); else setWanted(true); }}><Volume2 aria-hidden />{audio.isFetching ? "Loading�" : wanted ? "Refresh scenario audio" : "Listen to scenario"}</Button>
    {audio.isError ? <p role="alert">{describeError(audio.error)}</p> : null}
    {audio.data?.url ? <audio key={audio.data.url} controls aria-label="Shared scenario audio" src={audio.data.url} className="w-full"><track kind="captions" /></audio> : wanted && audio.isSuccess ? <p role="status">Scenario audio is unavailable for this sealed version.</p> : null}
  </div>;
}

function LockedImage({ paper, examQuestionId, image }: { paper: SealedPaper; examQuestionId: string; image: { imageId: string; description?: string | null; displayOrder: number } }) {
  const source = useQuery({
    queryKey: ["sealed-image", paper.versionId, examQuestionId, image.imageId],
    queryFn: () => getSealedPaperImage(paper.paperId, paper.versionId, examQuestionId, image.imageId),
    staleTime: 8 * 60 * 1000,
    retry: false,
    meta: { silent: true },
  });
  if (source.isPending) return <div role="status" aria-label={`Loading question image ${image.displayOrder}`} className="h-40 animate-pulse rounded-xl bg-muted" />;
  if (source.isError || !source.data.url) return <p role="alert" className="text-sm text-muted-foreground">Question image {image.displayOrder} could not be loaded.</p>;
  const description = source.data.description ?? image.description ?? `Question image ${image.displayOrder}`;
  return <figure className="space-y-2"><img src={source.data.url} alt={description} className="max-h-96 w-auto max-w-full rounded-xl border border-border object-contain" /><figcaption className="text-sm text-muted-foreground">{description}</figcaption></figure>;
}

/** The questions of a sealed package exactly as they were locked, with their audio. Nothing here can be changed. */
export function SealedPackagePreview({ paper, onClose }: { paper: SealedPaper | null; onClose: () => void }) {
  const preview = useQuery({
    queryKey: ["sealed-preview", paper?.versionId],
    queryFn: () => getSealedPaperPreview(paper!.paperId, paper!.versionId),
    enabled: Boolean(paper),
    meta: { silent: true },
  });
  const questions = [...(preview.data?.questions ?? [])].sort((a, b) => a.displayOrder - b.displayOrder);
  return (
    <Dialog open={Boolean(paper)} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent closeButtonSize="icon" className="max-h-[96dvh] overflow-y-auto sm:max-w-[96vw]">
        <DialogHeader>
          <DialogTitle>{paper?.name ?? "Sealed package"} · version {paper?.versionNumber}</DialogTitle>
          <DialogDescription>The locked package in student view. Trial answers stay in this preview and never change the package.</DialogDescription>
        </DialogHeader>
        {preview.isPending ? <div role="status" aria-label="Loading the package" className="space-y-3"><div className="h-20 animate-pulse rounded-xl bg-muted" /><div className="h-20 animate-pulse rounded-xl bg-muted" /></div> : null}
        {preview.isError ? <p role="alert" className="text-sm text-destructive">The package could not be opened. {describeError(preview.error)}</p> : null}
        {paper && preview.data?.scenario?.content ? <section aria-label="Shared scenario" className="flex flex-col gap-3 rounded-lg border border-border p-4"><h2 className="font-bold">Shared scenario</h2><p className="whitespace-pre-wrap">{preview.data.scenario.content}</p>{preview.data.scenario.instructions ? <p className="whitespace-pre-wrap">{preview.data.scenario.instructions}</p> : null}<LockedScenarioAudio key={paper.versionId} paper={paper} /></section> : null}
        {paper && preview.data ? (
          <StudentPaperPreview key={paper.versionId} title={paper.name ?? "Sealed package"} code={`Version ${paper.versionNumber}`}
            durationMinutes={preview.data.durationMinutes} totalScore={questions.reduce((sum, question) => sum + question.maxScore, 0)}
            questions={questions.map((question) => ({
              ...question.snapshot, content: question.snapshot.content ?? null, questionId: question.examQuestionId, maxScore: question.maxScore,
              options: [...question.snapshot.options].sort((a, b) => a.originalDisplayOrder - b.originalDisplayOrder),
              images: [],
            }))}
            renderMedia={(active, index) => {
              const question = questions.find((item) => item.examQuestionId === active.questionId)!;
              const options = [...question.snapshot.options].sort((a, b) => a.originalDisplayOrder - b.originalDisplayOrder);
              return <>
                {[...(question.snapshot.images ?? [])].sort((a, b) => a.displayOrder - b.displayOrder).map((image) => <LockedImage key={image.imageId} paper={paper} examQuestionId={question.examQuestionId} image={image} />)}
                <LockedAudio key={`${question.examQuestionId}-question`} paper={paper} examQuestionId={question.examQuestionId} label={`question ${index + 1}`} />
                {options.map((option, position) => <div key={option.optionId} className="space-y-2"><p className="text-sm font-semibold">{String.fromCharCode(65 + position)}. {option.content}</p><LockedAudio paper={paper} examQuestionId={question.examQuestionId} optionId={option.optionId} label={`answer ${String.fromCharCode(65 + position)} of question ${index + 1}`} /></div>)}
              </>;
            }} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
