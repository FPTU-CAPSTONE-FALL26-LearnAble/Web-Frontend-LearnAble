import { codingLanguageLabel } from "@/features/shared/codingLanguageLabel";
import { ScrollRegion } from "@/components/workbench/Workbench";
import { CodeEditor } from "@/shared/ui/patterns/exam/CodeEditor";
import { parseCodingQuestionDetails } from "./parseCodingQuestionDetails";

function CodeBlock({ label, value, stretch = false }: { label: string; value: string; stretch?: boolean }) {
  return <ScrollRegion label={label} className={`${stretch ? "min-h-20 flex-1 " : ""}max-h-80 overflow-auto rounded-lg border border-border bg-muted/30 p-4 focus-visible:outline-2 focus-visible:outline-ring`}>
    <pre className="font-mono text-sm leading-relaxed">{value === "" ? "(empty)" : value}</pre>
  </ScrollRegion>;
}

export function CodingQuestionDetails({ content }: { content: string }) {
  const details = parseCodingQuestionDetails(content);
  if (!details) return <div className="pb-4 pt-2"><p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{content}</p></div>;

  return <div className="min-w-0 space-y-6 pb-4 pt-2">
    <section aria-label="Problem statement" className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h4 className="font-semibold text-primary">Problem statement</h4>
        <p className="text-sm text-muted-foreground">Language: <span className="font-medium text-foreground">{codingLanguageLabel(details.language.replace(/\.$/, ""))}</span></p>
      </div>
      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{details.statement || "No problem statement provided."}</p>
    </section>
    <div className="grid min-w-0 gap-5 border-t border-border pt-5 md:grid-cols-2">
      <section aria-label="Input description" className="min-w-0 space-y-2">
        <h4 className="font-semibold text-primary">Input</h4>
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{details.input || "Not specified."}</p>
      </section>
      <section aria-label="Output description" className="min-w-0 space-y-2">
        <h4 className="font-semibold text-primary">Output</h4>
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{details.output || "Not specified."}</p>
      </section>
    </div>
    {details.constraints ? <section aria-label="Constraints" className="space-y-2">
      <h4 className="font-semibold text-primary">Constraints</h4>
      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{details.constraints}</p>
    </section> : null}
    {details.starterCode !== null ? <section aria-label="Question starter code" className="min-w-0 space-y-3 border-t border-border pt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="font-semibold text-primary">Starter code</h4>
        <p className="text-xs text-muted-foreground">Code provided with the question.</p>
      </div>
      <div className="max-h-80 overflow-auto rounded-lg border border-border">
        <CodeEditor key={details.starterCode} initialValue={details.starterCode} label="Question starter code source" readOnly onChange={() => {}} />
      </div>
    </section> : null}
    {details.examples.length ? <section aria-label="Public examples" className="min-w-0 space-y-5 border-t border-border pt-5">
      {details.examples.map((example, index) => <div key={index} className="min-w-0 space-y-3">
        <h4 className="font-semibold text-primary">Example {index + 1}</h4>
        <div className="grid min-w-0 gap-4 md:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-2"><h5 className="text-sm font-medium">Sample input</h5><CodeBlock label={`Example ${index + 1} input`} value={example.input} stretch /></div>
          <div className="flex min-w-0 flex-col gap-2"><h5 className="text-sm font-medium">Expected output</h5><CodeBlock label={`Example ${index + 1} expected output`} value={example.output} stretch /></div>
        </div>
      </div>)}
    </section> : null}
  </div>;
}
