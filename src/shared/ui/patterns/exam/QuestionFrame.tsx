import { Bookmark } from "lucide-react";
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
  const strings = vi.exam.player;
  const id = `advanced-question-${questionNumber}`;
  return (
    <section
      className={cn(
        "mt-4 grid gap-y-6 sm:grid-cols-[6rem_minmax(0,1fr)_auto] sm:gap-x-4",
        className,
      )}
    >
      <p
        id={`${id}-position`}
        className="text-base font-semibold text-foreground sm:col-start-1"
      >
        {questionCount
          ? `${vi.exam.questionPosition(questionNumber, questionCount)}.`
          : vi.exam.questionNumber(questionNumber)}
      </p>
      {onToggleFlag ? (
        <Button
          type="button"
          variant={flagged ? "secondary" : "ghost"}
          size="icon-exam"
          aria-label={flagged ? strings.unflagQuestion : strings.flagQuestion}
          aria-pressed={flagged}
          className="justify-self-end sm:col-start-3 sm:row-start-1"
          onClick={onToggleFlag}
        >
          <Bookmark aria-hidden className={cn(flagged && "fill-current")} />
        </Button>
      ) : null}
      <div className="flex min-w-0 flex-col gap-6 sm:col-start-2">
        <h2
          id={id}
          lang={stemLang}
          aria-labelledby={questionCount ? `${id}-position ${id}` : undefined}
          tabIndex={-1}
          className="text-base font-normal leading-relaxed text-foreground"
        >
          {stem}
        </h2>
        {children}
      </div>
      <div className="border-t border-border pt-2 sm:col-start-2">
        {/* Pull back by the button's own padding so the label lines up with the stem. */}
        <Button
          type="button"
          variant="ghost"
          size="exam"
          disabled={!onReset || !hasAnswer}
          className="-ml-[0.75em] font-normal"
          onClick={onReset}
        >
          {strings.resetResponse}
        </Button>
      </div>
    </section>
  );
}
