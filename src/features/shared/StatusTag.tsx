import { Check, X, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/shared/ui/cn";

/**
 * What a status means to the student, not which colour it is:
 *
 * - `attention`: needs them now (room open, unread, awaiting grading)
 * - `positive`: went well or is ready (passed)
 * - `negative`: went wrong or will not happen (not passed, cancelled)
 * - `info`: worth knowing (scheduled, graded)
 * - `neutral`: done, nothing to do (finished, read)
 *
 * Each tone is a pair of theme tokens whose text is at least 7:1 on its fill
 * in every contrast theme, with a border in the same colour as the words so
 * the tag stands out from the card. The words and the icon still say the
 * status: colour only helps it stand out, it never carries it alone.
 */
export type StatusTone = "attention" | "positive" | "negative" | "info" | "neutral";

const TONES: Record<StatusTone, string> = {
  attention: "bg-warning text-warning-foreground",
  positive: "bg-success text-success-foreground",
  negative: "bg-danger text-danger-foreground",
  info: "bg-info text-info-foreground",
  neutral: "bg-transparent text-foreground",
};

type Props = {
  tone: StatusTone;
  icon?: LucideIcon;
  /** `large` for a result that is the point of the card (passed or not). */
  size?: "default" | "large";
  className?: string;
  children: ReactNode;
};

export function StatusTag({ tone, icon: Icon, size = "default", className, children }: Props) {
  return (
    <span
      data-tone={tone}
      className={cn(
        "inline-flex w-fit items-center gap-2 rounded-md border-2 border-current px-3 py-1 font-extrabold tracking-wide uppercase",
        size === "large" ? "text-xl" : "text-base",
        TONES[tone],
        className,
      )}
    >
      {Icon ? <Icon aria-hidden className={cn("shrink-0", size === "large" ? "size-6" : "size-5")} strokeWidth={2.5} /> : null}
      {children}
    </span>
  );
}

/** Passed or not: the outcome a student looks for first, so it is the larger tag. */
export function PassTag({ passed, children }: { passed: boolean; children: string }) {
  return (
    <StatusTag tone={passed ? "positive" : "negative"} icon={passed ? Check : X} size="large">
      {children}
    </StatusTag>
  );
}
