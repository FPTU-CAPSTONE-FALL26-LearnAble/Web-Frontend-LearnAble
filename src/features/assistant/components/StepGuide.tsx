import { Check } from "lucide-react";
import { vi } from "@/shared/strings/vi";
import { cn } from "@/shared/ui/cn";

const t = vi.assistant.steps;

export const STEPS = ["course", "how", "ask", "answer"] as const;
export type Step = (typeof STEPS)[number];

/**
 * Where the student is in asking a question, and a way back to any step.
 * It guides, it does not gate: every step stays open at all times.
 *
 * Each state reads without colour: a tick and the word "done" for earlier
 * steps, a thick border and `aria-current="step"` for the current one.
 */
export function StepGuide({ current, onGo }: { current: Step; onGo: (step: Step) => void }) {
  const index = STEPS.indexOf(current);
  return (
    <nav aria-label={t.label} className="flex flex-col gap-3">
      <p className="text-xl font-bold">{t.progress(index + 1, STEPS.length)}</p>
      {/* The bar repeats the sentence above for sighted students; screen readers get the sentence. */}
      <div aria-hidden className="flex gap-1.5">
        {STEPS.map((step, i) => (
          <span
            key={step}
            className={cn(
              "h-3 flex-1 rounded-full border-2 border-foreground",
              i <= index ? "bg-foreground" : "bg-background",
            )}
          />
        ))}
      </div>
      <ol className="flex flex-col gap-1">
        {STEPS.map((step, i) => {
          const isCurrent = i === index;
          const done = i < index;
          return (
            <li key={step}>
              <button
                type="button"
                aria-current={isCurrent ? "step" : undefined}
                onClick={() => onGo(step)}
                className={cn(
                  "flex min-h-12 w-full items-center gap-3 rounded-xl border-2 px-3 text-left text-lg hover:bg-muted focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  isCurrent ? "border-foreground bg-muted font-bold" : "border-transparent",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-full border-2 border-foreground font-bold",
                    done || isCurrent ? "bg-foreground text-background" : "bg-background",
                  )}
                >
                  {done ? <Check className="size-5" strokeWidth={3} /> : i + 1}
                </span>
                <span>
                  <span className="sr-only">{`${i + 1}. `}</span>
                  {t.names[step]}
                  {done ? <span className="sr-only">{`, ${t.done}`}</span> : null}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
