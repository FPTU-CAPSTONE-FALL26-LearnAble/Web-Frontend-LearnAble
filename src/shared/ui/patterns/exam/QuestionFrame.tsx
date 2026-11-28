import { Bookmark } from "lucide-react";
import { announce } from "@/shared/a11y/announcer";
import { Button } from "@/shared/ui/primitives/button";
import { cn } from "@/shared/ui/cn";
import { vi } from "@/shared/strings/vi";

export interface QuestionFrameProps {
  questionNumber: number;
  questionCount?: number;
  stemLang?: string;
  stem: string;
  children: React.ReactNode;
  hasAnswer: boolean;
  onReset?: () => void;
  flagged?: boolean;
  onToggleFlag?: () => void;
  className?: string;
}

/**
 * Position, stem, answer and the Flag/Reset row, laid out like
 * MultipleChoiceQuestion so every question type reads the same way. The
 * position sits on its own line, so it never competes with the stem for width
 * when the text is enlarged.
 */
export function QuestionFrame({
  questionNumber,
  questionCount,
  stemLang,
  stem,
  children,
  hasAnswer,
  onReset,
  flagged = false,
  onToggleFlag,
  className,
}: QuestionFrameProps) {
  const id = `advanced-question-${questionNumber}`;
  return (
    <section className={cn("flex w-full flex-col gap-6", className)}>
      <p
        id={`${id}-position`}
        className="text-base font-medium uppercase text-muted-foreground"
      >
        {questionCount
          ? `${vi.exam.questionPosition(questionNumber, questionCount)}.`
          : vi.exam.questionNumber(questionNumber)}
      </p>

      <div className="flex flex-col gap-6">
        <h2
          id={id}
          lang={stemLang}
          aria-labelledby={questionCount ? `${id}-position ${id}` : undefined}
          tabIndex={-1}
          className="text-lg font-medium leading-snug text-foreground"
        >
          {stem}
        </h2>
        {children}
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-1">
        {onToggleFlag ? (
          <Button
            type="button"
            variant="outline"
            size="exam"
            aria-label={flagged ? vi.exam.unflagQuestion : vi.exam.flagQuestion}
            aria-pressed={flagged}
            className={cn(
              "rounded font-normal",
              flagged &&
                "border-player-flag-border bg-player-flag font-medium text-player-flag-foreground hover:bg-player-flag/80",
            )}
            onClick={onToggleFlag}
          >
            <Bookmark
              aria-hidden
              className={cn(
                "size-[calc(1rem*var(--text-scale))]",
                flagged && "fill-current",
              )}
            />
            <span>
              {flagged ? vi.exam.unflagQuestion : vi.exam.flagQuestion}
            </span>
          </Button>
        ) : null}
        <Button
          type="button"
          variant="outline"
          size="exam"
          disabled={!onReset || !hasAnswer}
          className="rounded font-normal"
          onClick={() => {
            onReset?.();
            announce(vi.announce.answerCleared);
          }}
        >
          {vi.exam.resetAnswer}
        </Button>
      </div>
    </section>
  );
}
