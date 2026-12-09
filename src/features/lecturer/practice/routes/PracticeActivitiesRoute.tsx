import { useMemo, useState, type FormEvent } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { ChevronLeft, ChevronRight, LoaderCircle, Plus, Repeat, X, Settings2, NotebookPen, ClipboardList } from "lucide-react";
import { describeError } from "@/app/providers";
import { getSubjects } from "@/api/catalog";
import { fetchAllPages } from "@/api/pagination";
import { useAuthStore } from "@/features/auth/store/authStore";
import { getExamPaperBank } from "@/api/exams";
import {
  createLecturerPracticeActivity,
  getLecturerPracticeActivity,
  listLecturerPracticeActivities,
  listLecturerPracticeActivityAttempts,
  setLecturerPracticeActivityPublished,
  updateLecturerPracticeActivity,
  type LecturerPracticeActivity,
  type PracticeAccessScope,
  type PracticeActivityInput,
} from "@/api/lecturerPracticeActivities";
import { ChoiceSelect, RequiredMark } from "@/components/workbench/Fields";
import { useDebouncedSearch } from "@/lib/useDebouncedSearch";
import { cn } from "@/shared/ui/cn";
import { Button } from "@/shared/ui/primitives/button";
import { Checkbox } from "@/shared/ui/primitives/checkbox";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/primitives/select";
import { toast } from "@/shared/ui/primitives/toast";
import { PracticeGradingDialog } from "@/features/lecturer/practice/components/PracticeGradingDialog";

const PAGE_SIZE = 10;
const LIST_KEY = ["lecturer", "practice-activities"] as const;
const activityKey = (id: string) => ["lecturer", "practice-activity", id] as const;

interface Draft {
  name: string;
  duration: string;
  showAnswers: boolean;
  accessScope: PracticeAccessScope;
}

const EMPTY_DRAFT: Draft = { name: "", duration: "", showAnswers: true, accessScope: "Curriculum" };

const draftOf = (activity: LecturerPracticeActivity): Draft => ({
  name: activity.name ?? "",
  duration: activity.durationMinutes == null ? "" : String(activity.durationMinutes),
  showAnswers: activity.showAnswers,
  accessScope: activity.accessScope === "University" ? "University" : "Curriculum",
});

/** The first thing wrong with a draft, or null. The server applies the same limits. */
function draftError(draft: Draft): string | null {
  if (!draft.name.trim()) return "Enter a name.";
  if (draft.name.trim().length > 250) return "The name must be 250 characters or fewer.";
  if (draft.duration.trim()) {
    const minutes = Number(draft.duration);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) return "The time limit must be a whole number from 1 to 1,440 minutes.";
  }
  return null;
}

const inputOf = (draft: Draft): PracticeActivityInput => ({
  name: draft.name.trim(),
  durationMinutes: draft.duration.trim() ? Number(draft.duration) : null,
  showAnswers: draft.showAnswers,
  accessScope: draft.accessScope,
});

const durationLabel = (minutes: number | null | undefined) => (minutes == null ? "No time limit" : `${minutes} min`);
const dateLabel = (value: string) => new Date(value).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });

export function PracticeActivitiesRoute() {
  const client = useQueryClient();
  const [selectedId, setSelectedId] = useState("");
  const [creating, setCreating] = useState(false);
  const [page, setPage] = useState(1);
  const { query, setQuery, search } = useDebouncedSearch(() => setPage(1));
  const activities = useQuery({
    queryKey: [...LIST_KEY, { page, search }],
    queryFn: () => listLecturerPracticeActivities({ page, pageSize: PAGE_SIZE, search }),
    placeholderData: keepPreviousData,
  });
  const pageCount = Math.max(1, Math.ceil((activities.data?.totalCount ?? 0) / PAGE_SIZE));

  /** Puts the server's latest copy in the cache and refreshes the list around it. */
  const accept = async (activity: LecturerPracticeActivity) => {
    client.setQueryData(activityKey(activity.activityId), activity);
    await client.invalidateQueries({ queryKey: LIST_KEY });
  };

  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight text-primary">Practice</h1>
        <p className="mt-1 text-sm text-muted-foreground">Publish activities and review student attempts.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="exam" variant="outline" asChild><Link to="/lecturer/exam-papers/new/setup?purpose=practice&new=1">Create Practice paper</Link></Button>
        <Button size="exam" aria-expanded={creating} aria-controls="activity-create-form" onClick={() => setCreating(!creating)}>{creating ? <X aria-hidden /> : <Plus aria-hidden />}{creating ? "Cancel" : "New activity"}</Button>
      </div>
    </header>


    <div className="grid items-start gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <section aria-labelledby="activity-list-title" className="min-w-0 overflow-hidden rounded-xl border border-border bg-card">
        <header className="flex items-center justify-between gap-2 px-4 pt-4"><h2 id="activity-list-title" className="font-bold">Activities</h2><span className="text-sm tabular-nums text-muted-foreground">{activities.data?.totalCount ?? 0}</span></header>
        <div className="m-3"><Label htmlFor="activity-search" className="sr-only">Search activities</Label><Input size="exam" id="activity-search" type="search" placeholder="Search activities" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
        <div className="p-2 pt-0">
          {activities.isPending ? <p role="status" className="p-4 text-sm text-muted-foreground">Loading activities…</p> : activities.error ? <div role="alert" className="p-3 text-sm"><p className="text-destructive">Activities could not be loaded. {describeError(activities.error)}</p><Button size="exam" variant="outline" className="mt-3" onClick={() => void activities.refetch()}>Try again</Button></div> : activities.data.items.length ? <ul className="space-y-1">{activities.data.items.map((activity) => <li key={activity.activityId}>
            <button type="button" aria-pressed={selectedId === activity.activityId} onClick={() => setSelectedId(activity.activityId)} className={cn("min-h-11 w-full rounded-lg border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring", selectedId === activity.activityId ? "border-primary bg-accent" : "border-transparent hover:bg-muted/50")}>
              <span className="flex items-start justify-between gap-2"><strong className="min-w-0 break-words text-sm">{activity.name ?? "Practice activity"}</strong><ActivityStatus status={activity.status} /></span>
              <span className="mt-2 flex items-center justify-between gap-2 text-xs text-muted-foreground"><span>{activity.subjectCode ?? "No subject"} · {activity.questionCount} questions · {durationLabel(activity.durationMinutes)}</span><ChevronRight aria-hidden className="size-4" /></span>
            </button>
          </li>)}</ul> : <p className="px-3 py-6 text-center text-sm text-muted-foreground">{search ? "No matching activities." : "No activities yet."}</p>}
        </div>
        {pageCount > 1 ? <nav aria-label="Activity pages" className="flex items-center justify-between gap-2 border-t border-border p-3">
          <Button size="exam" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span aria-live="polite" className="text-sm tabular-nums text-muted-foreground">Page {page} of {pageCount}</span>
          <Button size="exam" variant="outline" disabled={page >= pageCount} onClick={() => setPage(page + 1)}>Next</Button>
        </nav> : null}
      </section>

      {creating ? <CreateActivity onCreated={async activity => { setCreating(false); setSelectedId(activity.activityId); await accept(activity); }} /> : selectedId ? <ActivityDetail key={selectedId} activityId={selectedId} onChanged={accept} /> : <section className="flex min-h-52 flex-col items-center justify-center rounded-xl border border-dashed border-border px-6 py-8 text-center"><Repeat className="size-8 text-muted-foreground" aria-hidden /><h2 className="mt-4 text-lg font-bold">Select an activity</h2><p className="mt-1 text-sm text-muted-foreground">Or create one to get started.</p></section>}
    </div>
  </div>;
}

/** The fields create and edit share. `settingsLocked` leaves only the name editable. */
function ActivityFields({ idPrefix, draft, onChange, disabled = false, settingsLocked = false }: { idPrefix: string; draft: Draft; onChange: (draft: Draft) => void; disabled?: boolean; settingsLocked?: boolean }) {
  const locked = disabled || settingsLocked;
  return <>
    <div className="space-y-2 md:col-span-6"><Label htmlFor={`${idPrefix}-name`}>Activity name<RequiredMark /></Label><Input size="exam" id={`${idPrefix}-name`} required maxLength={250} disabled={disabled} value={draft.name} onChange={(event) => onChange({ ...draft, name: event.target.value })} /></div>
    <div className="space-y-2 md:col-span-2"><Label htmlFor={`${idPrefix}-duration`}>Time limit</Label><Input aria-label="Time limit (minutes)" size="exam" id={`${idPrefix}-duration`} type="number" inputMode="numeric" min={1} max={1440} step={1} disabled={locked} placeholder="No limit" title="Leave empty for no time limit" value={draft.duration} onChange={(event) => onChange({ ...draft, duration: event.target.value })} /></div>
    <div className="space-y-2 md:col-span-4"><Label htmlFor={`${idPrefix}-access`}>Who can practise</Label><Select value={draft.accessScope} disabled={locked} onValueChange={(value) => onChange({ ...draft, accessScope: value as PracticeAccessScope })}><SelectTrigger id={`${idPrefix}-access`} size="exam" className="w-full min-w-0"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Curriculum">Curriculum students</SelectItem><SelectItem value="University">All university students</SelectItem></SelectContent></Select></div>
    <div className="flex min-h-11 items-center gap-2 md:col-span-8"><Checkbox id={`${idPrefix}-answers`} checked={draft.showAnswers} disabled={locked} onCheckedChange={(value) => onChange({ ...draft, showAnswers: value === true })} /><Label htmlFor={`${idPrefix}-answers`} className="cursor-pointer">Show answers after submission</Label></div>
  </>;
}

function CreateActivity({ onCreated }: { onCreated: (activity: LecturerPracticeActivity) => Promise<void> }) {
  const [paperId, setPaperId] = useState("");
  const [subjectId, setSubjectId] = useState("all");
  const owner = useAuthStore(state => state.user?.id);
  const subjects = useQuery({ queryKey: ["catalog", "subjects", "schedule-filter"], queryFn: () => fetchAllPages((PageNumber, PageSize) => getSubjects({ PageNumber, PageSize })) });
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const papers = useQuery({ queryKey: ["exam-paper-bank", "practice-sessions"], queryFn: getExamPaperBank });
  const practicePapers = useMemo(() => (papers.data ?? []).filter((paper) => paper.status === "Published" && paper.examSubject.purpose === "Practice" && paper.examSubject.status !== "Archived" && !paper.examSubject.cameraRequired && !paper.examSubject.requiresSealing && (!owner || paper.examSubject.createdBy === owner)), [papers.data, owner]);
  const visiblePapers = practicePapers.filter(paper => subjectId === "all" || paper.examSubject.subjectId === subjectId);
  const create = useMutation({
    mutationFn: () => createLecturerPracticeActivity({ examPaperId: paperId, ...inputOf(draft) }),
    onSuccess: async (activity) => { await onCreated(activity); toast({ title: "Practice activity created", description: "It is a draft. Publish it when students should see it.", variant: "success" }); },
    onError: (error) => toast({ title: "Activity could not be created", description: describeError(error), variant: "error" }),
  });
  const [submitted, setSubmitted] = useState(false);
  const error = !paperId ? "Select a published Practice paper." : draftError(draft);
  const submit = (event: FormEvent) => { event.preventDefault(); setSubmitted(true); if (!error && !create.isPending) create.mutate(); };

  return <section id="activity-create-form" aria-labelledby="activity-create-title" className="rounded-xl border border-border bg-card p-4">
    <h2 id="activity-create-title" className="mb-4 flex items-center gap-2 font-semibold text-primary"><NotebookPen className="size-4" aria-hidden />New activity</h2>
    <form noValidate className="grid items-start gap-4 md:grid-cols-12" onSubmit={submit}>
      <div className="space-y-2 md:col-span-4"><Label htmlFor="activity-new-subject">Subject<RequiredMark /></Label><ChoiceSelect aria-required id="activity-new-subject" label="Subject" size="exam" value={subjectId} disabled={subjects.isPending} onChange={(value) => { setSubjectId(value); setPaperId(""); }} options={[{ value: "all", label: "All subjects" }, ...(subjects.data?.items ?? []).map(subject => ({ value: subject.subjectId, label: subject.subjectCode }))]} />{subjects.error ? <p role="alert" className="text-sm text-destructive">Subjects unavailable. <Button type="button" variant="ghost" size="exam-compact" onClick={() => void subjects.refetch()}>Retry subjects</Button></p> : null}</div>
      <div className="space-y-2 md:col-span-8"><Label htmlFor="activity-new-paper">Published Practice paper<RequiredMark /></Label><ChoiceSelect aria-required id="activity-new-paper" label="Published Practice paper" size="exam" className="min-w-0" value={paperId} onChange={(value) => { setPaperId(value); if (!draft.name.trim()) { const paper = practicePapers.find((item) => item.examPaperId === value); setDraft({ ...draft, name: paper?.name ?? "" }); } }} disabled={papers.isPending || Boolean(papers.error) || !visiblePapers.length} placeholder={papers.isPending ? "Loading papers…" : "Select a paper"} options={visiblePapers.map((paper) => ({ value: paper.examPaperId, label: paper.name ?? paper.paperCode ?? "Untitled paper" }))} />{papers.error ? <p role="alert" className="text-sm text-destructive">Papers unavailable. Reload to try again.</p> : papers.isSuccess && !practicePapers.length ? <p className="text-sm text-muted-foreground">Publish a Practice paper first.</p> : papers.isSuccess && !visiblePapers.length ? <p className="text-sm text-muted-foreground">No published Practice papers for this subject.</p> : null}</div>
      <ActivityFields idPrefix="activity-new" draft={draft} onChange={setDraft} />
      <div className="flex flex-wrap items-center justify-end gap-3 md:col-span-4">
        {submitted && error ? <p role="alert" className="mr-auto text-sm text-destructive">{error}</p> : null}
        <Button size="exam" type="submit" disabled={create.isPending}>{create.isPending ? <LoaderCircle className="animate-spin" aria-hidden /> : <Plus aria-hidden />}Create activity</Button>
      </div>
    </form>
  </section>;
}

function ActivityDetail({ activityId, onChanged }: { activityId: string; onChanged: (activity: LecturerPracticeActivity) => Promise<void> }) {
  const client = useQueryClient();
  const detail = useQuery({ queryKey: activityKey(activityId), queryFn: () => getLecturerPracticeActivity(activityId) });
  const [attemptPage, setAttemptPage] = useState(1);
  const attempts = useQuery({ queryKey: [...activityKey(activityId), "attempts", attemptPage], queryFn: () => listLecturerPracticeActivityAttempts(activityId, attemptPage, 20) });
  const activity = detail.data;
  const [grading, setGrading] = useState<{ attemptId: string; studentName: string } | null>(null);
  /** A refused write is usually a stale revision: fetch the current copy so the next try can succeed. */
  const refused = (title: string) => (error: unknown) => { toast({ title, description: describeError(error), variant: "error" }); void client.invalidateQueries({ queryKey: activityKey(activityId) }); };
  const publish = useMutation({
    mutationFn: (published: boolean) => setLecturerPracticeActivityPublished(activityId, activity!.revision, published),
    onSuccess: async (next, published) => { await onChanged(next); toast({ title: published ? "Activity published" : "Activity unpublished", description: published ? "Students can start practising now." : "Students can no longer start new attempts.", variant: "success" }); },
    onError: refused("Status could not be changed"),
  });

  if (detail.isPending) return <p role="status" className="p-6 text-sm text-muted-foreground">Loading activity…</p>;
  if (detail.error || !activity) return <div role="alert" className="rounded-xl border border-border p-5"><p className="text-sm text-destructive">Activity could not be loaded. {detail.error ? describeError(detail.error) : null}</p><Button size="exam" variant="outline" className="mt-3" onClick={() => void detail.refetch()}>Try again</Button></div>;

  const published = activity.status === "Published";
  const attemptCount = attempts.data?.totalCount ?? 0;
  return <section aria-label="Activity details" className="min-w-0 overflow-hidden rounded-xl border border-border bg-card">
    <header className="flex flex-wrap items-start justify-between gap-3 p-4">
      <div className="min-w-0"><h2 className="break-words text-lg font-semibold">{activity.name ?? "Practice activity"}</h2><p className="mt-1 text-sm text-muted-foreground">{activity.subjectCode ?? "No subject"} · {activity.questionCount} questions · {activity.maxScore} marks · {durationLabel(activity.durationMinutes)}</p></div>
      <div className="flex flex-wrap items-center gap-3"><ActivityStatus status={activity.status} />
        {published
          ? <Button size="exam" variant="outline" disabled={publish.isPending} onClick={() => publish.mutate(false)}>{publish.isPending ? "Unpublishing…" : "Unpublish"}</Button>
          : <Button size="exam" disabled={publish.isPending} onClick={() => publish.mutate(true)}>{publish.isPending ? "Publishing…" : "Publish"}</Button>}
      </div>
    </header>

    <details key={`${activity.activityId}:${published}`} open={!published} className="border-t border-border">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-4 py-3 text-sm font-semibold text-primary"><Settings2 className="size-4" aria-hidden />Activity settings<span className="ml-auto text-xs font-normal text-muted-foreground">{published ? "Read-only while published" : "Name, time limit and access"}</span></summary>
      <EditActivity key={activity.revision} unavailable={!attempts.isSuccess || publish.isPending} activity={activity} published={published} hasAttempts={attemptCount > 0} onSaved={onChanged} onRefused={refused("Changes could not be saved")} />
    </details>

    <div className="border-t border-border">
      <h3 className="flex items-center gap-2 px-4 py-3 text-sm font-semibold text-primary"><ClipboardList className="size-4" aria-hidden />Attempts <span className="ml-1 text-sm font-normal tabular-nums text-muted-foreground">{attemptCount}</span></h3>
      {attempts.isPending ? <p role="status" className="px-5 pb-5 text-sm text-muted-foreground">Loading attempts…</p> : attempts.error ? <div role="alert" className="px-5 pb-5 text-sm"><p className="text-destructive">Attempts could not be loaded. {describeError(attempts.error)}</p><Button size="exam" variant="outline" className="mt-3" onClick={() => void attempts.refetch()}>Try again</Button></div> : <div className="overflow-x-auto"><table aria-label="Practice attempts" className="w-full text-left text-sm"><thead className="border-y border-border bg-muted/40 text-xs"><tr><th scope="col" className="px-5 py-3 font-bold">Student</th><th scope="col" className="px-3 py-3 font-bold">Attempt</th><th scope="col" className="px-3 py-3 font-bold">Status</th><th scope="col" className="px-3 py-3 font-bold">Submitted</th><th scope="col" className="px-3 py-3 text-right font-bold">Score</th><th scope="col" className="px-5 py-3 text-right font-bold">Action</th></tr></thead><tbody className="divide-y divide-border">
        {attempts.data.items.map((attempt) => <tr key={attempt.attemptId}><td className="px-5 py-3"><strong className="block">{attempt.result.studentName ?? "Student"}</strong><span className="text-xs text-muted-foreground">{attempt.result.studentCode ?? attempt.result.studentId}</span></td><td className="px-3 py-3 tabular-nums">#{attempt.attemptNumber}</td><td className="px-3 py-3">{attempt.status ?? "—"}{attempt.status === "Submitted" && attempt.result.gradingStatus && attempt.result.gradingStatus !== "Complete" ? " · awaiting grading" : ""}</td><td className="whitespace-nowrap px-3 py-3">{attempt.submittedAt ? <time dateTime={attempt.submittedAt}>{dateLabel(attempt.submittedAt)}</time> : "—"}</td><td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums">{attempt.result.totalScore == null ? "—" : `${attempt.result.totalScore} / ${attempt.result.maxScore}`}</td><td className="px-5 py-3 text-right">{attempt.submittedAt ? <Button size="exam" variant="outline" aria-label={`${attempt.result.gradingStatus === "Complete" ? "View answers" : "Grade answers"}: ${attempt.result.studentName ?? attempt.result.studentCode ?? "Student"}, attempt ${attempt.attemptNumber}`} onClick={() => setGrading({ attemptId: attempt.attemptId, studentName: attempt.result.studentName ?? attempt.result.studentCode ?? "Student" })}>{attempt.result.gradingStatus === "Complete" ? "View answers" : "Grade answers"}</Button> : <span className="text-muted-foreground">—</span>}</td></tr>)}
        {!attempts.data.items.length ? <tr><td colSpan={6} className="px-5 py-6 text-center text-muted-foreground">No attempts yet.</td></tr> : null}
      </tbody></table><nav aria-label="Attempt history pagination" className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-5 py-3 text-xs text-muted-foreground"><span>{attemptCount} attempts | Page {attemptPage} / {Math.max(1, Math.ceil(attemptCount / 20))}</span><div className="flex gap-1"><Button type="button" size="icon-exam" variant="outline" aria-label="Previous attempts page" disabled={attempts.isFetching || attemptPage <= 1} onClick={() => setAttemptPage(page => page - 1)}><ChevronLeft aria-hidden /></Button><Button type="button" size="icon-exam" variant="outline" aria-label="Next attempts page" disabled={attempts.isFetching || attemptPage >= Math.ceil(attemptCount / 20)} onClick={() => setAttemptPage(page => page + 1)}><ChevronRight aria-hidden /></Button></div></nav></div>}
    </div>
    <PracticeGradingDialog attemptId={grading?.attemptId ?? null} studentName={grading?.studentName ?? "Student"} onClose={() => setGrading(null)} onGraded={() => void client.invalidateQueries({ queryKey: [...activityKey(activityId), "attempts"] })} />
  </section>;
}

function EditActivity({ activity, published, hasAttempts, unavailable, onSaved, onRefused }: { unavailable: boolean; activity: LecturerPracticeActivity; published: boolean; hasAttempts: boolean; onSaved: (activity: LecturerPracticeActivity) => Promise<void>; onRefused: (error: unknown) => void }) {
  const [draft, setDraft] = useState(() => draftOf(activity));
  const [submitted, setSubmitted] = useState(false);
  const save = useMutation({
    mutationFn: () => updateLecturerPracticeActivity(activity.activityId, activity.revision, inputOf(draft)),
    onSuccess: async (next) => { await onSaved(next); toast({ title: "Changes saved", variant: "success" }); },
    onError: onRefused,
  });
  const error = draftError(draft);
  const changed = JSON.stringify(inputOf(draft)) !== JSON.stringify(inputOf(draftOf(activity)));
  const idPrefix = `activity-${activity.activityId}`;
  const note = published ? "Unpublish this activity to edit it." : hasAttempts ? "Students have attempted this activity, so only its name can change." : null;

  return <form noValidate aria-label="Activity settings" className="grid items-start gap-4 border-t border-border p-4 md:grid-cols-12" onSubmit={(event) => { event.preventDefault(); setSubmitted(true); if (!error && !published && !unavailable && !save.isPending) save.mutate(); }}>
    {note ? <p id={`${idPrefix}-note`} className="rounded-lg bg-muted/40 px-3 py-2 text-xs md:col-span-12">{note}</p> : null}
    <ActivityFields idPrefix={idPrefix} draft={draft} onChange={setDraft} disabled={published || unavailable || save.isPending} settingsLocked={hasAttempts} />
    <div className="flex flex-wrap items-center justify-end gap-3 md:col-span-4">
      {submitted && error ? <p role="alert" className="mr-auto text-sm text-destructive">{error}</p> : null}
      <Button size="exam" type="submit" variant="outline" disabled={published || unavailable || !changed || save.isPending}>{save.isPending ? "Saving…" : "Save changes"}</Button>
    </div>
  </form>;
}

/** The word carries the state; the colour only repeats it. */
function ActivityStatus({ status }: { status?: string | null }) {
  return <span className={cn("inline-flex shrink-0 items-center rounded-md border px-2 py-1 text-xs font-semibold", status === "Published" ? "border-success-border bg-success text-success-foreground" : status === "Unpublished" ? "bg-muted/50 text-muted-foreground" : "border-warning-foreground/20 bg-warning text-warning-foreground")}>{status ?? "Draft"}</span>;
}
