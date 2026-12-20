import { ApiFailure } from "@/api/client";
import { ExportExcelButton } from "@/components/workbench/ExportExcelButton";
import { useDebouncedSearch } from "@/lib/useDebouncedSearch";
import { subjectSnapshot, paperSnapshot } from "@/features/examiner/workflow/draftConcurrency";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Search, SlidersHorizontal, CircleDot, FilePlus2, LayoutGrid, List, Pencil, Trash2 } from "lucide-react";
import { Badge } from "@/shared/ui/primitives/badge";
import { Button } from "@/shared/ui/primitives/button";
import { Input } from "@/shared/ui/primitives/input";
import { getSubjects, getSemesters } from "@/api/catalog";
import { fetchAllPages } from "@/api/pagination";
import { getExamTypes } from "@/api/exams";
import { ChoiceField } from "@/features/lecturer/questions/components/QuestionFields";
import { SubjectSearchSelect } from "@/features/examiner/components/SubjectSearchSelect";
import { usePersistedFlag } from "@/lib/usePersistedFlag";
import { buildExamTypeOptions } from "@/lib/examTypeLabel";
import { foldText } from "@/lib/foldText";
import { commonScore } from "@/features/examiner/workflow/examPlan";
import { usePreparationPaths } from "@/features/examiner/workflow/preparationPaths";
import { emptyExamPreparation, useExamPreparationDraft } from "@/features/examiner/workflow/examPreparation";
import { archiveExamPaper, createExamPaperVersion, deleteExamPaper, getExamPaperBank, getMySealedPapers, getSealedExamPapers, publishExamPaper } from "@/api/exams";
import { PaperUsagePanel } from "@/features/examiner/components/PaperUsagePanel";
import { paperPackageState } from "@/features/examiner/workflow/paperPackageState";
import { useExpiredSession } from "@/features/auth/hooks/useExpiredSession";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { toast } from "@/shared/ui/primitives/toast";
import { cn } from "@/lib/utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/features/shared/AcademicDialog";

function ApiState({
  pending,
  error,
  empty,
  onRetry,
}: {
  pending: boolean;
  error: unknown;
  empty?: boolean;
  onRetry: () => void;
}) {
  if (pending)
    return (
      <p role="status" className="p-4 text-sm">
        Loading data…
      </p>
    );
  if (error) {
    return (
      <div
        role="alert"
        className="m-4 rounded-xl border border-destructive bg-destructive/10 p-4 text-destructive"
      >
        <p className="font-bold">We couldn’t load the exam papers.</p>
        <p className="mt-1 text-sm">Check your connection and try again.</p>
        <Button className="mt-3" variant="outline" onClick={onRetry}>
          Retry
        </Button>
      </div>
    );
  }
  if (empty)
    return (
      <p role="status" className="p-4 text-sm text-muted-foreground">
        No matching data is available.
      </p>
    );
  return null;
}

function PageHeading({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-col gap-4 border-b border-border pb-5 md:flex-row md:items-end md:justify-between">
      <div>
        {eyebrow ? <span className="sr-only">{eyebrow}</span> : null}
        <h1 className="text-2xl font-extrabold tracking-tight text-primary sm:text-3xl">
          {title}
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          {description}
        </p>
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </header>
  );
}

const metricToneClasses: Record<string, string> = {
  green: "bg-success text-success-foreground",
  orange: "bg-primary text-primary-foreground",
  red: "bg-destructive/15 text-destructive",
  blue: "bg-secondary text-secondary-foreground",
};

function Metric({
  label,
  value,
  detail,
  tone = "blue",
  icon: Icon = CircleDot,
}: {
  label: string;
  value: string;
  detail: string;
  tone?: "blue" | "green" | "orange" | "red";
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="rounded-xl bg-muted/40 p-5">
      <div className="flex items-start justify-between">
        <p className="examiner-kicker">{label}</p>
        <span
          className={cn(
            "rounded-lg p-2",
            metricToneClasses[tone] ?? "bg-secondary text-secondary-foreground",
          )}
        >
          <Icon className="size-5" />
        </span>
      </div>
      <p className="mt-3 text-3xl font-extrabold tabular-nums">{value}</p>
      <p className="mt-2 text-xs font-semibold text-muted-foreground">
        {detail}
      </p>
    </div>
  );
}

const statusToneClasses: Record<string, { badge: string; dot: string }> = {
  success: {
    badge: "border-success-foreground/30 bg-success text-success-foreground",
    dot: "bg-success-foreground",
  },
  warning: {
    badge: "border-warning-foreground/30 bg-warning text-warning-foreground",
    dot: "bg-warning-foreground",
  },
  danger: {
    badge: "border-destructive/30 bg-destructive/15 text-destructive",
    dot: "bg-destructive",
  },
  info: {
    badge: "border-secondary-foreground/30 bg-secondary text-secondary-foreground",
    dot: "bg-secondary-foreground",
  },
};

function Status({
  children,
  tone = "info",
}: {
  children: React.ReactNode;
  tone?: "success" | "warning" | "danger" | "info";
}) {
  const config = statusToneClasses[tone] ?? statusToneClasses.info;
  return (
    <span
      className={cn(
        "inline-flex min-h-7 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-xs font-extrabold",
        config.badge,
      )}
    >
      <span className={cn("size-1.5 rounded-full", config.dot)} />
      {children}
    </span>
  );
}

function paperActionError(error: unknown): string {
  if (error instanceof ApiFailure) {
    if (error.serverMessage) return error.serverMessage;
    if (error.detail.kind === "server") {
      const message = [error.detail.message, ...(error.detail.errors ?? [])].filter(Boolean).join(" ");
      if (message) return message;
      if ([412, 428].includes(error.detail.status)) return "The paper revision has changed. Refresh the paper before trying again.";
      if (error.detail.status === 409) return "The paper cannot be changed in its current state. It may already be sealed or in use.";
      if (error.detail.status === 403) return "You do not have permission to change this paper.";
    }
    if (error.detail.kind === "network") return "The server could not be reached. Check your connection and try again.";
    if (error.detail.kind === "not_found") return "This paper is no longer available. Refresh the paper list.";
    if (error.detail.kind === "unauthorized") return "Your session has expired. Sign in again.";
    return "The paper could not be updated. Refresh the paper list and try again.";
  }
  return error instanceof Error ? error.message : "Refresh the paper list and try again.";
}

type BankPaper = Awaited<ReturnType<typeof getExamPaperBank>>[number];

export function ExamBankRoute({ purpose }: { purpose?: "Official" | "Practice" } = {}) {
  const practice = purpose === "Practice";
  const navigate = useNavigate();
  const paths = usePreparationPaths();
  const { setDraft: setPreparationDraft } = useExamPreparationDraft();
  const { query, setQuery, search, searchNow, reset: resetSearch } = useDebouncedSearch();
  const [status, setStatus] = useState("all");
  const [subject, setSubject] = useState("all");
  const [examType, setExamType] = useState("all");
  const [semester, setSemester] = useState("all");
  const [filtersHidden, toggleFilters] = usePersistedFlag("learnable.exam-paper-bank.filters-hidden");
  const subjects = useQuery({ queryKey: ["catalog", "subjects", "paper-bank"], queryFn: () => fetchAllPages((PageNumber, PageSize) => getSubjects({ PageNumber, PageSize })) });
  const semesters = useQuery({ queryKey: ["catalog", "semesters", "paper-bank"], queryFn: () => fetchAllPages((PageNumber, PageSize) => getSemesters({ PageNumber, PageSize })) });
  const examTypes = useQuery({ queryKey: ["exam-types"], queryFn: getExamTypes });
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [search, status, subject, examType, semester]);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [paperToDelete, setPaperToDelete] = useState<BankPaper | null>(null);
  useRouteAnnouncer(practice ? "Practice Papers" : "Exam Paper Management", practice ? "Practice Papers" : "Exam Paper Management");
  const bank = useQuery({
    queryKey: ["examiner", "exam-paper-bank"],
    queryFn: getExamPaperBank,
  });
  const packages = useQuery({
    queryKey: [paths.readOnly ? "examiner" : "lecturer", "sealed-papers"],
    queryFn: paths.readOnly ? getSealedExamPapers : getMySealedPapers,
    enabled: !practice,
  });
  const displayPapers = (bank.data ?? []).filter(paper => !purpose || (paper.examSubject.purpose ?? "Official") === purpose).map(paper => {
    const sealed = paper.examSubject.requiresSealing ? paperPackageState(paper, packages.data ?? []) : undefined;
    return { ...paper, sealed, displayStatus: sealed ? sealed.publishedToPoolAt ? "Handed over" : "Sealed" : paper.status, questionCount: sealed?.questionCount ?? paper.questions.length };
  });
  useExpiredSession(bank.error);
  const publish = useMutation({
    mutationFn: ({ id, eTag }: { id: string; eTag?: string | null }) => publishExamPaper(id, eTag),
    onSuccess: async () => {
      toast({ title: practice ? "Practice paper published" : "Exam paper published", description: practice ? "The paper is ready for a practice activity." : "The paper is ready to use in an exam schedule." });
      await bank.refetch();
    },
    onError: () => toast({ title: "Publication failed", description: "Review the paper readiness and try again." }),
  });
  const lifecycle = useMutation({
    mutationFn: ({ id, eTag, action }: { id: string; eTag?: string | null; action: "version" | "archive" | "delete" }) =>
      action === "version" ? createExamPaperVersion(id, eTag) : action === "archive" ? archiveExamPaper(id, eTag) : deleteExamPaper(id, eTag),
    onSuccess: async (_, variables) => {
      setPaperToDelete(null);
      toast({
        title: variables.action === "version" ? "New version created" : variables.action === "archive" ? "Exam paper archived" : "Draft paper deleted",
        description: variables.action === "version" ? "You can now update the new draft version." : variables.action === "archive" ? "The published paper has been moved out of active use." : "The unused draft and its frozen question snapshots were removed.",
      });
      await bank.refetch();
    },
    onError: (error, variables) => toast({ title: variables.action === "delete" ? "Draft paper could not be deleted" : "Paper could not be updated", description: paperActionError(error), variant: "error" }),
  });
  const deleteError = lifecycle.isError && lifecycle.variables?.action === "delete" ? lifecycle.error : null;
  const staleDelete = deleteError instanceof ApiFailure && deleteError.detail.kind === "server" && [412, 428].includes(deleteError.detail.status);
  const refreshDeletePaper = async () => {
    const result = await bank.refetch();
    if (!result.isSuccess) return;
    const latest = result.data.find(paper => paper.examPaperId === paperToDelete?.examPaperId);
    if (!latest || latest.status !== "Draft") {
      setPaperToDelete(null);
    } else {
      setPaperToDelete(latest);
    }
    lifecycle.reset();
  };
  /** Opens a Draft paper in the same steps used to create one, with everything filled in. */
  const startEditing = (paper: BankPaper) => {
    const subject = paper.examSubject;
    setPreparationDraft({
      ...emptyExamPreparation,
      purpose: subject.purpose === "Practice" ? "Practice" : "Official",
      editingPaper: true,
      savedSubject: subjectSnapshot(subject),
      savedPaper: paperSnapshot(paper),
      examSubjectId: subject.examSubjectId,
      examSubjectETag: subject.eTag ?? "",
      examPaperId: paper.examPaperId,
      paperETag: paper.eTag ?? "",
      subjectId: subject.subjectId,
      semesterId: subject.semesterId,
      examTypeId: subject.examTypeId,
      name: subject.name ?? "",
      instructions: subject.instructions ?? "",
      durationMinutes: subject.durationMinutes,
      passScore: subject.passScore,
      shuffleQuestions: subject.shuffleQuestions,
      shuffleOptions: subject.shuffleOptions,
      cameraRequired: subject.cameraRequired,
      cameraUnavailablePolicy: subject.cameraUnavailablePolicy as "Block" | "AllowWithFlag" | "Allow",
      paperCode: paper.paperCode ?? "",
      paperName: paper.name ?? "",
      paperScenario: paper.scenario ?? "",
      paperInstructions: paper.instructions ?? "",
      preserveQuestionOrder: paper.preserveQuestionOrder ?? false,
      plannedQuestionCount: paper.questions.length,
      pointsPerQuestion: commonScore(paper.questions.map((question) => question.maxScore ?? 0)),
      selectedQuestions: paper.questions.map((question) => ({ questionId: question.questionId, maxScore: question.maxScore ?? 0 })),
    });
    navigate(`${paths.setup}?edit=1${subject.purpose === "Practice" ? "&purpose=practice" : ""}`);
  };
  const subjectOptions = [
    { subjectId: "all", subjectCode: "All subjects", subjectNameEn: null },
    ...(subjects.data?.items ?? []),
    ...[...new Map((bank.data ?? []).filter(paper => paper.examSubject.subjectId && !subjects.data?.items.some(item => item.subjectId === paper.examSubject.subjectId)).map(paper => [paper.examSubject.subjectId, { subjectId: paper.examSubject.subjectId, subjectCode: paper.examSubject.name ?? paper.examSubject.subjectId, subjectNameEn: null }])).values()],
  ];
  const typeOptions = [{ value: "all", label: "All exam types" }, ...buildExamTypeOptions(examTypes.data ?? [])];
  const semesterOptions = [{ value: "all", label: "All semesters" }, ...(semesters.data?.items ?? []).map(item => ({ value: item.semesterId, label: `${item.semesterName} · ${item.academicYear}` }))];
  const filterSummary = [
    { name: "Subject", value: subjectOptions.find(item => item.subjectId === subject)?.subjectCode ?? subject, active: subject !== "all" },
    { name: "Exam type", value: typeOptions.find(item => item.value === examType)?.label ?? examType, active: examType !== "all" },
    { name: "Semester", value: semesterOptions.find(item => item.value === semester)?.label ?? semester, active: semester !== "all" },
    { name: "Status", value: status === "all" ? "All statuses" : status, active: status !== "all" },
  ];
  const activeFilterCount = filterSummary.filter(item => item.active).length;
  const resetFilters = () => { resetSearch(); setStatus("all"); setSubject("all"); setExamType("all"); setSemester("all"); };
  const rows = displayPapers.filter(paper =>
    foldText(`${paper.paperCode ?? ""} ${paper.name ?? ""} ${paper.examSubject.name ?? ""} ${subjectOptions.find(item => item.subjectId === paper.examSubject.subjectId)?.subjectCode ?? ""}`).includes(foldText(search.trim())) &&
    (status === "all" || paper.displayStatus === status) &&
    (subject === "all" || paper.examSubject.subjectId === subject) &&
    (examType === "all" || paper.examSubject.examTypeId === examType) &&
    (semester === "all" || paper.examSubject.semesterId === semester)
  );
  const pageCount = Math.max(1, Math.ceil(rows.length / 12));
  const currentPage = Math.min(page, pageCount);
  const visibleRows = rows.slice((currentPage - 1) * 12, currentPage * 12);
  return (
    <div>
      <PageHeading
        eyebrow={practice ? "Practice" : paths.readOnly ? "Received exam papers" : "Exam Paper Management"}
        title={practice ? "Practice Papers" : paths.readOnly ? "Received Exam Papers" : "Exam Paper Bank"}
        description={practice ? "Manage draft and published practice papers." : paths.readOnly
          ? "Review papers prepared by lecturers and assign published papers to exam schedules. Paper content is read-only for examiners."
          : "Build, review, and prepare secure exam packages for upcoming sessions."}
        actions={paths.readOnly ? undefined :
          <>
            <Button asChild>
              <Link to={`${paths.setup}?new=1${practice ? "&purpose=practice" : ""}`}>
                <FilePlus2 />
                {practice ? "Create Practice paper" : "Create exam paper"}
              </Link>
            </Button>
          </>
        }
      />
      {!practice && packages.isError ? <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 p-4 text-sm"><p>Sealed package status could not be verified. Draft editing is paused until it can be checked.</p><Button variant="outline" size="exam-compact" onClick={() => void packages.refetch()}>Retry package status</Button></div> : null}
      <section aria-label="Exam paper overview" className="grid gap-4 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label={practice ? "Published papers" : paths.readOnly ? "Available to schedule" : "Valid exam packages"}
          value={`${displayPapers.filter((paper) => paper.sealed || paper.status === "Published").length}/${displayPapers.length}`}
          detail={practice ? "Ready for practice activities" : "Published papers or verified sealed versions"}
          tone="green"
        />
        <Metric
          label={practice ? "Questions" : paths.readOnly ? "Questions received" : "Secure-browser ready"}
          value={String(displayPapers.reduce((total, paper) => total + paper.questionCount, 0))}
          detail={practice ? "Across your practice papers" : "Questions assigned"}
        />
        <Metric
          label={practice ? "Draft papers" : paths.readOnly ? "Awaiting lecturer" : "In review"}
          value={String(displayPapers.filter((paper) => !paper.sealed && paper.status === "Draft").length)}
          detail={paths.readOnly ? "Draft papers are not schedulable" : "Draft papers"}
          tone="orange"
        />
        <Metric
          label={practice ? "All practice papers" : paths.readOnly ? "Total received" : "Encrypted"}
          value={bank.isPending ? "…" : String(displayPapers.length)}
          detail={practice ? "Draft and published papers" : "Exam papers in this workspace"}
        />
      </section>
      <section aria-label="Exam paper search and filters" className="examiner-panel mt-5 space-y-4 p-4">
        <form className="flex flex-wrap items-center gap-2" onSubmit={event => { event.preventDefault(); searchNow(); }}>
          <div className="min-w-0 flex-1 basis-60"><label htmlFor="exam-paper-search" className="mb-2 block text-sm font-semibold">Search exam papers</label><Input id="exam-paper-search" type="search" aria-label="Search exam papers" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search by code, subject, or title" /></div>
          <Button type="submit" size="exam-compact"><Search aria-hidden />Search</Button>
          <Button type="button" size="exam-compact" variant="outline" aria-expanded={!filtersHidden} aria-controls="paper-filter-panel" onClick={toggleFilters}><SlidersHorizontal aria-hidden />{filtersHidden ? "Show filters" : "Hide filters"}{activeFilterCount ? <span aria-label={`${activeFilterCount} active`} className="inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs font-bold leading-5 text-primary-foreground">{activeFilterCount}</span> : null}</Button>
          <Button type="button" size="exam-compact" variant="outline" onClick={resetFilters}>Reset filters</Button>
          <ExportExcelButton
            size="exam-compact"
            name="exam-papers"
            sheet="Exam papers"
            disabled={bank.isPending}
            load={() => rows}
            columns={[
              { header: "Paper code", value: (row) => row.paperCode },
              { header: "Title", value: (row) => row.name },
              { header: "Version", value: (row) => row.version },
              { header: "Subject", value: (row) => [subjectOptions.find((item) => item.subjectId === row.examSubject.subjectId)?.subjectCode, row.examSubject.name].filter(Boolean).join(" · ") },
              { header: "Semester", value: (row) => semesterOptions.find((item) => item.value === row.examSubject.semesterId)?.label },
              { header: "Status", value: (row) => row.status },
            ]}
          />
        </form>
        {filtersHidden ? <ul aria-label="Active filters" className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">{filterSummary.map(item => <li key={item.name}><span className="text-muted-foreground">{item.name}: </span><strong className={item.active ? "font-semibold text-primary" : "font-medium"}>{item.value}</strong></li>)}</ul> : null}
        <div id="paper-filter-panel" hidden={filtersHidden} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="grid min-w-0 gap-2 text-sm font-semibold"><span>Subject</span><SubjectSearchSelect subjects={subjectOptions} value={subject} onChange={setSubject} /></div>
          <ChoiceField label="Exam type" value={examType} options={typeOptions} onChange={setExamType} />
          <ChoiceField label="Semester" value={semester} options={semesterOptions} onChange={setSemester} />
          <ChoiceField label="Status" value={status} options={[{value:"all", label:"All statuses"},"Draft","Published","Sealed","Handed over","Archived"]} onChange={setStatus} />
        </div>
        {subjects.isError || semesters.isError || examTypes.isError ? <p role="alert" className="text-sm text-destructive">Some filter options could not be loaded. Search and status filtering remain available.</p> : null}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3"><p role="status" className="text-sm font-semibold">{bank.isPending ? "Loading exam papers…" : `${rows.length} matching ${practice ? "practice" : "exam"} papers`}</p><div role="group" aria-label="Paper display" className="flex gap-1 rounded-lg border border-border p-1"><Button type="button" size="icon-exam" variant={view === "grid" ? "default" : "ghost"} aria-label="Grid view" aria-pressed={view === "grid"} onClick={() => setView("grid")}><LayoutGrid aria-hidden /></Button><Button type="button" size="icon-exam" variant={view === "list" ? "default" : "ghost"} aria-label="List view" aria-pressed={view === "list"} onClick={() => setView("list")}><List aria-hidden /></Button></div></div>
      </section>
      <ApiState pending={bank.isPending} error={bank.error} empty={!bank.isPending && rows.length === 0} onRetry={() => void bank.refetch()} />
      <section
        className={
          view === "grid"
            ? "mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3"
            : "mt-5 space-y-3"
        }
      >
        {visibleRows.map((paper) => (
          <article key={paper.examPaperId} className="examiner-major flex flex-col rounded-2xl border border-border bg-card p-5">
            <div className="flex items-start justify-between gap-3">
              <Badge variant="outline">{paper.examSubject.name ?? "Exam subject"}</Badge>
              <Status
                tone={
                  paper.sealed || paper.status === "Published"
                    ? "success"
                    : paper.status === "Draft"
                      ? "warning"
                      : "info"
                }
              >
                {paper.displayStatus}
              </Status>
            </div>
            <p className="mt-3 font-mono text-xs font-bold text-muted-foreground">
              {paper.paperCode ?? paper.examPaperId.slice(0, 8)}
            </p>
            <h2 className="mt-2 text-lg font-extrabold">{paper.name ?? "Untitled exam paper"}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Version {paper.version} · {paper.displayStatus}
            </p>
            <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl bg-secondary p-3 text-center text-secondary-foreground">
              <div>
                <p className="examiner-kicker">Questions</p>
                <strong>{paper.questionCount}</strong>
              </div>
              <div>
                <p className="examiner-kicker">Duration</p>
                <strong>{paper.examSubject.durationMinutes}m</strong>
              </div>
              <div>
                <p className="examiner-kicker">Versions</p>
                <strong>{paper.version}</strong>
              </div>
            </div>
            {paths.readOnly ? <PaperUsagePanel paperId={paper.examPaperId} versionId={paper.sealed?.versionId} /> : null}
            <div className="mt-5 flex flex-wrap gap-2">
              {paper.sealed ? <Button className="flex-1" variant="outline" asChild><Link to={paths.sealedPapers}>View sealed package</Link></Button> : null}
              {!paper.sealed && !paths.readOnly && paper.status === "Published" ? <Button className="flex-1" variant="outline" disabled={lifecycle.isPending} onClick={() => lifecycle.mutate({ id: paper.examPaperId, eTag: paper.eTag, action: "version" })}>New version</Button> : null}
              {!paper.sealed && !paths.readOnly && paper.status === "Published" ? <Button className="flex-1" variant="outline" disabled={lifecycle.isPending} onClick={() => lifecycle.mutate({ id: paper.examPaperId, eTag: paper.eTag, action: "archive" })}>Archive</Button> : null}
              {!paper.sealed && !paths.readOnly && paper.status === "Draft" ? <Button className="flex-1" variant="outline" disabled={lifecycle.isPending || (paper.examSubject.requiresSealing && !packages.isSuccess)} onClick={() => { lifecycle.reset(); setPaperToDelete(paper); }}><Trash2 />Delete</Button> : null}
              {!paper.sealed && !paths.readOnly && paper.status === "Draft" ? <Button className="flex-1" variant="outline" disabled={lifecycle.isPending || (paper.examSubject.requiresSealing && !packages.isSuccess)} onClick={() => startEditing(paper)}><Pencil />Edit</Button> : null}
              {paper.sealed ? null : !paths.readOnly && paper.status === "Draft" ? (paper.examSubject.requiresSealing
                ? packages.isSuccess ? <Button className="flex-1" asChild><Link to={paths.sealPaper(paper.examPaperId)}>Seal package</Link></Button> : <Button className="flex-1" disabled>Checking package…</Button>
                : <Button className="flex-1" disabled={publish.isPending} onClick={() => publish.mutate({ id: paper.examPaperId, eTag: paper.eTag })}>Publish</Button>
              ) : paper.status === "Published" && paths.readOnly ? <Button className="flex-1" asChild><Link to="/examiner/schedule/new/details">Use in schedule</Link></Button> : paper.status === "Draft" && paths.readOnly ? <Badge variant="outline">Lecturer is preparing</Badge> : paper.status === "Published" && paper.examSubject.requiresSealing ? <Badge variant="outline">Sealed</Badge> : null}
            </div>
          </article>
        ))}
      </section>
      {rows.length > 12 ? <nav aria-label="Paper pagination" className="mt-4 flex items-center justify-end gap-3"><Button variant="outline" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</Button><span className="text-sm">Page {currentPage} / {pageCount} · {rows.length} papers</span><Button variant="outline" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Next</Button></nav> : null}
      <AlertDialog open={Boolean(paperToDelete)} onOpenChange={(open) => { if (!open && !lifecycle.isPending) setPaperToDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this draft paper?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes {paperToDelete?.name ?? paperToDelete?.paperCode ?? "the draft"} and its frozen question and audio snapshots. Only unused, unsealed drafts can be deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError ? <div role="alert" className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm"><p className="font-semibold text-destructive">Draft paper could not be deleted</p><p>{paperActionError(deleteError)}</p></div> : null}
          {!paperToDelete?.eTag ? <p role="status" className="text-sm text-muted-foreground">The current paper revision is unavailable. Refresh it before deleting.</p> : null}
          {deleteError || !paperToDelete?.eTag ? <div><Button size="exam-compact" variant="outline" disabled={bank.isFetching || lifecycle.isPending} onClick={() => void refreshDeletePaper()}>{bank.isFetching ? "Refreshing…" : "Refresh paper"}</Button></div> : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={lifecycle.isPending}>Keep draft</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={!paperToDelete?.eTag || lifecycle.isPending || staleDelete || bank.isFetching}
              onClick={(event) => { event.preventDefault(); if (paperToDelete?.eTag) lifecycle.mutate({ id: paperToDelete.examPaperId, eTag: paperToDelete.eTag, action: "delete" }); }}
            >
              {lifecycle.isPending ? "Deleting…" : "Delete draft"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

