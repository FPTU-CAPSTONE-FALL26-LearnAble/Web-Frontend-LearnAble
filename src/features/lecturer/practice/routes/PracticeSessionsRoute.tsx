import { ChoiceSelect } from "@/components/workbench/Fields";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { CalendarClock, ChevronRight, Download, LoaderCircle, Play, Plus, Users, X } from "lucide-react";
import { describeError } from "@/app/providers";
import { getSubjects } from "@/api/catalog";
import { fetchAllPages } from "@/api/pagination";
import { getExamPaperBank } from "@/api/exams";
import { createPracticeSession, exportPracticeResults, getPracticeSession, getPracticeSessions, releasePracticeResults, setPracticeStudents, transitionPracticeSession } from "@/api/practiceSessions";
import { Button } from "@/shared/ui/primitives/button";
import { cn } from "@/shared/ui/cn";
import { Checkbox } from "@/shared/ui/primitives/checkbox";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/primitives/select";
import { Textarea } from "@/shared/ui/primitives/textarea";
import { toast } from "@/shared/ui/primitives/toast";
import { PracticeGradingDialog } from "@/features/lecturer/practice/components/PracticeGradingDialog";

const localValue = (hours: number) => { const d = new Date(Date.now() + hours * 3600000); d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5, 0, 0); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

export function PracticeSessionsRoute() {
  const client = useQueryClient();
  const [selectedId, setSelectedId] = useState("");
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState("");
  const [paperId, setPaperId] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const subjectCatalog = useQuery({ queryKey: ["catalog", "subjects", "schedule-filter"], queryFn: () => fetchAllPages((PageNumber, PageSize) => getSubjects({ PageNumber, PageSize })) });
  const [name, setName] = useState("");
  const [opensAt, setOpensAt] = useState(() => localValue(1));
  const [closesAt, setClosesAt] = useState(() => localValue(25));
  const [duration, setDuration] = useState("60");
  const [studentIds, setStudentIds] = useState("");
  const [showAnswers, setShowAnswers] = useState(true);
  const [gradingAttempt, setGradingAttempt] = useState<{ attemptId: string; studentName: string } | null>(null);
  const sessions = useQuery({ queryKey: ["lecturer", "practice-sessions"], queryFn: getPracticeSessions });
  const papers = useQuery({ queryKey: ["exam-paper-bank", "practice-sessions"], queryFn: getExamPaperBank });
  const detail = useQuery({ queryKey: ["lecturer", "practice-session", selectedId], queryFn: () => getPracticeSession(selectedId), enabled: Boolean(selectedId) });
  const practicePapers = useMemo(() => (papers.data ?? []).filter((paper) => paper.status === "Published" && paper.examSubject.purpose === "Practice"), [papers.data]);
  const visiblePapers = practicePapers.filter((paper) => subjectFilter === "all" || paper.examSubject.subjectId === subjectFilter);
  const refresh = async () => { await Promise.all([client.invalidateQueries({ queryKey: ["lecturer", "practice-sessions"] }), client.invalidateQueries({ queryKey: ["lecturer", "practice-session", selectedId] })]); };
  const create = useMutation({ mutationFn: () => createPracticeSession({ examPaperId: paperId, name: name.trim(), opensAt: new Date(opensAt).toISOString(), closesAt: new Date(closesAt).toISOString(), durationMinutes: Number(duration) }), onSuccess: async (session) => { setSelectedId(session.sessionId); setCreating(false); setStudentIds(""); setName(""); await refresh(); toast({ title: "Practice session created", description: "Add students, then schedule or open the session.", variant: "success" }); }, onError: (error) => toast({ title: "Session could not be created", description: describeError(error), variant: "error" }) });
  const roster = useMutation({ mutationFn: () => setPracticeStudents(selectedId, detail.data!.session.revision, [...new Set(studentIds.split(/[\s,;]+/).map((v) => v.trim()).filter(Boolean))]), onSuccess: async () => { await refresh(); toast({ title: "Student roster saved", variant: "success" }); }, onError: (error) => toast({ title: "Roster could not be saved", description: describeError(error), variant: "error" }) });
  const transition = useMutation({ mutationFn: (action: string) => transitionPracticeSession(selectedId, detail.data!.session.revision, action), onSuccess: async () => { await refresh(); toast({ title: "Session status updated", variant: "success" }); }, onError: (error) => toast({ title: "Status could not be updated", description: describeError(error), variant: "error" }) });
  const release = useMutation({ mutationFn: () => releasePracticeResults(selectedId, detail.data!.session.revision, showAnswers), onSuccess: async () => { await refresh(); toast({ title: "Practice results released", variant: "success" }); }, onError: (error) => toast({ title: "Results could not be released", description: describeError(error), variant: "error" }) });
  const exportResults = async () => { try { const result = await exportPracticeResults(selectedId); const url = URL.createObjectURL(result.blob); const link = document.createElement("a"); link.href = url; link.download = result.fileName ?? "practice-results.xlsx"; link.click(); URL.revokeObjectURL(url); } catch (error) { toast({ title: "Results could not be exported", description: describeError(error), variant: "error" }); } };
  const current = detail.data?.session;
  const filteredSessions = (sessions.data ?? []).filter((session) => (session.name ?? "Practice session").toLowerCase().includes(search.trim().toLowerCase()));
  const dateLabel = (value: string) => new Date(value).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
  const formError = opensAt && closesAt && new Date(closesAt) <= new Date(opensAt) ? "Closing time must be after opening time." : Number(duration) < 1 || Number(duration) > 1440 ? "Duration must be between 1 and 1,440 minutes." : null;
  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl font-extrabold tracking-tight text-primary">Practice sessions</h1>
      <div className="flex flex-wrap gap-2">
        <Button size="exam-compact" variant="outline" asChild><Link to="/lecturer/exam-papers/new/setup?purpose=practice&new=1">Create Practice paper</Link></Button>
        <Button size="exam-compact" aria-expanded={creating} aria-controls="practice-create-form" onClick={() => setCreating(!creating)}>{creating ? <X aria-hidden /> : <Plus aria-hidden />}{creating ? "Cancel" : "New session"}</Button>
      </div>
    </header>

    {creating ? <section id="practice-create-form" aria-labelledby="practice-create-title" className="rounded-xl border border-border bg-card p-5">
      <h2 id="practice-create-title" className="mb-4 text-lg font-bold">New session</h2>
      <form className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3" onSubmit={(event) => { event.preventDefault(); if (!formError && paperId) create.mutate(); }}>
        <div className="space-y-2"><Label htmlFor="practice-name">Session name</Label><Input size="exam" id="practice-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. CSD201 · Week 4" /></div>
        <div className="space-y-2"><Label htmlFor="practice-subject">Subject</Label><Select value={subjectFilter} disabled={subjectCatalog.isPending} onValueChange={(subjectId) => {
          setSubjectFilter(subjectId);
          if (subjectId !== "all" && practicePapers.find((paper) => paper.examPaperId === paperId)?.examSubject.subjectId !== subjectId) setPaperId("");
        }}><SelectTrigger id="practice-subject" size="exam" className="w-full min-w-0"><SelectValue placeholder="Select a subject" /></SelectTrigger><SelectContent><SelectItem value="all">All subjects</SelectItem>{(subjectCatalog.data?.items ?? []).map((subject) => <SelectItem key={subject.subjectId} value={subject.subjectId}>{subject.subjectCode}{subject.subjectNameEn ? ` · ${subject.subjectNameEn}` : ""}</SelectItem>)}</SelectContent></Select>{subjectCatalog.error ? <p role="alert" className="text-sm text-destructive">Subjects unavailable. Reload to try again.</p> : null}</div>
        <div className="space-y-2"><Label htmlFor="practice-paper">Published Practice paper</Label><ChoiceSelect id="practice-paper" label="Published Practice paper" size="exam" className="min-w-0" value={paperId} onChange={setPaperId} disabled={papers.isPending || Boolean(papers.error) || !visiblePapers.length} placeholder={papers.isPending ? "Loading papers…" : "Select a paper"} options={visiblePapers.map((paper) => ({ value: paper.examPaperId, label: paper.name ?? paper.paperCode ?? "Untitled paper" }))} />{papers.error ? <p role="alert" className="text-sm text-destructive">Papers unavailable. Reload to try again.</p> : papers.isSuccess && !practicePapers.length ? <p className="text-sm text-muted-foreground">Publish a Practice paper first.</p> : papers.isSuccess && !visiblePapers.length ? <p role="status" className="text-sm text-muted-foreground">No published Practice papers for this subject.</p> : null}</div>
        <div className="space-y-2"><Label htmlFor="practice-open">Opens</Label><Input size="exam" id="practice-open" type="datetime-local" required value={opensAt} onChange={(e) => setOpensAt(e.target.value)} /></div>
        <div className="space-y-2"><Label htmlFor="practice-close">Closes</Label><Input size="exam" id="practice-close" type="datetime-local" required value={closesAt} onChange={(e) => setClosesAt(e.target.value)} /></div>
        <div className="space-y-2"><Label htmlFor="practice-duration">Duration (minutes)</Label><Input size="exam" id="practice-duration" type="number" required min={1} max={1440} value={duration} onChange={(e) => setDuration(e.target.value)} /></div>
        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4 md:col-span-2 xl:col-span-3">
          {formError ? <p role="alert" className="mr-auto text-sm text-destructive">{formError}</p> : null}
          <Button size="exam-compact" type="submit" disabled={!paperId || !name.trim() || !opensAt || !closesAt || Boolean(formError) || create.isPending}>{create.isPending ? <LoaderCircle className="animate-spin" aria-hidden /> : <Plus aria-hidden />}Create practice session</Button>
        </div>
      </form>
    </section> : null}

    <div className="grid items-start gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <section aria-labelledby="practice-list-title" className="min-w-0 overflow-hidden rounded-xl border border-border bg-card">
        <header className="flex items-center justify-between gap-2 px-4 pt-4"><h2 id="practice-list-title" className="font-bold">Sessions</h2><span className="text-sm tabular-nums text-muted-foreground">{sessions.data?.length ?? 0}</span></header>
        <div className="m-3"><label htmlFor="practice-session-search" className="grid gap-2 text-sm font-semibold">Search sessions<Input id="practice-session-search" size="exam" aria-label="Search sessions" placeholder="Search sessions" value={search} onChange={(event) => setSearch(event.target.value)} /></label></div>
        <div className="max-h-[32rem] overflow-y-auto p-2 pt-0">
          {sessions.isPending ? <p role="status" className="p-4 text-sm text-muted-foreground">Loading sessions…</p> : sessions.error ? <div role="alert" className="p-3 text-sm"><p className="text-destructive">Sessions could not be loaded.</p><Button size="exam-compact" variant="outline" className="mt-3" onClick={() => void sessions.refetch()}>Try again</Button></div> : filteredSessions.length ? <ul className="space-y-1">{filteredSessions.map((session) => <li key={session.sessionId}>
            <button type="button" aria-pressed={selectedId === session.sessionId} onClick={() => { setSelectedId(session.sessionId); setStudentIds(""); setGradingAttempt(null); }} className={cn("w-full rounded-lg border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring", selectedId === session.sessionId ? "border-primary bg-accent" : "border-transparent hover:bg-muted/50")}>
              <span className="flex items-start justify-between gap-2"><strong className="min-w-0 break-words text-sm">{session.name ?? "Practice session"}</strong><SessionStatus status={session.status} /></span>
              <span className="mt-2 block text-xs text-muted-foreground">{dateLabel(session.opensAt)}</span>
              <span className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground"><span>{session.registered} students · {session.durationMinutes} min</span><ChevronRight aria-hidden className="size-4" /></span>
            </button>
          </li>)}</ul> : <p className="px-3 py-6 text-center text-sm text-muted-foreground">{search ? "No matching sessions." : "No sessions yet."}</p>}
        </div>
      </section>

      {!selectedId ? <section className="flex min-h-72 flex-col items-center justify-center rounded-xl border border-dashed border-border px-6 py-12 text-center"><CalendarClock className="size-8 text-muted-foreground" aria-hidden /><h2 className="mt-4 text-lg font-bold">Select a session</h2><p className="mt-1 text-sm text-muted-foreground">Or create one to get started.</p></section> : detail.isPending ? <p role="status" className="p-6 text-sm text-muted-foreground">Loading session…</p> : detail.error || !current ? <div role="alert" className="rounded-xl border border-border p-5"><p className="text-sm text-destructive">Session could not be loaded.</p><Button size="exam-compact" variant="outline" className="mt-3" onClick={() => void detail.refetch()}>Try again</Button></div> : <section aria-label="Session details" className="min-w-0 overflow-hidden rounded-xl border border-border bg-card">
        <header className="space-y-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h2 className="break-words text-xl font-bold">{current.name ?? "Practice session"}</h2><p className="mt-1 text-sm text-muted-foreground">{current.durationMinutes} min · {current.registered} students</p></div><SessionStatus status={current.status} /></div>
          <div className="flex flex-wrap items-center justify-between gap-3"><p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground"><CalendarClock aria-hidden className="size-4" /><time dateTime={current.opensAt}>{dateLabel(current.opensAt)}</time><span>–</span><time dateTime={current.closesAt}>{dateLabel(current.closesAt)}</time></p><div className="flex flex-wrap gap-2">
            {current.status === "Draft" ? <Button size="exam-compact" variant="outline" disabled={transition.isPending} onClick={() => transition.mutate("schedule")}>Schedule</Button> : null}
            {["Draft", "Scheduled"].includes(current.status ?? "") ? <Button size="exam-compact" disabled={transition.isPending} onClick={() => transition.mutate("open")}><Play aria-hidden />Open now</Button> : null}
            {current.status === "Open" ? <Button size="exam-compact" variant="destructive" disabled={transition.isPending} onClick={() => transition.mutate("close")}>Close session</Button> : null}
          </div></div>
        </header>

        {["Draft", "Scheduled", "Open"].includes(current.status ?? "") ? <details key={selectedId} className="border-t border-border px-5">
          <summary className="flex min-h-12 cursor-pointer items-center gap-2 py-3 text-sm font-bold focus-visible:outline-2 focus-visible:outline-ring"><Users className="size-4 text-primary" aria-hidden />Manage students<ChevronRight aria-hidden className="ml-auto size-4 in-open:rotate-90" /></summary>
          <div className="space-y-3 pb-5"><Label htmlFor="practice-students">Student profile IDs</Label><Textarea id="practice-students" value={studentIds} onChange={(e) => setStudentIds(e.target.value)} placeholder="Paste student profile IDs, separated by commas or new lines" className="min-h-24" /><div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-muted-foreground">Saving replaces the student list.</p><Button size="exam-compact" variant="outline" disabled={!studentIds.trim() || roster.isPending} onClick={() => roster.mutate()}>{roster.isPending ? "Saving…" : "Save roster"}</Button></div></div>
        </details> : null}

        <div className="border-t border-border">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"><h3 className="font-bold">Results <span className="ml-1 text-sm font-normal tabular-nums text-muted-foreground">{detail.data.students.length}</span></h3><Button size="exam-compact" variant="outline" disabled={!detail.data.students.length} onClick={() => void exportResults()}><Download aria-hidden />Export</Button></div>
          <div className="overflow-x-auto"><table aria-label="Practice results" className="w-full text-left text-sm"><thead className="border-y border-border bg-muted/40 text-xs"><tr><th scope="col" className="px-5 py-3 font-bold">Student</th><th scope="col" className="px-3 py-3 font-bold">Participation</th><th scope="col" className="px-3 py-3 font-bold">Grading</th><th scope="col" className="px-3 py-3 text-right font-bold">Score</th><th scope="col" className="px-5 py-3 text-right font-bold">Action</th></tr></thead><tbody className="divide-y divide-border">{detail.data.students.map((row) => <tr key={row.studentId}><td className="px-5 py-3"><strong className="block">{row.studentName ?? "Student"}</strong><span className="text-xs text-muted-foreground">{row.studentCode ?? row.studentId}</span></td><td className="px-3 py-3">{row.participation ?? "Registered"}</td><td className="px-3 py-3">{row.gradingStatus ?? "Not started"}</td><td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums">{row.totalScore == null ? "—" : `${row.totalScore} / ${row.maxScore}`}</td><td className="px-5 py-3 text-right">{row.attemptId && row.submittedAt ? <Button size="exam-compact" variant="outline" onClick={() => setGradingAttempt({ attemptId: row.attemptId!, studentName: row.studentName ?? row.studentCode ?? "Student" })}>Grade answers</Button> : <span className="text-muted-foreground">—</span>}</td></tr>)}{!detail.data.students.length ? <tr><td colSpan={5} className="px-5 py-10 text-center text-muted-foreground">No students yet.</td></tr> : null}</tbody></table></div>
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-4"><div className="flex min-h-11 items-center gap-2"><Checkbox id="show-practice-answers" checked={showAnswers} disabled={Boolean(current.releasedAt)} onCheckedChange={(v) => setShowAnswers(v === true)} /><Label htmlFor="show-practice-answers" className="cursor-pointer">Show correct answers</Label></div><Button size="exam-compact" disabled={Boolean(current.releasedAt) || !["Closed", "Completed"].includes(current.status ?? "") || release.isPending} onClick={() => release.mutate()}>{current.releasedAt ? "Results released" : release.isPending ? "Releasing…" : "Release results"}</Button></footer>
        </div>
      </section>}
    </div>
    <PracticeGradingDialog sessionId={selectedId} attemptId={gradingAttempt?.attemptId ?? null} studentName={gradingAttempt?.studentName ?? "Student"} onClose={() => setGradingAttempt(null)} />
  </div>;
}

function SessionStatus({ status }: { status?: string | null }) {
  return <span className={cn("inline-flex shrink-0 items-center rounded-md border px-2 py-1 text-xs font-semibold", status === "Open" ? "border-success-border bg-success text-success-foreground" : status === "Scheduled" ? "border-primary/30 bg-primary/10 text-primary" : status === "Draft" ? "border-warning-foreground/20 bg-warning text-warning-foreground" : "bg-muted/50 text-muted-foreground")}>{status ?? "Draft"}</span>;
}
