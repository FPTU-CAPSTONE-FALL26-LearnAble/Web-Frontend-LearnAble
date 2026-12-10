import { Children, cloneElement, isValidElement, type ReactElement } from "react";
import { Check, Circle } from "lucide-react";
import { RequiredMark } from "@/components/workbench/Fields";
import { cn } from "@/lib/utils";

export function PreparationHeader({ title, description }: { title: string; description?: string }) {
  return <header className="border-b border-border pb-5"><h1 className="text-3xl font-semibold tracking-tight text-primary">{title}</h1>{description ? <p className="mt-2 max-w-3xl text-sm text-muted-foreground">{description}</p> : null}</header>;
}

export function PreparationSteps({ steps, current }: { steps: string[]; current: number }) {
  return <ol aria-label="Preparation progress" className="grid gap-2 md:auto-cols-fr md:grid-flow-col">{steps.map((step, index) => <li key={step} className={cn("flex min-h-11 items-center gap-3 rounded-xl border px-3 text-sm font-semibold", index === current ? "border-primary bg-primary/10 text-primary" : index < current ? "border-success-border bg-success text-success-foreground" : "border-border bg-card text-muted-foreground")}><span className="grid size-6 shrink-0 place-items-center rounded-full border border-current">{index < current ? <Check className="size-4" /> : <Circle className="size-3 fill-current" />}</span>{step}</li>)}</ol>;
}

/**
 * A labelled control. `required` adds the red asterisk and, when the child is a single
 * control (an input or a select), marks it aria-required for screen readers.
 */
export function Field({ label, hint, required = false, children }: { label: string; hint?: string; required?: boolean; children: React.ReactNode }) {
  const only = Children.count(children) === 1 && isValidElement(children) && children.type !== "div" ? (children as ReactElement<{ "aria-required"?: boolean }>) : null;
  const control = required && only ? cloneElement(only, { "aria-required": true }) : children;
  return <label className="grid min-w-0 gap-2 text-sm font-semibold"><span className="flex items-center gap-2">{label}{required ? <RequiredMark /> : null}</span>{control}{hint ? <span className="text-xs font-normal text-muted-foreground">{hint}</span> : null}</label>;
}

export function ApiNotice({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "error" | "success" }) {
  return <div role={tone === "error" ? "alert" : "status"} className={cn("rounded-xl border p-4 text-sm", tone === "error" && "border-destructive/40 bg-destructive/10 text-destructive", tone === "success" && "border-success-border bg-success text-success-foreground", tone === "info" && "border-border bg-muted/50 text-foreground")}>{children}</div>;
}
