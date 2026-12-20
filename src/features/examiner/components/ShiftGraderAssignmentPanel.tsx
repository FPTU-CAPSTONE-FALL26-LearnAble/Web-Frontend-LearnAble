import { useListPagination } from "@/components/workbench/useListPagination";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { UserRoundCheck } from "lucide-react";
import { PersonOption } from "@/components/workbench/PersonAvatar";
import { Button } from "@/shared/ui/primitives/button";
import { Checkbox } from "@/shared/ui/primitives/checkbox";
import { Input } from "@/shared/ui/primitives/input";
import { Textarea } from "@/shared/ui/primitives/textarea";
import { applyShiftAssignment, assignmentFailureMessage, commonGraders, loadShiftGrading, planShiftAssignment, type AssignmentPlan } from "../workflow/shiftGrading";
const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().trim();

export function ShiftGraderAssignmentPanel({ scheduleId, onChanged }: { scheduleId: string; onChanged: () => unknown }) {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["examiner", "shift-grading", scheduleId], queryFn: () => loadShiftGrading(scheduleId), retry: false });
  const [scope, setScope] = useState("shift");
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [replace, setReplace] = useState(false);
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState<AssignmentPlan | null>(null);
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: async (plan: AssignmentPlan) => {
      const fresh = await loadShiftGrading(scheduleId);
      const rooms = scope === "shift" ? fresh.rooms : fresh.rooms.filter((room) => room.id === scheduleId);
      const updated = planShiftAssignment(rooms, selected, replace);
      if (plan.signature !== updated.signature) throw new Error("Assignment data changed. Refresh and preview again before confirming.");
      return applyShiftAssignment(plan, note);
    },
    onSuccess: async () => {
      setPreview(null);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["examiner", "shift-grading"] }),
        client.invalidateQueries({ queryKey: ["examiner", "grading-assignments"] }),
        client.invalidateQueries({ queryKey: ["examiner", "gradebook"] }),
        client.invalidateQueries({ queryKey: ["examiner", "gradebook-summary"] }),
        client.invalidateQueries({ queryKey: ["examiner", "grading-detail"] }),
        client.invalidateQueries({ queryKey: ["lecturer"] }),
        Promise.resolve(onChanged()),
      ]);
    },
    onError: () => setPreview(null),
  });
  const clearPreview = () => { setPreview(null); setError(""); save.reset(); };
  const rooms = scope === "shift" ? (query.data?.rooms ?? []) : (query.data?.rooms ?? []).filter((room) => room.id === scheduleId);
  const candidates = commonGraders(rooms);
  const shown = candidates.filter((candidate) => normalize(`${candidate.fullName} ${candidate.userCode}`).includes(normalize(search)));
  const candidateList = useListPagination(shown, `${scheduleId}:${scope}:${search}`, "Grader selection pages");
  if (query.isPending) return <section aria-label="Shift grader assignment" className="rounded-xl border border-border p-5"><p role="status">Loading rooms and grading assignments…</p></section>;
  if (query.isError || !query.data) return <section aria-label="Shift grader assignment" className="space-y-3 rounded-xl border border-border p-5"><h2 className="font-bold text-primary">Shift grading assignment</h2><p role="alert" className="text-sm text-destructive">The entire shift could not be loaded. Refresh before assigning graders.</p><Button size="exam-compact" variant="outline" onClick={() => void query.refetch()}>Retry shift data</Button></section>;
  const data = query.data;
  if (!data.rooms.some((room) => room.rows.some((row) => row.requiresMarkingConfirmation) || room.assignments.length > 0)) return null;
  const allCandidates = [...new Map(rooms.flatMap((room) => room.candidates).map((candidate) => [candidate.lecturerId, candidate])).values()];
  const current = [...new Set(rooms.flatMap((room) => room.assignments.flatMap((item) => item.lecturerId ? [item.lecturerId] : [])))];
  const reassignments = preview?.changes.filter((item) => item.previousLecturerId).length ?? 0;
  const busy = save.isPending || query.isFetching;
  return <section id="shift-grading-assignment" aria-label="Shift grader assignment" className="overflow-hidden rounded-xl border border-border bg-card">
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3"><h2 className="flex items-center gap-2 text-base font-bold text-primary"><UserRoundCheck className="size-5" aria-hidden />Shift grading assignment</h2><span className="text-xs text-muted-foreground">{data.rooms.length} room{data.rooms.length === 1 ? "" : "s"}</span></header>
    <fieldset disabled={busy} className="space-y-2 p-4">
      <legend className="mb-2 block text-sm font-semibold">Choose assignment scope and lecturers</legend>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        {data.rooms.length > 1 ? <div className="flex items-center gap-2"><label htmlFor="grading-scope" className="text-sm font-semibold">Scope</label><select id="grading-scope" aria-label="Assignment scope" value={scope} className="min-h-11 max-w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring" onChange={(event) => { setScope(event.target.value); setSelected([]); clearPreview(); }}><option value="shift">Entire shift ({data.rooms.length} rooms)</option><option value="room">Current room only</option></select></div> : null}
        <label htmlFor="replace-shift-graders" className="flex min-h-11 items-center gap-2 text-sm"><Checkbox id="replace-shift-graders" checked={replace} onCheckedChange={(value) => { setReplace(value === true); clearPreview(); }} />Reassign existing papers</label>
        <div className="w-full sm:ml-auto sm:w-64"><label htmlFor="shift-grader-search" className="mb-2 block text-sm font-semibold">Search lecturers</label><Input id="shift-grader-search" size="exam" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search lecturers…" /></div><div><Button size="exam-compact" variant="outline" disabled={!selected.length} onClick={() => { try { setPreview(planShiftAssignment(rooms, selected, replace)); setError(""); save.reset(); } catch (failure) { setError(failure instanceof Error ? failure.message : "Refresh the shift and try again."); } }}>Preview assignment</Button></div>
      </div>
      {replace ? <div className="space-y-2 text-sm"><label htmlFor="shift-grading-reason" className="block font-semibold">Reason for changing graders</label><Textarea id="shift-grading-reason" maxLength={4000} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Reason for reassignment" /></div> : null}
      <div className="flex items-center gap-2 text-xs text-muted-foreground"><span>{selected.length} selected</span>{selected.length ? <button type="button" className="inline-flex min-h-11 items-center px-2 font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring" onClick={() => { setSelected([]); clearPreview(); }}>Clear</button> : null}</div>
      <ul aria-label="Lecturers for this shift" className="grid max-h-36 gap-1 overflow-y-auto rounded-lg border border-border p-1 sm:grid-cols-2 xl:grid-cols-3">
        {candidateList.items.map((candidate) => <li key={candidate.lecturerId}><label htmlFor={`shift-grader-${candidate.lecturerId}`} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 py-2 ${selected.includes(candidate.lecturerId) ? "bg-accent" : "hover:bg-muted/40"}`}><Checkbox id={`shift-grader-${candidate.lecturerId}`} aria-label={`Select ${candidate.fullName}`} checked={selected.includes(candidate.lecturerId)} onCheckedChange={(value) => { setSelected((current) => value === true ? [...new Set([...current, candidate.lecturerId])] : current.filter((id) => id !== candidate.lecturerId)); clearPreview(); }} /><PersonOption name={candidate.fullName} code={candidate.userCode} avatarUrl={candidate.avatarUrl} /></label></li>)}
        {!shown.length ? <li className="p-3 text-sm text-muted-foreground sm:col-span-2 xl:col-span-3">{candidates.length ? "No matching lecturers." : "No eligible lecturers or pending Essay attempts."}</li> : null}
      </ul>
      {candidateList.pagination}
    </fieldset>
    {error ? <p role="alert" className="px-5 pb-5 text-sm text-destructive">{error}</p> : null}
    {preview ? <section aria-label="Assignment preview" className="space-y-3 border-t border-border bg-muted/20 px-4 py-3">
      {!preview.changes.length ? <p role="status" className="text-sm text-muted-foreground">No assignment changes are needed.</p> : <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-semibold">{preview.changes.length} papers to assign{reassignments ? ` · ${reassignments} reassigned` : ""}</p>
          <Button size="exam-compact" disabled={busy || reassignments > 0 && !note.trim()} onClick={() => save.mutate(preview)}>{save.isPending ? "Assigning…" : "Confirm assignment"}</Button>
        </div>
        <ul aria-label="Planned lecturer workload" className="grid gap-x-6 gap-y-2 sm:grid-cols-2 xl:grid-cols-3">{preview.distribution.filter((item) => item.changed > 0).map((item) => {
          const lecturer = candidates.find((candidate) => candidate.lecturerId === item.lecturerId);
          return <li key={item.lecturerId} className="flex min-w-0 items-center justify-between gap-2 text-sm"><PersonOption name={lecturer?.fullName} code={lecturer?.userCode} avatarUrl={lecturer?.avatarUrl} /><span className="shrink-0 font-semibold tabular-nums">{item.changed} papers</span></li>;
        })}</ul>
        {preview.preserved || preview.excluded ? <p className="text-xs text-muted-foreground">{[preview.preserved ? `${preview.preserved} unchanged` : "", preview.excluded ? `${preview.excluded} ineligible` : ""].filter(Boolean).join(" · ")}</p> : null}
        {reassignments > 0 ? <p className="text-xs text-warning-foreground">Enter a reason above. Reassigned papers will need review again.</p> : null}
      </>}
    </section> : null}
    {save.isPending ? <p role="status" className="px-5 pb-5 text-sm">Saving assignments across the selected rooms. Keep this page open until the result appears.</p> : null}
    {save.isError ? <div role="alert" className="space-y-3 border-t border-border p-5"><p className="text-sm text-destructive">{assignmentFailureMessage(save.error)}</p><Button size="exam-compact" variant="outline" disabled={busy} onClick={() => { clearPreview(); void query.refetch(); }}>Refresh shift data</Button></div> : null}
    {save.data ? <section aria-label="Assignment result" className="space-y-3 border-t border-border p-5"><p role="status" className="font-semibold">{save.data.assigned} assigned · {save.data.failed.length} failed</p>{save.data.failed.length ? <><p className="text-sm text-muted-foreground">Successful assignments have been saved. Refresh and preview again to handle the remaining attempts.</p><ul className="max-h-48 space-y-2 overflow-auto text-sm">{save.data.failed.map(({ assignment, message }) => <li key={assignment.attemptId}><strong>{assignment.roomName} · {assignment.studentName}:</strong> {message}</li>)}</ul><Button size="exam-compact" variant="outline" disabled={busy} onClick={() => { clearPreview(); void query.refetch(); }}>Refresh and preview remaining</Button></> : null}</section> : null}
    {current.length ? <details className="border-t border-border px-4"><summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring">Assigned lecturers · {current.length}</summary><ul className="grid max-h-48 gap-x-6 gap-y-3 overflow-y-auto pb-4 sm:grid-cols-2">{current.map((id) => {
      const lecturer = allCandidates.find((candidate) => candidate.lecturerId === id);
      const confirmed = rooms.flatMap((room) => room.assignments).filter((item) => item.lecturerId === id).every((item) => item.markingCompletedAt);
      return <li key={id} className="flex min-w-0 flex-wrap items-center justify-between gap-2"><PersonOption name={lecturer?.fullName ?? "Assigned lecturer"} code={lecturer?.userCode} avatarUrl={lecturer?.avatarUrl} /><span className={`text-xs ${confirmed ? "text-success-foreground" : "text-muted-foreground"}`}>{confirmed ? "Confirmed" : "Pending"}</span></li>;
    })}</ul></details> : null}
  </section>;
}
