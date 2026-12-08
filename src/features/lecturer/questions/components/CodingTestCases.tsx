import { useId, useState } from "react";
import { ChevronDown, Plus, Trash2 } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { createCodingTestCase, type CodingTestCaseDraft } from "../model";
import { ChoiceField, TextField } from "./QuestionFields";
import { codingPointErrors, displayedCasePoints, distributeCasePoints, pointUnits } from "../model/codingPoints";

export function CodingTestCases({ cases, maximum, onChange }: { cases: CodingTestCaseDraft[]; maximum: string; onChange: (cases: CodingTestCaseDraft[]) => void }) {
  const prefix = useId();
  const [expanded, setExpanded] = useState<string | null>(null);
  const publicCount = cases.filter((test) => test.isPublic).length;
  const totalWeight = cases.reduce((sum, test) => sum + test.weight, 0);
  const errors = codingPointErrors(cases, maximum);
  const directPoints = cases.some((test) => test.points !== undefined);
  const allocated = directPoints ? cases.reduce((sum, test) => sum + (pointUnits(test.points ?? "") ?? 0), 0) / 100 : Number(maximum);
  const update = (id: string, changes: Partial<CodingTestCaseDraft>) => onChange(cases.map((test) => test.id === id ? { ...test, ...changes } : test));
  return (
    <section aria-labelledby={`${prefix}-heading`} className="space-y-4 rounded-xl border-2 border-border p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 id={`${prefix}-heading`} className="text-base font-bold text-primary">Test cases</h3>
          <p className="mt-1 text-sm text-muted-foreground">{cases.length}/20 cases · {publicCount} public · {cases.length - publicCount} hidden</p>
        </div>
        <Button type="button" size="exam-compact" variant="outline" disabled={cases.length >= 20} onClick={() => {
          const test = { ...createCodingTestCase(), points: String(Math.max(0, Math.round((Number(maximum) - allocated) * 100)) / 100) };
          onChange([...cases.map((item) => ({ ...item, points: displayedCasePoints(item, cases, maximum) })), test]);
          setExpanded(test.id);
        }}><Plus aria-hidden />Add test case</Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted/40 px-3 py-2">
        <p aria-live="polite" className="text-sm"><span className="text-muted-foreground">Allocated points</span> <strong className="tabular-nums">{Number.isFinite(allocated) ? Number(allocated.toFixed(2)) : "—"} / {maximum || "—"}</strong></p>
        <Button type="button" size="exam-compact" variant="ghost" disabled={(pointUnits(maximum) ?? 0) < cases.length} onClick={() => onChange(distributeCasePoints(cases, maximum))}>Distribute equally</Button>
      </div>
      <p className="text-sm text-muted-foreground">Set how many points each passed case earns. Keep at least one public and one hidden case.</p>
      {errors.length ? <p role="alert" className="text-sm text-destructive">{errors[0]}</p> : null}
      {!publicCount || publicCount === cases.length ? <p role="alert" className="text-sm text-destructive">Include at least one public and one hidden test case.</p> : null}
      <ol className="divide-y divide-border rounded-lg border border-border">
        {cases.map((test, index) => {
          const open = expanded === test.id;
          const id = `${prefix}-${test.id}`;
          const points = displayedCasePoints(test, cases, maximum);
          const units = pointUnits(points);
          const validPoints = test.points === undefined || (units !== null && units > 0);
          const approximate = test.points === undefined && totalWeight > 0 && Math.abs(Number(points) - Number(maximum) * test.weight / totalWeight) > 0.00000001;
          return <li key={test.id}>
            <div className="flex items-center gap-2 px-3">
              <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setExpanded(open ? null : test.id)} className="flex min-h-14 min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <ChevronDown aria-hidden className={`size-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
                <span className="font-semibold">Test case {index + 1}</span>
                <span className="text-sm text-muted-foreground">{test.isPublic ? "Public" : "Hidden"}</span>
                <span className="text-sm font-semibold tabular-nums sm:ml-auto">{approximate ? "≈ " : ""}{points || "—"} {Number(points) === 1 ? "point" : "points"}</span>
              </button>
              <Button type="button" size="icon-exam" variant="ghost" aria-label={`Remove test case ${index + 1}`} disabled={cases.length <= 2} onClick={() => { onChange(cases.filter((item) => item.id !== test.id).map((item) => ({ ...item, points: displayedCasePoints(item, cases, maximum) }))); if (open) setExpanded(null); }}><Trash2 aria-hidden /></Button>
            </div>
            <div id={id} hidden={!open} className="space-y-4 border-t border-border bg-muted/20 p-4">
              {open ? <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <ChoiceField label={`Test case ${index + 1} visibility`} value={test.isPublic ? "public" : "hidden"} options={[{ value: "public", label: "Public — shown to students" }, { value: "hidden", label: "Hidden — used for grading" }]} onChange={(value) => update(test.id, { isPublic: value === "public" })} />
                  <TextField label={`Test case ${index + 1} points`} type="number" min="0.01" max={maximum} step="0.01" value={points} error={validPoints ? undefined : "Enter at least 0.01 points, using at most 2 decimal places."} onChange={(value) => onChange(cases.map((item) => ({ ...item, points: item.id === test.id ? value : displayedCasePoints(item, cases, maximum) })))} />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField label={`Test case ${index + 1} input`} multiline value={test.input} onChange={(input) => update(test.id, { input })} error={test.input.length > 8192 || test.input.includes("\0") ? "Use at most 8,192 characters without null characters." : undefined} />
                  <TextField label={`Test case ${index + 1} expected output`} multiline value={test.expectedOutput} onChange={(expectedOutput) => update(test.id, { expectedOutput })} error={test.expectedOutput.length > 8192 || test.expectedOutput.includes("\0") ? "Use at most 8,192 characters without null characters." : undefined} />
                </div>
                <p className="text-xs text-muted-foreground">Empty input or output is allowed. Spaces matter when comparing output.</p>
              </> : null}
            </div>
          </li>;
        })}
      </ol>
      <p className="text-xs text-muted-foreground">Use 2–20 cases. Their points must add up to the question points. Approximate values keep the existing score split until you edit them.</p>
    </section>
  );
}
