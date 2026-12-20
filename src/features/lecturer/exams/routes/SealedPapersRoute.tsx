import { PaperUsagePanel } from "@/features/examiner/components/PaperUsagePanel";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownToLine,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  CopyPlus,
  Eye,
  Filter,
  PackageCheck,
  RefreshCw,
  Send,
  Undo2,
} from "lucide-react";
import { useLocation, useNavigate } from "react-router";
import {
  createDraftFromSealedPaper,
  getMySealedPapers,
  getSealedExamPapers,
  handoverSealedPaper,
  withdrawSealedPaper,
  type SealedPaper,
} from "@/api/exams";
import { describeError } from "@/app/providers";
import { SealedPackagePreview } from "@/features/lecturer/exams/components/SealedPackagePreview";
import { Badge } from "@/shared/ui/primitives/badge";
import { Button } from "@/shared/ui/primitives/button";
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
import { toast } from "@/shared/ui/primitives/toast";

const when = (value: string) =>
  new Date(value).toLocaleString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
const control =
  "min-h-11 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";
const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

/** Sealed packages. A lecturer hands them over or takes them back; an examiner only sees those handed over. */
export function SealedPapersRoute() {
  const lecturer = !useLocation().pathname.startsWith("/examiner");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [withdrawing, setWithdrawing] = useState<SealedPaper | null>(null);
  const [previewing, setPreviewing] = useState<SealedPaper | null>(null);
  const [search, setSearch] = useState("");
  const [handoverStatus, setHandoverStatus] = useState("all");
  const [versions, setVersions] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const change = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setPage(1);
  };
  const reset = () => {
    setSearch("");
    setHandoverStatus("all");
    setVersions("all");
    setFrom("");
    setTo("");
    setSort("newest");
    setPage(1);
  };
  const key = lecturer
    ? ["lecturer", "sealed-papers"]
    : ["examiner", "sealed-papers"];
  const papers = useQuery({
    queryKey: key,
    queryFn: lecturer ? getMySealedPapers : getSealedExamPapers,
  });
  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: key }), queryClient.invalidateQueries({ queryKey: ["examiner", "exam-paper-bank"] })]);
  const handover = useMutation({
    mutationFn: (paper: SealedPaper) =>
      handoverSealedPaper(paper.paperId, paper.versionId, paper.eTag),
    onSuccess: async () => {
      toast({
        title: "Package handed over",
        description: "The examiners can now attach it to an exam shift.",
      });
      await refresh();
    },
    onError: (error) =>
      toast({
        title: "The package could not be handed over",
        description: describeError(error),
        variant: "error",
      }),
  });
  const withdraw = useMutation({
    mutationFn: (paper: SealedPaper) =>
      withdrawSealedPaper(paper.paperId, paper.versionId, paper.eTag),
    onSuccess: async () => {
      setWithdrawing(null);
      toast({
        title: "Package withdrawn",
        description: "The examiners can no longer attach it to a shift.",
      });
      await refresh();
    },
    onError: (error) => {
      setWithdrawing(null);
      toast({
        title: "The package could not be withdrawn",
        description: describeError(error),
        variant: "error",
      });
    },
  });
  const createDraft = useMutation({
    mutationFn: (paper: SealedPaper) =>
      createDraftFromSealedPaper(paper.paperId, paper.versionId),
    onSuccess: async () => {
      toast({
        title: "New draft created",
        description:
          "The sealed package stays locked. You can now edit the new paper draft.",
      });
      await queryClient.invalidateQueries({ queryKey: ["exam-papers"] });
      await queryClient.invalidateQueries({ queryKey: ["examiner", "exam-paper-bank"] });
      void navigate("/lecturer/exam-papers");
    },
    onError: (error) =>
      toast({
        title: "A draft could not be created",
        description: describeError(error),
        variant: "error",
      }),
  });
  const all = papers.data ?? [];
  const latest = new Map<string, number>();
  all.forEach((paper) =>
    latest.set(
      paper.paperId,
      Math.max(latest.get(paper.paperId) ?? 0, paper.versionNumber),
    ),
  );
  const invalidRange = Boolean(from && to && from > to);
  const items = all
    .filter((paper) => {
      const sealedDate = new Date(paper.sealedAt);
      const date = `${sealedDate.getFullYear()}-${String(sealedDate.getMonth() + 1).padStart(2, "0")}-${String(sealedDate.getDate()).padStart(2, "0")}`;
      return (
        (!search.trim() || fold(paper.name ?? "").includes(fold(search))) &&
        (handoverStatus === "all" ||
          Boolean(paper.publishedToPoolAt) === (handoverStatus === "handed")) &&
        (versions === "all" ||
          paper.versionNumber === latest.get(paper.paperId)) &&
        (!from || date >= from) &&
        (!to || date <= to) &&
        !invalidRange
      );
    })
    .sort((a, b) =>
      sort === "name"
        ? (a.name ?? "").localeCompare(b.name ?? "")
        : sort === "oldest"
          ? Date.parse(a.sealedAt) - Date.parse(b.sealedAt)
          : Date.parse(b.sealedAt) - Date.parse(a.sealedAt),
    );
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * pageSize;
  const visible = items.slice(start, start + pageSize);
  const filtered = Boolean(
    search || handoverStatus !== "all" || versions !== "all" || from || to,
  );
  return (
    <main className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div className="flex items-center gap-3">
          <PackageCheck className="size-7 text-primary" aria-hidden />
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-primary">
              {lecturer ? "Sealed packages" : "Packages from lecturers"}
            </h1>
            {lecturer ? <p className="mt-1 text-sm text-muted-foreground">Locked exam packages. Hand a package over so the examiners can use it.</p> : null}
          </div>
        </div>
        <Button
          size="exam-compact"
          variant="outline"
          disabled={papers.isFetching}
          onClick={() => void papers.refetch()}
        >
          <RefreshCw
            aria-hidden
            className={
              papers.isFetching
                ? "animate-spin motion-reduce:animate-none"
                : undefined
            }
          />
          Refresh
        </Button>
      </header>
      <section
        aria-label="Package filters"
        className="space-y-3 rounded-xl border border-border bg-card p-3"
      >
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-48 flex-1">
            <span className="mb-2 block text-sm font-semibold">Search packages</span>
            <input
              className={control}
              type="search"
              value={search}
              onChange={(event) => change(setSearch)(event.target.value)}
              placeholder="Search packages…"
            />
          </label>
          <label className="w-44">
            <span className="mb-2 block text-sm font-semibold">Sort by</span>
            <select
              className={control}
              value={sort}
              onChange={(event) => change(setSort)(event.target.value)}
            >
              <option value="newest">Recently sealed</option>
              <option value="oldest">Oldest sealed</option>
              <option value="name">Paper name A–Z</option>
            </select>
          </label>
          <Button
            size="exam-compact"
            variant={filtersOpen ? "secondary" : "outline"}
            aria-expanded={filtersOpen}
            aria-controls="sealed-package-filters"
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <Filter aria-hidden />
            Filters
            {[
              handoverStatus !== "all",
              versions !== "all",
              Boolean(from),
              Boolean(to),
            ].filter(Boolean).length
              ? ` (${[handoverStatus !== "all", versions !== "all", Boolean(from), Boolean(to)].filter(Boolean).length})`
              : ""}
          </Button>
          {filtered || sort !== "newest" ? (
            <Button
              size="icon-exam"
              variant="ghost"
              aria-label="Reset filters"
              onClick={reset}
            >
              <Undo2 aria-hidden />
            </Button>
          ) : null}
        </div>
        <div id="sealed-package-filters" hidden={!filtersOpen}>
          <div className="grid items-end gap-3 border-t border-border pt-3 sm:grid-cols-2 xl:grid-cols-4">
            {lecturer ? (
              <label className="space-y-2 text-sm font-medium">
                <span>Handover status</span>
                <select
                  className={control}
                  value={handoverStatus}
                  onChange={(event) =>
                    change(setHandoverStatus)(event.target.value)
                  }
                >
                  <option value="all">All statuses</option>
                  <option value="handed">Handed over</option>
                  <option value="pending">Not handed over</option>
                </select>
              </label>
            ) : null}
            <label className="min-w-40 flex-1 space-y-2 text-sm font-medium">
              <span>Sealed from</span>
              <input
                className={control}
                type="date"
                value={from}
                aria-invalid={invalidRange}
                onChange={(event) => change(setFrom)(event.target.value)}
              />
            </label>
            <label className="min-w-40 flex-1 space-y-2 text-sm font-medium">
              <span>Sealed to</span>
              <input
                className={control}
                type="date"
                value={to}
                aria-invalid={invalidRange}
                onChange={(event) => change(setTo)(event.target.value)}
              />
            </label>
            {
              <label className="min-w-48 flex-1 space-y-2 text-sm font-medium">
                <span>Versions</span>
                <select
                  className={control}
                  value={versions}
                  onChange={(event) => change(setVersions)(event.target.value)}
                >
                  <option value="all">All versions</option>
                  <option value="latest">Latest version per paper</option>
                </select>
              </label>
            }
          </div>
        </div>
        {!filtersOpen &&
        (handoverStatus !== "all" || versions !== "all" || from || to) ? (
          <p className="text-xs text-muted-foreground">
            {[
              handoverStatus !== "all"
                ? handoverStatus === "handed"
                  ? "Handed over"
                  : "Not handed over"
                : null,
              versions === "latest" ? "Latest versions" : null,
              from ? `From ${from.split("-").reverse().join("/")}` : null,
              to ? `To ${to.split("-").reverse().join("/")}` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        ) : null}
        {invalidRange ? (
          <p role="alert" className="text-sm text-destructive">
            Choose an end date on or after the start date.
          </p>
        ) : null}
      </section>
      {papers.isPending ? (
        <div role="status" aria-label="Loading packages" className="space-y-3">
          <div className="h-24 animate-pulse rounded-xl bg-muted" />
          <div className="h-24 animate-pulse rounded-xl bg-muted" />
        </div>
      ) : null}
      {papers.isError ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive p-6 text-destructive"
        >
          <p className="font-bold">The packages could not be loaded.</p>
          <p className="mt-1 text-sm">{describeError(papers.error)}</p>
          <Button
            size="exam-compact"
            variant="outline"
            onClick={() => void papers.refetch()}
          >
            Retry
          </Button>
        </div>
      ) : null}
      {papers.isSuccess && all.length === 0 ? (
        <p className="rounded-xl border border-border p-10 text-center text-muted-foreground">
          {lecturer
            ? "You have not sealed any paper yet. Seal a published paper from the exam papers page."
            : "No lecturer has handed over a package yet."}
        </p>
      ) : null}
      {papers.isSuccess && all.length > 0 && items.length === 0 ? (
        <section className="rounded-xl border border-dashed border-border px-6 py-12 text-center">
          <Filter
            aria-hidden
            className="mx-auto size-7 text-muted-foreground"
          />
          <h2 className="mt-3 text-lg font-semibold">No matching packages</h2>
          <p className="mb-4 mt-1 text-sm text-muted-foreground">
            Try another name or widen your filters.
          </p>
          <Button size="exam-compact" variant="outline" onClick={reset}>
            Clear filters
          </Button>
        </section>
      ) : null}
      {papers.isSuccess && items.length > 0 ? (
        <section
          aria-label="Sealed package results"
          className="overflow-hidden rounded-xl border border-border bg-card"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/30 px-5 py-3">
            <h2 className={lecturer ? "font-semibold" : "font-semibold text-primary"}>
              {lecturer ? "Your packages" : "Received packages"}
            </h2>
            {lecturer ? <p role="status" className="text-sm text-muted-foreground">
              Showing {start + 1}–{Math.min(start + pageSize, items.length)} of{" "}
              {items.length} packages
            </p> : null}
          </div>
          <div
            aria-hidden="true"
            className={`hidden gap-6 border-b border-border bg-secondary/50 px-5 py-3 text-xs font-semibold text-muted-foreground lg:grid ${lecturer ? "lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto]" : "lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]"}`}
          >
            <span>EXAM PAPER / VERSION</span>
            <span>EXAM DETAILS</span>
            <span>HANDOVER / TIMELINE</span>
            {lecturer ? <span className="w-36 text-right">ACTIONS</span> : null}
          </div>
          <ul className="divide-y divide-border">
            {visible.map((paper) => (
              <li key={paper.versionId}>
                <article
                  aria-label={paper.name ?? "Sealed package"}
                  className="space-y-3 p-4 transition-colors hover:bg-secondary/20 sm:px-5 sm:py-4"
                >
                  <div className={`grid gap-4 lg:items-start lg:gap-6 ${lecturer ? "lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto]" : "lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]"}`}>
                    <div className="min-w-0">
                      <div className="flex items-start gap-3">
                        <span
                          aria-hidden="true"
                          className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-primary"
                        >
                          <PackageCheck className="size-5" />
                        </span>
                        <div className="min-w-0 space-y-2">
                          <h3 className="break-words text-base font-semibold leading-6">
                            {paper.name ?? "Sealed package"}
                          </h3>
                          <Badge variant="outline">
                            Version {paper.versionNumber}
                          </Badge>
                        </div>
                      </div>
                      {!lecturer ? <PaperUsagePanel paperId={paper.paperId} versionId={paper.versionId} /> : null}
                    </div>
                    <dl className="grid grid-cols-2 gap-x-5 gap-y-2 text-sm">
                      {[
                        ["Questions", paper.questionCount],
                        ["Total score", `${paper.totalScore} points`],
                        ["Duration", `${paper.durationMinutes} min`],
                        ["Pass score", `${paper.passScore} points`],
                      ].map(([label, value]) => (
                        <div key={label}>
                          <dt className="text-xs text-muted-foreground">
                            {label}
                          </dt>
                          <dd className="font-semibold tabular-nums">
                            {value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                    <div className="space-y-2">
                      <span
                        className={
                          paper.publishedToPoolAt
                            ? "inline-flex items-center gap-1.5 rounded-md border border-success-border/50 bg-success px-2 py-1 text-xs font-semibold text-success-foreground"
                            : "inline-flex items-center gap-1.5 rounded-md border border-border bg-secondary px-2 py-1 text-xs font-semibold text-muted-foreground"
                        }
                      >
                        <span
                          aria-hidden="true"
                          className="size-1.5 rounded-full bg-current"
                        />
                        {paper.publishedToPoolAt
                          ? "Handed over"
                          : "Not handed over"}
                      </span>
                      <div className="space-y-1.5 text-xs text-muted-foreground">
                        <p className="flex items-center gap-1.5">
                          <CalendarDays aria-hidden className="size-3.5" />
                          <span>
                            Sealed{" "}
                            <time
                              className="tabular-nums text-foreground"
                              dateTime={paper.sealedAt}
                            >
                              {when(paper.sealedAt)}
                            </time>
                          </span>
                        </p>
                        {paper.publishedToPoolAt ? (
                          <p className="flex items-center gap-1.5">
                            <Send aria-hidden className="size-3.5" />
                            <span>
                              Sent{" "}
                              <time
                                className="tabular-nums text-foreground"
                                dateTime={paper.publishedToPoolAt}
                              >
                                {when(paper.publishedToPoolAt)}
                              </time>
                            </span>
                          </p>
                        ) : null}
                      </div>
                    </div>
                  {lecturer ? (
                    <div className="flex items-center justify-end gap-1.5 lg:self-center">
                      <Button
                        size="icon-exam"
                        title="Preview"
                        aria-label="Preview"
                        variant="outline"
                        onClick={() => setPreviewing(paper)}
                      >
                        <Eye aria-hidden />
                      </Button>
                      <Button
                        size="icon-exam"
                        title="Create new draft"
                        aria-label={createDraft.isPending && createDraft.variables?.versionId === paper.versionId ? "Creating draft…" : "Create new draft"}
                        variant="outline"
                        disabled={createDraft.isPending}
                        onClick={() => createDraft.mutate(paper)}
                      >
                        <CopyPlus aria-hidden />
                      </Button>
                      {paper.publishedToPoolAt ? (
                        <Button
                          size="icon-exam"
                          title="Withdraw"
                          aria-label="Withdraw"
                          variant="outline"
                          disabled={withdraw.isPending}
                          onClick={() => setWithdrawing(paper)}
                        >
                          <ArrowDownToLine aria-hidden />
                        </Button>
                      ) : (
                        <Button
                          size="icon-exam"
                          title="Hand over to examiners"
                          aria-label={handover.isPending && handover.variables?.versionId === paper.versionId ? "Handing over…" : "Hand over to examiners"}
                          disabled={handover.isPending}
                          onClick={() => handover.mutate(paper)}
                        >
                          <Send aria-hidden />
                        </Button>
                      )}
                    </div>
                  ) : null}
                  </div>
                </article>
              </li>
            ))}
          </ul>
          <nav
            aria-label="Package pagination"
            className="flex flex-wrap items-center justify-between gap-4 border-t border-border px-5 py-4"
          >
            <label className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-sm text-muted-foreground">
              Rows per page
              <select
                className={`${control} w-20 shrink-0`}
                value={pageSize}
                onChange={(event) => {
                  setPageSize(Number(event.target.value));
                  setPage(1);
                }}
              >
                {[5, 10, 20, 50].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-2 text-sm tabular-nums text-muted-foreground">
                Page {currentPage} of {pageCount}
              </span>
              <Button
                size="icon-exam"
                variant="outline"
                aria-label="First page"
                disabled={currentPage === 1}
                onClick={() => setPage(1)}
              >
                <ChevronsLeft aria-hidden />
              </Button>
              <Button
                size="icon-exam"
                variant="outline"
                aria-label="Previous page"
                disabled={currentPage === 1}
                onClick={() => setPage(currentPage - 1)}
              >
                <ChevronLeft aria-hidden />
              </Button>
              <Button
                size="icon-exam"
                variant="outline"
                aria-label="Next page"
                disabled={currentPage === pageCount}
                onClick={() => setPage(currentPage + 1)}
              >
                <ChevronRight aria-hidden />
              </Button>
              <Button
                size="icon-exam"
                variant="outline"
                aria-label="Last page"
                disabled={currentPage === pageCount}
                onClick={() => setPage(pageCount)}
              >
                <ChevronsRight aria-hidden />
              </Button>
            </div>
          </nav>
        </section>
      ) : null}
      <SealedPackagePreview
        paper={previewing}
        onClose={() => setPreviewing(null)}
      />
      <AlertDialog
        open={Boolean(withdrawing)}
        onOpenChange={(open) => {
          if (!open && !withdraw.isPending) setWithdrawing(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Withdraw this package?</AlertDialogTitle>
            <AlertDialogDescription>
              The examiners will no longer be able to attach{" "}
              {withdrawing?.name ?? "this package"} to a new exam shift. A
              package already in use may not be withdrawn.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={withdraw.isPending}>
              Keep it handed over
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={withdraw.isPending}
              onClick={(event) => {
                event.preventDefault();
                if (withdrawing) withdraw.mutate(withdrawing);
              }}
            >
              {withdraw.isPending ? "Withdrawing…" : "Withdraw"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
