import { useEffect, useState } from "react";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  EllipsisVerticalIcon,
  FlagIcon,
  PlayIcon,
  SaveIcon,
  SendIcon,
  Trash2Icon,
  Volume2Icon,
} from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/ui/primitives/card";
import { Kbd } from "@/shared/ui/primitives/kbd";
import { Label } from "@/shared/ui/primitives/label";
import { RadioGroup, RadioGroupItem } from "@/shared/ui/primitives/radio-group";
import { StatusIcons } from "@/shared/ui/patterns/exam/QuestionNavigatorPanel";
import {
  TEXT_SCALES,
  type TextScaleOption,
} from "@/shared/ui/patterns/exam/AssessmentPlayerTextSizeOptions";

const EXAM_TILES = [
  { number: 1, variant: "accent-soft", answered: true, flagged: false, state: "answered" },
  { number: 2, variant: "default", answered: false, flagged: false, state: "current" },
  { number: 3, variant: "flag", answered: true, flagged: true, state: "answered, flagged" },
  { number: 4, variant: "flag", answered: false, flagged: true, state: "flagged" },
  { number: 5, variant: "outline-strong", answered: false, flagged: false, state: "unanswered" },
] as const;

/** Showcase of the primitives' exam sizes and tones, previewable at each candidate text size. */
export function ExamComponentShowcase() {
  const [textScale, setTextScale] = useState<TextScaleOption>(100);

  useEffect(() => {
    const root = document.documentElement;
    if (textScale === 100) root.style.removeProperty("--text-scale");
    else root.style.setProperty("--text-scale", String(textScale / 100));
    return () => {
      root.style.removeProperty("--text-scale");
    };
  }, [textScale]);

  return (
    <div className="space-y-12">
      <section aria-labelledby="exam-scale-heading" className="space-y-6">
        <div className="border-b border-border pb-3">
          <h2 id="exam-scale-heading" className="text-2xl font-medium">
            Exam Variants
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Exam sizes meet the 44×44 CSS px minimum at 100% and grow with the
            candidate&apos;s text size (--text-scale).
          </p>
        </div>

        <div className="space-y-2">
          <Label id="exam-text-scale-label">Preview text size</Label>
          <RadioGroup
            aria-labelledby="exam-text-scale-label"
            value={String(textScale)}
            onValueChange={(value) =>
              setTextScale(Number(value) as TextScaleOption)
            }
          >
            {TEXT_SCALES.map((scale) => (
              <div key={scale} className="flex items-center space-x-3">
                <RadioGroupItem
                  value={String(scale)}
                  id={`exam-text-scale-${scale}`}
                />
                <Label
                  htmlFor={`exam-text-scale-${scale}`}
                  className="cursor-pointer"
                >
                  {scale}%
                </Label>
              </div>
            ))}
          </RadioGroup>
        </div>
      </section>

      <section aria-labelledby="exam-buttons-heading" className="space-y-6">
        <div className="border-b border-border pb-3">
          <h2 id="exam-buttons-heading" className="text-2xl font-medium">
            1. Exam Buttons
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Button size=&quot;exam&quot; and size=&quot;icon-exam&quot; across
            the variants used on exam surfaces.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>size=&quot;exam&quot;</CardTitle>
              <CardDescription>
                Player actions: navigation, saving, flagging, read-aloud and
                submission.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap items-center gap-3">
                <Button size="exam" variant="outline">
                  <ArrowLeftIcon data-icon="inline-start" />
                  Previous
                </Button>
                <Button size="exam">
                  Next
                  <ArrowRightIcon data-icon="inline-end" />
                </Button>
                <Button size="exam" variant="secondary">
                  <SaveIcon data-icon="inline-start" />
                  Save draft
                </Button>
                <Button size="exam" variant="ghost">
                  <Volume2Icon data-icon="inline-start" />
                  Read aloud
                </Button>
                <Button size="exam" variant="flag">
                  <FlagIcon data-icon="inline-start" />
                  Flag for review
                </Button>
                <Button size="exam" variant="success">
                  <SendIcon data-icon="inline-start" />
                  Submit exam
                </Button>
                <Button size="exam" variant="destructive">
                  <Trash2Icon data-icon="inline-start" />
                  Clear answer
                </Button>
                <Button size="exam" variant="outline-strong">
                  Review answers
                </Button>
                <Button size="exam" disabled>
                  Disabled
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>size=&quot;icon-exam&quot;</CardTitle>
              <CardDescription>
                Icon-only exam controls with accessible names.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap items-center gap-3">
                <Button size="icon-exam" aria-label="Play question audio">
                  <PlayIcon />
                </Button>
                <Button
                  size="icon-exam"
                  variant="outline"
                  aria-label="Previous question"
                >
                  <ArrowLeftIcon />
                </Button>
                <Button
                  size="icon-exam"
                  variant="outline"
                  aria-label="Next question"
                >
                  <ArrowRightIcon />
                </Button>
                <Button
                  size="icon-exam"
                  variant="secondary"
                  aria-label="Read question aloud"
                >
                  <Volume2Icon />
                </Button>
                <Button size="icon-exam" variant="flag" aria-label="Flag question">
                  <FlagIcon />
                </Button>
                <Button
                  size="icon-exam"
                  variant="ghost"
                  aria-label="More exam options"
                >
                  <EllipsisVerticalIcon />
                </Button>
                <Button
                  size="icon-exam"
                  variant="outline"
                  aria-label="Next question (disabled)"
                  disabled
                >
                  <ArrowRightIcon />
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      <section aria-labelledby="exam-tiles-heading" className="space-y-6">
        <div className="border-b border-border pb-3">
          <h2 id="exam-tiles-heading" className="text-2xl font-medium">
            2. Question Navigator Tiles
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Button size=&quot;tile&quot; with the accent-soft, flag and
            outline-strong tones; status reads from icons, not only colour.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Tile tones</CardTitle>
            <CardDescription>
              Answered, current, flagged and unanswered questions.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ol
              aria-label="Question tiles"
              className="grid max-w-md grid-cols-5 gap-1.5"
            >
              {EXAM_TILES.map((tile) => (
                <li key={tile.number}>
                  <Button
                    type="button"
                    variant={tile.variant}
                    size="tile"
                    className="w-full"
                    aria-label={`Question ${tile.number}, ${tile.state}`}
                    aria-current={tile.state === "current" ? "step" : undefined}
                  >
                    <span className="text-base leading-none font-semibold">
                      {tile.number}
                    </span>
                    <StatusIcons
                      answered={tile.answered}
                      flagged={tile.flagged}
                    />
                  </Button>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </section>

      <section aria-labelledby="exam-kbd-heading" className="space-y-6">
        <div className="border-b border-border pb-3">
          <h2 id="exam-kbd-heading" className="text-2xl font-medium">
            3. Keyboard Shortcuts
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Kbd size=&quot;exam&quot; scales with the surrounding text.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Kbd sizes</CardTitle>
            <CardDescription>Default compared with exam.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-base">
              Default: <Kbd>Ctrl + Enter</Kbd>
            </p>
            <p className="text-base">
              Exam: press <Kbd size="exam">Ctrl + Enter</Kbd> to submit, or{" "}
              <Kbd size="exam">Alt + F</Kbd> to flag the question.
            </p>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
