import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";
import { ReadingSelect } from "@/components/ReadingSelect";
import { StatusTag } from "@/features/shared/StatusTag";
import { PageKeys } from "@/lib/a11y/PageKeys";
import { useDebouncedSearch } from "@/lib/useDebouncedSearch";
import { cn } from "@/shared/ui/cn";
import { vi } from "@/shared/strings/vi";
import type { PracticePaper } from "./contract";
import { usePracticeCatalog, usePracticeSubjects } from "./hooks";
import { useNumberedItems } from "@/lib/a11y/pageShortcuts";
import { shortcut, usePracticeKeys } from "./keys";
import { DemoNotice, FIELD, FlowError, KeyBadge, PaperFacts, Pager, subjectLine } from "./parts";
import { practicePaths } from "./scope";

const t = vi.practice.selfPaced;
const ALL = "";

/**
 * The catalogue of self-paced Practice papers: search by name or subject
 * code, filter by subject, page by page. Searching, filtering and paging are
 * the server's; the list on screen stays until the next one arrives, and "no
 * papers" is only said once a finished load really returned none.
 *
 * Built to be travelled without a mouse and understood without seeing it: one
 * column, in the order it is read (find, then the papers, then the pages);
 * each paper is a single stop that opens it; and the keys are `/` for the
 * search box, 1–9 for the paper with that number, N and P for the pages.
 */
export function SelfPacedCatalog() {
  const ids = { heading: useId(), find: useId(), search: useId(), subject: useId() };
  const searchBox = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  /** Set when the student asks for another page, so focus goes to the top of the new one. */
  const focusList = useRef(false);
  const [page, setPage] = useState(1);
  const [subjectId, setSubjectId] = useState(ALL);
  const subjects = usePracticeSubjects();
  const { query, setQuery, search, searchNow } = useDebouncedSearch(() => setPage(1));
  const catalog = usePracticeCatalog({ search, subjectId, page });
  const data = catalog.data;
  const settled = data !== undefined && !catalog.isPlaceholderData;
  const filtered = search !== "" || subjectId !== ALL;
  const numbered = useNumberedItems();
  const pages = data ? Math.max(1, Math.ceil(data.totalItems / data.pageSize)) : 1;

  const turnTo = (next: number) => {
    if (next < 1 || next > pages || next === page) return;
    focusList.current = true;
    setPage(next);
  };
  usePracticeKeys({
    "/": () => searchBox.current?.focus(),
    n: () => turnTo(page + 1),
    p: () => turnTo(page - 1),
  });
  // The new page is read from its first paper, not from wherever the Next button was.
  useEffect(() => {
    if (!settled || !focusList.current) return;
    focusList.current = false;
    list.current?.querySelector<HTMLElement>("a")?.focus();
  }, [settled, data?.page]);

  return (
    <section aria-labelledby={ids.heading} className="flex flex-col gap-6">
      {/* The page's own header introduces these papers; this heading only names the section for a screen reader. */}
      <h2 id={ids.heading} className="sr-only">
        {t.catalogHeading}
      </h2>
      <DemoNotice />

      <form
        role="search"
        aria-labelledby={ids.find}
        onSubmit={(event) => {
          event.preventDefault();
          searchNow();
        }}
        className="flex flex-col gap-5 rounded-lg border-2 border-border bg-muted p-6"
      >
        <h2 id={ids.find} className="sr-only">
          {t.findHeading}
        </h2>
        <div className="flex flex-col gap-2">
          <label htmlFor={ids.search} className="text-xl font-bold">
            {t.searchLabel}
          </label>
          <input
            id={ids.search}
            ref={searchBox}
            aria-keyshortcuts="/"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            autoComplete="off"
            className={FIELD}
          />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={ids.subject} className="text-xl font-bold">
            {t.subjectLabel}
          </label>
          <ReadingSelect
            id={ids.subject}
            label={t.subjectLabel}
            value={subjectId}
            onChange={(value) => {
              setSubjectId(value);
              setPage(1);
            }}
            fieldClassName={FIELD}
            options={[
              { value: ALL, label: t.allSubjects },
              ...(subjects.data ?? []).map((subject) => ({ value: subject.subjectId, label: subject.code })),
            ]}
          />
        </div>
        <p role="status" className="text-xl font-bold">
          {catalog.isFetching ? t.loadingPapers : settled ? t.resultCount(data.totalItems) : ""}
        </p>
      </form>

      {catalog.isError ? (
        <FlowError
          error={catalog.error}
          messages={{ "not-found": t.papersFailed, forbidden: t.papersFailed, failed: t.papersFailed }}
          onRetry={() => void catalog.refetch()}
        />
      ) : null}

      {settled && !catalog.isError && data.totalItems === 0 ? (
        <p className="rounded-lg border-2 border-border bg-muted p-6 text-xl font-semibold">
          {filtered ? t.noMatch : t.empty}
        </p>
      ) : null}

      {data && data.items.length ? (
        <>
          <ul ref={list} aria-label={t.papersLabel} aria-busy={catalog.isFetching} className="flex flex-col gap-5">
            {data.items.map((paper, index) => (
              <li key={paper.practiceId}>
                <PaperCard paper={paper} number={index < 9 ? index + 1 : null} />
              </li>
            ))}
          </ul>
          <Pager page={data.page} pageSize={data.pageSize} totalItems={data.totalItems} onChange={turnTo} />
        </>
      ) : null}
      <PageKeys
        keys={[
          ["/", t.keys.search],
          ["N P", t.keys.pages],
        ]}
        navigation={numbered ? [["1–9", t.keys.openPaper]] : []}
      />
    </section>
  );
}

/**
 * One paper, one stop: the whole card opens the paper, where its actions are.
 * The link is named by the paper and described by its facts, so one press of
 * ↓ says everything about it; the number in front is the key that opens it.
 */
function PaperCard({ paper, number }: { paper: PracticePaper; number: number | null }) {
  const headingId = `practice-paper-${paper.practiceId}`;
  const factsId = `${headingId}-facts`;
  const subject = subjectLine(paper);
  return (
    <article
      aria-labelledby={headingId}
      className={cn(
        "relative flex items-start gap-5 rounded-lg border-4 border-foreground bg-card p-6 hover:bg-muted",
        "has-[a:focus-visible]:outline-4 has-[a:focus-visible]:outline-offset-4 has-[a:focus-visible]:outline-ring",
      )}
    >
      {number !== null ? <KeyBadge value={number} /> : null}
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <h3 id={headingId} className="text-2xl font-extrabold tracking-tight break-words">
          <Link
            to={practicePaths.paper(paper.practiceId)}
            aria-describedby={factsId}
            // Stretched over the card: the card is the target, and it carries the focus ring.
            className="underline decoration-primary decoration-4 underline-offset-4 outline-none after:absolute after:inset-0"
            {...shortcut(number)}
          >
            {paper.name.trim() || t.untitledPaper}
          </Link>
        </h3>
        <div id={factsId} className="flex flex-col gap-3">
          {paper.activeAttemptId ? (
            <p>
              <StatusTag tone="attention">{t.inProgress}</StatusTag>
            </p>
          ) : null}
          {subject ? <p className="font-bold">{subject}</p> : null}
          <PaperFacts paper={paper} />
        </div>
      </div>
    </article>
  );
}
