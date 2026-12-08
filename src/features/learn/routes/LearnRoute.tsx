import { PageKeys } from "@/lib/a11y/PageKeys";
import { KeyBadge, shortcut, useNumberedItems, usePageShortcuts } from "@/lib/a11y/pageShortcuts";
import { ReadingSelect } from "@/components/ReadingSelect";
import { useId, useMemo, useState, useRef } from "react";
import { ArrowRight, BookOpen } from "lucide-react";
import { Link } from "react-router";
import { CurriculumLookupFailure } from "@/api/learningAssistant";
import { describeError } from "@/app/providers";
import { useLearnLibrary, type LibraryMaterial, type LibrarySubject } from "@/features/learn/api/useLearnLibrary";
import { getAllProgress, getLastOpened, type MaterialProgress } from "@/features/learn/learnProgress";
import { FIELD } from "@/features/learn/ui";
import { foldText } from "@/lib/foldText";
import { useDebouncedValue } from "@/lib/useDebouncedSearch";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { vi } from "@/shared/strings/vi";

const matches = (entry: LibraryMaterial, subject: LibrarySubject, words: string) =>
  foldText([entry.material.title, entry.topicName, subject.name].filter(Boolean).join(" ")).includes(words);

/**
 * The Learn library: every material a lecturer published, grouped by subject.
 *
 * Each material is one large link whose text says everything about it (title,
 * topic, length, how far the student got), so a screen reader hears it in one
 * stop and a magnified screen shows it without sideways scrolling.
 */
export function LearnRoute() {
  const t = vi.learn;
  useRouteAnnouncer(t.pageTitle, t.title);
  const searchBox = useRef<HTMLInputElement>(null);
  usePageShortcuts({ "/": () => searchBox.current?.focus() });
  const numbered = useNumberedItems();
  const library = useLearnLibrary();
  const [subjectId, setSubjectId] = useState("all");
  const [search, setSearch] = useState("");
  // The list, and the count a screen reader hears, change once the typing pauses, not on every key.
  const keyword = useDebouncedValue(search.trim());
  // Read once: progress only changes inside a material.
  const [progress] = useState(getAllProgress);
  const [last] = useState(getLastOpened);
  const ids = { subject: useId(), search: useId(), hint: useId() };

  const subjects = library.subjects;
  const total = useMemo(() => subjects?.reduce((sum, subject) => sum + subject.materials.length, 0) ?? 0, [subjects]);
  const shown = useMemo(() => {
    const words = foldText(keyword);
    return (subjects ?? [])
      .filter((subject) => subjectId === "all" || subject.subjectId === subjectId)
      .map((subject) => ({
        ...subject,
        materials: words ? subject.materials.filter((entry) => matches(entry, subject, words)) : subject.materials,
      }))
      .filter((subject) => subject.materials.length > 0);
  }, [subjects, subjectId, keyword]);
  const found = shown.reduce((sum, subject) => sum + subject.materials.length, 0);

  const lastStillListed =
    last &&
    subjects?.some((subject) => subject.materials.some((entry) => entry.material.materialId === last.materialId));

  return (
    <div className="flex flex-col gap-8 text-lg">
      <header className="flex flex-col gap-3 border-b-4 border-foreground pb-6">
        <h1 tabIndex={-1} className="text-5xl font-extrabold tracking-tight md:text-7xl">
          {t.title}
        </h1>
        <p className="max-w-prose text-xl">{t.intro}</p>
      </header>

      {library.isPending ? <p role="status">{t.loading}</p> : null}
      {library.error ? (
        <div role="alert" className="flex flex-col items-start gap-4 rounded-lg border-4 border-destructive p-5">
          <p className="text-xl font-bold text-destructive">{t.loadError}</p>
          <p>
            {library.error instanceof CurriculumLookupFailure
              ? [t.loadErrorStep[library.error.step], library.error.reason && `(${library.error.reason})`]
                  .filter(Boolean)
                  .join(" ")
              : describeError(library.error)}
          </p>
          <button
            type="button"
            onClick={() => void library.refetch()}
            className="inline-flex min-h-14 items-center rounded-md border-4 border-foreground px-6 text-xl font-extrabold underline-offset-4 hover:underline"
          >
            {vi.common.retry}
          </button>
        </div>
      ) : null}

      {library.noCurriculum && !library.error ? (
        <div className="flex max-w-prose flex-col gap-3 rounded-lg border-2 border-border bg-muted p-6 text-xl">
          <p className="font-semibold">{t.noCurriculum}</p>
          <p>{t.noCurriculumHint}</p>
        </div>
      ) : null}

      {subjects && !library.error && !library.noCurriculum ? (
        total === 0 ? (
          <p className="rounded-lg border-2 border-border bg-muted p-6 text-xl font-semibold">{t.empty}</p>
        ) : (
          <>
            {last && lastStillListed ? (
              <section aria-labelledby="learn-continue" className="flex flex-col gap-3">
                <h2 id="learn-continue" className="text-3xl font-extrabold tracking-tight">
                  {t.continueTitle}
                </h2>
                <Link
                  to={`/learn/${last.materialId}`}
                  className="flex min-h-20 items-center justify-between gap-4 rounded-lg border-4 border-foreground bg-primary p-5 text-2xl font-extrabold text-primary-foreground underline-offset-4 hover:underline focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-ring"
                >
                  <span>{t.continueLink(last.title, last.page, last.pages)}</span>
                  <ArrowRight aria-hidden className="size-8 shrink-0" />
                </Link>
              </section>
            ) : null}

            <section
              aria-label={t.filtersLabel}
              className="flex flex-col gap-5 rounded-lg border-2 border-border bg-muted p-6"
            >
              <div className="flex flex-col gap-2">
                <label htmlFor={ids.subject} className="text-xl font-bold">
                  {t.subjectLabel}
                </label>
                <ReadingSelect
                  id={ids.subject}
                  label={t.subjectLabel}
                  value={subjectId}
                  onChange={setSubjectId}
                  fieldClassName={FIELD}
                  options={[
                    { value: "all", label: t.allSubjects(total) },
                    ...subjects.map((subject: LibrarySubject) => ({
                      value: subject.subjectId,
                      label: t.subjectOption(subject.name, subject.materials.length),
                    })),
                  ]}
                />
              </div>
              <div className="flex flex-col gap-2">
                <label htmlFor={ids.search} className="text-xl font-bold">
                  {t.searchLabel}
                </label>
                <input
                  id={ids.search}
                  ref={searchBox}
                  aria-keyshortcuts="/"
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  aria-describedby={ids.hint}
                  autoComplete="off"
                  className={FIELD}
                />
                <p id={ids.hint}>{t.searchHint}</p>
              </div>
              <p role="status" className="text-xl font-bold">
                {t.resultCount(found)}
              </p>
            </section>

            {found === 0 ? (
              <p className="rounded-lg border-2 border-border bg-muted p-6 text-xl font-semibold">{t.noMatch}</p>
            ) : (
              // One column, subject after subject: the order on screen is the order ↓ travels.
              // The first nine materials carry the number key that opens them.
              <div className="flex flex-col gap-8">
                {shown.map((subject, subjectIndex) => (
                  <section
                    key={subject.subjectId}
                    aria-labelledby={`learn-subject-${subject.subjectId}`}
                    className="flex min-w-0 flex-col gap-4"
                  >
                    <h2
                      id={`learn-subject-${subject.subjectId}`}
                      className="text-2xl font-extrabold tracking-tight break-words"
                    >
                      {subject.name}
                    </h2>
                    <ul className="flex flex-col gap-4">
                      {subject.materials.map((entry, index) => {
                        const place =
                          shown.slice(0, subjectIndex).reduce((sum, earlier) => sum + earlier.materials.length, 0) +
                          index;
                        return (
                          <li key={entry.material.materialId}>
                            <MaterialLink
                              entry={entry}
                              progress={progress[entry.material.materialId]}
                              number={place < 9 ? place + 1 : null}
                            />
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </>
        )
      ) : null}
      <PageKeys keys={[["/", vi.app.keys.search]]} navigation={numbered ? [["1–9", vi.app.keys.chooseItem]] : []} />
    </div>
  );
}

function progressText(progress: MaterialProgress | undefined) {
  const t = vi.learn;
  if (!progress) return t.notStarted;
  if (progress.pages > 0 && progress.done.length >= progress.pages) return t.progressFinished;
  return t.progressAt(progress.page, progress.pages);
}

function MaterialLink({
  entry,
  progress,
  number,
}: {
  entry: LibraryMaterial;
  progress: MaterialProgress | undefined;
  number: number | null;
}) {
  const t = vi.learn;
  const { material, topicName } = entry;
  const pages = material.pageCount ?? 0;
  return (
    <Link
      to={`/learn/${material.materialId}`}
      className="group flex h-full min-h-28 gap-4 rounded-lg border-4 border-foreground bg-card p-5 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-ring"
      {...shortcut(number)}
    >
      {number !== null ? <KeyBadge value={number} /> : <BookOpen aria-hidden className="mt-1 size-8 shrink-0" />}
      {/* One sentence per line; the full stops keep a screen reader from running them together. */}
      <span className="flex min-w-0 flex-col gap-1">
        <span className="text-2xl font-extrabold break-words decoration-primary decoration-4 underline-offset-4 group-hover:underline">
          {material.title}
          <span className="sr-only">.</span>
        </span>
        {topicName ? (
          <span>
            {t.topic(topicName)}
            <span className="sr-only">.</span>
          </span>
        ) : null}
        <span>
          {pages > 0 ? t.typeAndPages(material.materialType, t.pagesCount(pages)) : material.materialType}
          <span className="sr-only">.</span>
        </span>
        <span className="font-bold">{progressText(progress)}</span>
      </span>
    </Link>
  );
}
