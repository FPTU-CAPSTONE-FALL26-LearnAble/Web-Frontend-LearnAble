import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ResizeHandle } from "@/shared/ui/patterns/exam/SplitLayout";
import { CodeEditor } from "@/shared/ui/patterns/exam/CodeEditor";
import { cn } from "@/shared/ui/cn";

/** A review surface with the same problem → code order as the student workspace. */
export function CodingGradingWorkspace({ problem, answer }: { problem: ReactNode; answer: ReactNode }) {
  const [panel, setPanel] = useState<"problem" | "answer">("problem");
  const [problemShare, setProblemShare] = useState(45);
  const areaRef = useRef<HTMLDivElement>(null);
  return <div className="min-w-0">
    <div role="group" aria-label="Coding review panels" className="mb-3 grid grid-cols-2 gap-2 lg:hidden">
      <button type="button" aria-pressed={panel === "problem"} onClick={() => setPanel("problem")} className={cn("min-h-11 rounded-md border border-border px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring", panel === "problem" && "border-primary bg-accent text-primary")}>Problem</button>
      <button type="button" aria-pressed={panel === "answer"} onClick={() => setPanel("answer")} className={cn("min-h-11 rounded-md border border-border px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring", panel === "answer" && "border-primary bg-accent text-primary")}>Code & results</button>
    </div>
    <div ref={areaRef} className="grid min-w-0 gap-2 lg:[grid-template-columns:var(--coding-review-columns)]" style={{ "--coding-review-columns": `minmax(0, ${problemShare}fr) 0.75rem minmax(0, ${100 - problemShare}fr)` } as CSSProperties}>
      <section aria-label="Coding problem" className={cn("min-w-0 rounded-lg border border-border bg-card p-4", panel !== "problem" && "hidden lg:block")}>{problem}</section>
      <div className="hidden lg:flex"><ResizeHandle orientation="vertical" label="Resize problem and code" value={problemShare} min={30} max={70} onChange={setProblemShare} areaRef={areaRef} /></div>
      <section aria-label="Code and grading results" className={cn("min-w-0 space-y-4 rounded-lg border border-border bg-card p-4", panel !== "answer" && "hidden lg:block")}>{answer}</section>
    </div>
  </div>;
}

export function ReadOnlySubmission({ code, label = "Submitted source code" }: { code: string; label?: string }) {
  return <div className="min-w-0 space-y-2">
    <h5 className="text-sm font-semibold">{label}</h5>
    {!code.trim() ? <p className="text-sm text-muted-foreground">No code submitted.</p> : null}
    <div className="min-h-64 overflow-hidden rounded-md border border-border">
      <CodeEditor key={code} initialValue={code} label={label} readOnly onChange={() => {}} className="min-h-64" />
    </div>
  </div>;
}
