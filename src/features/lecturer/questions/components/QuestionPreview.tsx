import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import {
  BookOpen,
  Check,
  Code2,
  Flag,
  Maximize2,
  Minimize2,
  Monitor,
  Play,
  RotateCcw,
  Settings2,
  X,
} from "lucide-react";
import type { QuestionDraft } from "@/features/lecturer/questions/model";
import {
  questionWarnings,
  type PreviewImage,
} from "@/features/lecturer/questions/components/accessibilityReview";
import { Button } from "@/shared/ui/primitives/button";
import { PlayerQuestion } from "@/shared/ui/patterns/exam/PlayerQuestion";
import type {
  Answer,
  PlayerQuestion as PlayerQuestionData,
} from "@/shared/ui/patterns/exam/assessment-player-types";
import { cn } from "@/shared/ui/cn";

type DisplayMode = "default" | "inverted" | "yellowOnBlack";
type PreviewProps = {
  draft: QuestionDraft;
  image: string;
  images?: PreviewImage[];
  audio?: { question?: ReactNode; option?: (index: number) => ReactNode };
  compact?: boolean;
  reviewUnavailable?: boolean;
  codingDetails?: {
    inputDescription?: string | null;
    outputDescription?: string | null;
    cpuSeconds?: number;
    memoryKb?: number;
  };
};
const modes: { value: DisplayMode; label: string; tokenMode: string }[] = [
  { value: "default", label: "Default", tokenMode: "white" },
  { value: "inverted", label: "Inverted", tokenMode: "black" },
  {
    value: "yellowOnBlack",
    label: "Yellow on black",
    tokenMode: "yellow",
  },
];
const sizes = [100, 150, 175] as const;

/** The lecturer can try the Desktop player without writing a student attempt. */
export function QuestionPreview({
  draft,
  image,
  images = [],
  audio,
  compact = false,
  reviewUnavailable = false,
  codingDetails,
}: PreviewProps) {
  const [answer, setAnswer] = useState<Answer>();
  const [flagged, setFlagged] = useState(false);
  const [mode, setMode] = useState<DisplayMode>("default");
  const [size, setSize] = useState<(typeof sizes)[number]>(100);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [code, setCode] = useState(
    draft.type === "code" ? draft.starterCode : "",
  );
  const [codeTab, setCodeTab] = useState<"problem" | "code">("problem");
  const starterCode = draft.type === "code" ? draft.starterCode : "";
  useEffect(() => setCode(starterCode), [starterCode]);
  const warnings = [
    ...questionWarnings(draft, images),
    ...(reviewUnavailable ? ["Question images could not be checked."] : []),
  ];
  const answered = Array.isArray(answer)
    ? answer.length > 0
    : Boolean(answer) || (draft.type === "code" && code !== draft.starterCode);
  const question: PlayerQuestionData | null =
    draft.type === "single" ||
    draft.type === "multiple" ||
    draft.type === "essay"
      ? {
          id: "lecturer-preview",
          kind: draft.type === "multiple" ? "multi" : draft.type,
          title:
            draft.type === "essay"
              ? "Essay"
              : draft.type === "multiple"
                ? "Multiple choice"
                : "Single choice",
          prompt: draft.content || "Your question content will appear here.",
          options:
            draft.type === "single" || draft.type === "multiple"
              ? draft.options.map((option, index) => ({
                  id: String(index + 1),
                  text: option.text || `Answer option ${index + 1}`,
                }))
              : undefined,
          image:
            draft.type === "essay"
              ? undefined
              : images[0]?.url
                ? { src: images[0].url, alt: images[0].description || "" }
                : undefined,
        }
      : null;
  let formula = "";
  let formulaError = "";
  if (draft.type === "math" && draft.format === "LaTeX" && draft.formula) {
    try {
      formula = katex.renderToString(draft.formula, {
        throwOnError: true,
        trust: false,
        output: "htmlAndMathml",
        maxExpand: 100,
      });
    } catch {
      formulaError = "Unable to render this formula. Check the LaTeX syntax.";
    }
  }

  return (
    <div
      className={cn(
        "min-w-0",
        expanded && "fixed inset-0 z-50 overflow-auto bg-background p-3 sm:p-6",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-2">
          <Monitor aria-hidden className="size-4 text-primary" />
          <h2 className="text-sm font-bold text-primary">
            Live student preview
          </h2>
          <span className="text-xs text-muted-foreground">
            Changes here are not saved
          </span>
        </div>
        {!compact ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setExpanded((value) => !value)}
            aria-label={
              expanded ? "Exit full screen preview" : "Expand preview"
            }
          >
            {expanded ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}
            {expanded ? "Exit full screen" : "Expand"}
          </Button>
        ) : null}
      </div>
      {warnings.length ? (
        <details className="mb-3 rounded border border-warning-border bg-warning px-3 py-2 text-sm text-warning-foreground">
          <summary className="cursor-pointer font-semibold">
            Accessibility check · {warnings.length} issue
            {warnings.length === 1 ? "" : "s"}
          </summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </details>
      ) : (
        <p className="mb-3 rounded border border-success-border bg-success px-3 py-2 text-sm font-semibold text-success-foreground">
          Accessibility check · Ready
        </p>
      )}
      <section
        aria-label="Student exam preview"
        data-contrast={
          mode === "default"
            ? "default"
            : mode === "inverted"
              ? "black"
              : "yellow"
        }
        style={{ "--text-scale": String(size / 100) } as CSSProperties}
        className={cn(
          "@container/preview flex min-w-0 flex-col overflow-hidden rounded border border-border bg-secondary text-foreground",
          expanded
            ? "min-h-[calc(100vh-8rem)]"
            : compact
              ? "min-h-[32rem]"
              : "min-h-[38rem]",
        )}
      >
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-secondary px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-base font-semibold">
              Student · Preview
            </p>
            <p className="text-sm text-muted-foreground">
              {draft.course || "Course assessment"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden text-sm text-muted-foreground sm:inline">
              Question 1 of 1
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-expanded={optionsOpen}
              onClick={() => setOptionsOpen((value) => !value)}
            >
              <Settings2 aria-hidden />
              Options
            </Button>
          </div>
        </header>
        {optionsOpen ? (
          <div
            className="border-b border-border bg-card p-3 sm:p-4"
            aria-label="Display options"
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-semibold">Display options</h3>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Close display options"
                onClick={() => setOptionsOpen(false)}
              >
                <X aria-hidden />
              </Button>
            </div>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">Contrast</legend>
                <div className="flex flex-wrap gap-2">
                  {modes.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      aria-pressed={mode === item.value}
                      onClick={() => setMode(item.value)}
                      className={cn(
                        "flex min-h-10 items-center gap-2 rounded border px-2.5 py-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring",
                        mode === item.value
                          ? "border-primary bg-primary/10 ring-1 ring-primary"
                          : "border-border bg-background",
                      )}
                    >
                      <span
                        data-contrast={item.tokenMode}
                        aria-hidden
                        className={cn(
                          "flex size-6 items-center justify-center rounded border border-border bg-background text-xs text-foreground",
                        )}
                      >
                        Aa
                      </span>
                      {item.label}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">
                  Text size
                </legend>
                <div className="flex flex-wrap gap-2">
                  {sizes.map((item) => (
                    <button
                      key={item}
                      type="button"
                      aria-pressed={size === item}
                      onClick={() => setSize(item)}
                      className={cn(
                        "min-h-10 rounded border px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring",
                        size === item
                          ? "border-primary bg-primary/10 ring-1 ring-primary"
                          : "border-border bg-background",
                      )}
                    >
                      {item}%
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
          </div>
        ) : null}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 p-2 @min-[900px]/preview:flex-row">
          <main
            className="min-h-0 min-w-0 flex-1 overflow-auto rounded border border-border bg-background px-3 py-5 sm:px-5"
            aria-label="Preview question"
          >
            {draft.type === "code" ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">
                    Question 1 / 1 · Coding
                  </p>
                  <span className="text-sm text-muted-foreground">
                    {draft.language || "Select a language"}
                  </span>
                </div>
                <div className="flex gap-1 @min-[700px]/preview:hidden">
                  <Button
                    type="button"
                    variant={codeTab === "problem" ? "default" : "outline"}
                    size="sm"
                    onClick={() => setCodeTab("problem")}
                  >
                    Problem
                  </Button>
                  <Button
                    type="button"
                    variant={codeTab === "code" ? "default" : "outline"}
                    size="sm"
                    onClick={() => setCodeTab("code")}
                  >
                    Code
                  </Button>
                </div>
                <div className="grid min-w-0 gap-2 @min-[700px]/preview:grid-cols-2">
                  <section
                    className={cn(
                      "min-w-0 rounded border border-border bg-card",
                      codeTab === "code" && "hidden @min-[700px]/preview:block",
                    )}
                    aria-label="Coding problem"
                  >
                    <h3 className="flex items-center gap-2 border-b border-border px-3 py-2 font-semibold">
                      <BookOpen aria-hidden className="size-4" />
                      Problem
                    </h3>
                    <div className="max-h-[31rem] space-y-4 overflow-auto p-4">
                      {images.map((item, index) =>
                        item.url ? (
                          <figure key={item.imageId}>
                            <img
                              src={item.url}
                              alt={item.description || ""}
                              className="max-h-64 object-contain"
                            />
                            <figcaption className="text-sm text-muted-foreground">
                              Image {index + 1}:{" "}
                              {item.description ||
                                "Accessible description missing"}
                            </figcaption>
                          </figure>
                        ) : null,
                      )}
                      <h4 className="whitespace-pre-wrap break-words text-xl font-semibold">
                        {draft.content ||
                          "Your coding question will appear here."}
                      </h4>
                      {(
                        [
                          {
                            label: "Input",
                            text: codingDetails?.inputDescription,
                          },
                          {
                            label: "Output",
                            text: codingDetails?.outputDescription,
                          },
                          { label: "Constraints", text: draft.constraints },
                        ] as const
                      )
                        .filter((item) => item.text?.trim())
                        .map((item) => (
                          <div key={item.label}>
                            <h5 className="font-semibold">{item.label}</h5>
                            <p className="whitespace-pre-wrap break-words text-base">
                              {item.text}
                            </p>
                          </div>
                        ))}
                      <p className="text-sm text-muted-foreground">
                        Limits: {codingDetails?.cpuSeconds ?? 2}s CPU ·{" "}
                        {Math.round((codingDetails?.memoryKb ?? 128000) / 1024)}{" "}
                        MB memory
                      </p>
                      {draft.testCases.filter((test) => test.isPublic).map((test, index) => <div key={test.id}>
                        <h5 className="font-semibold">Sample {index + 1}</h5>
                        <div className="mt-2 grid gap-2 sm:grid-cols-2">
                          {[
                            { label: "Input", text: test.input },
                            { label: "Output", text: test.expectedOutput },
                          ].map((item) => (
                            <div key={item.label} className="min-w-0">
                              <p className="text-sm text-muted-foreground">
                                {item.label}
                              </p>
                              <pre className="mt-1 min-h-12 whitespace-pre-wrap break-words rounded border border-border bg-muted/40 p-2 font-mono text-sm">
                                {item.text || "—"}
                              </pre>
                            </div>
                          ))}
                        </div>
                      </div>)}
                    </div>
                  </section>
                  <section
                    className={cn(
                      "min-w-0 rounded border border-border bg-card",
                      codeTab === "problem" &&
                        "hidden @min-[700px]/preview:block",
                    )}
                    aria-label="Coding workspace"
                  >
                    <h3 className="flex items-center gap-2 border-b border-border px-3 py-2 font-semibold">
                      <Code2 aria-hidden className="size-4" />
                      Code
                    </h3>
                    <label htmlFor="lecturer-preview-code" className="sr-only">
                      Code editor
                    </label>
                    <textarea
                      id="lecturer-preview-code"
                      spellCheck={false}
                      value={code}
                      onChange={(event) => setCode(event.target.value)}
                      className="min-h-64 w-full resize-y bg-background p-4 font-mono text-base text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border p-3">
                      <span className="text-sm text-muted-foreground">
                        Preview only · {draft.language || "No runtime"}
                      </span>
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setCode(draft.starterCode)}
                        >
                          <RotateCcw aria-hidden />
                          Reset
                        </Button>
                        <Button type="button" size="sm" disabled>
                          <Play aria-hidden />
                          Run
                        </Button>
                      </div>
                    </div>
                    <div className="border-t border-border p-3">
                      <h4 className="font-semibold">Results</h4>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Run results are available in the student app during an
                        exam.
                      </p>
                    </div>
                  </section>
                </div>
                {audio?.question}
              </div>
            ) : question ? (
              <div className="mx-auto max-w-player space-y-3">
                <PlayerQuestion
                  question={question}
                  questionNumber={1}
                  questionCount={1}
                  answer={answer}
                  flagged={flagged}
                  onAnswerChange={setAnswer}
                  onReset={() => setAnswer(undefined)}
                  onToggleFlag={() => setFlagged((value) => !value)}
                />
                {draft.type === "essay" && draft.instructions ? (
                  <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                    {draft.instructions}
                  </p>
                ) : null}
                {images
                  .slice(1)
                  .map((item, index) =>
                    item.url ? (
                      <img
                        key={item.imageId}
                        src={item.url}
                        alt={item.description || `Question image ${index + 2}`}
                        className="max-h-64 object-contain"
                      />
                    ) : null,
                  )}
                {audio?.question}
                {draft.type === "single" || draft.type === "multiple"
                  ? draft.options.map((_, index) => (
                      <div key={index}>{audio?.option?.(index)}</div>
                    ))
                  : null}
              </div>
            ) : (
              <div className="mx-auto max-w-player space-y-4">
                <div className="flex items-center justify-between">
                  <p className="font-semibold">Question 1 / 1</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setFlagged((value) => !value)}
                  >
                    <Flag aria-hidden />
                    {flagged ? "Flagged" : "Flag for review"}
                  </Button>
                </div>
                <h3 className="whitespace-pre-wrap text-xl font-semibold">
                  {draft.content || "Your question content will appear here."}
                </h3>
                {draft.type === "math" ? (
                  <>
                    {draft.format === "MathML" ? (
                      <pre className="overflow-auto rounded border p-3">
                        <code>{draft.formula}</code>
                      </pre>
                    ) : (
                      <div
                        className="overflow-auto"
                        dangerouslySetInnerHTML={{ __html: formula }}
                      />
                    )}
                    {formulaError ? (
                      <p role="status" className="text-destructive">
                        {formulaError}
                      </p>
                    ) : null}
                    <p className="whitespace-pre-wrap">{draft.description}</p>
                  </>
                ) : (
                  <>
                    {image ? (
                      <img
                        src={image}
                        alt={draft.type === "diagram" ? draft.alt : ""}
                        className="max-h-64 object-contain"
                      />
                    ) : null}
                    <p className="whitespace-pre-wrap">
                      {draft.type === "diagram" ? draft.description : ""}
                    </p>
                  </>
                )}
                {audio?.question}
              </div>
            )}
          </main>
          <aside
            className="flex w-full shrink-0 flex-col gap-3 rounded border border-border bg-card p-4 @min-[900px]/preview:w-56"
            aria-label="Question navigation"
          >
            <div>
              <h3 className="font-semibold">Questions</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {answered ? 1 : 0} answered · {flagged ? 1 : 0} flagged
              </p>
            </div>
            <button
              type="button"
              aria-current="page"
              className="flex size-12 items-center justify-center rounded border-2 border-primary bg-primary/10 font-semibold text-primary"
            >
              1{answered ? <Check aria-hidden className="ml-1 size-3" /> : null}
            </button>
            <div className="mt-auto border-t border-border pt-3 text-sm text-muted-foreground">
              Select a question to navigate during an exam.
            </div>
          </aside>
        </div>
        <footer className="flex items-center justify-between gap-3 border-t border-border bg-card px-4 py-3 text-sm">
          <span className="text-muted-foreground">
            Question 1 of 1 · {draft.points || "0"}{" "}
            {Number(draft.points) === 1 ? "point" : "points"}
          </span>
          <Button type="button" variant="outline" size="sm" disabled>
            Review and submit
          </Button>
        </footer>
      </section>
    </div>
  );
}
