import { useId, useMemo, useState } from "react";
import { ArrowRight, BookOpen } from "lucide-react";
import { Link } from "react-router";
import { CurriculumLookupFailure } from "@/api/learningAssistant";
import { describeError } from "@/app/providers";
import { useLearnLibrary, type LibraryMaterial, type LibrarySubject } from "@/features/learn/api/useLearnLibrary";
import { getAllProgress, getLastOpened, type MaterialProgress } from "@/features/learn/learnProgress";
import { FIELD } from "@/features/learn/ui";
import { foldText } from "@/lib/foldText";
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
  const library = useLearnLibrary();
  const [subjectId, setSubjectId] = useState("all");
  const [search, setSearch] = useState("");
  // Read once: progress only changes inside a material.
  const [progress] = useState(getAllProgress);
  const [last] = useState(getLastOpened);
  const ids = { subject: useId(), search: useId(), hint: useId() };

  const subjects = library.subjects;
  const total = useMemo(() => subjects?.reduce((sum, subject) => sum + subject.materials.length, 0) ?? 0, [subjects]);
  const shown = useMemo(() => {
    const words = foldText(search.trim());
    return (subjects ?? [])
      .filter((subject) => subjectId === "all" || subject.subjectId === subjectId)
      .map((subject) => ({
        ...subject,
        materials: words ? subject.materials.filter((entry) => matches(entry, subject, words)) : subject.materials,
      }))
      .filter((subject) => subject.materials.length > 0);
  }, [subjects, subjectId, search]);
  const found = shown.reduce((sum, subject) => sum + subject.materials.length, 0);

  const lastStillListed =
    last && subjects?.some((subject) => subject.materials.some((entry) => entry.material.materialId === last.materialId));

  return (
    <div className="flex flex-col gap-8 text-lg">
      <header className="flex flex-col gap-3 border-b-4 border-foreground pb-6">
        <h1 tabIndex={-1} className="text-5xl font-extrabold tracking-tight">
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
        <div className="flex max-w-prose flex-col gap-3 rounded-lg border-4 border-foreground p-6 text-xl">
          <p className="font-semibold">{t.noCurriculum}</p>
          <p>{t.noCurriculumHint}</p>
        </div>
      ) : null}

      {subjects && !library.error && !library.noCurriculum ? (
        total === 0 ? (
          <p className="rounded-lg border-4 border-foreground p-6 text-xl font-semibold">{t.empty}</p>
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

            <section aria-label={t.filtersLabel} className="grid gap-5 rounded-lg border-4 border-foreground bg-card p-6 lg:grid-cols-2">
              <div className="flex flex-col gap-2">
                <label htmlFor={ids.subject} className="text-xl font-bold">
                  {t.subjectLabel}
                </label>
                <select
                  id={ids.subject}
                  value={subjectId}
                  onChange={(event) => setSubjectId(event.target.value)}
                  className={FIELD}
                >
                  <option value="all">{t.allSubjects(total)}</option>
                  {subjects.map((subject: LibrarySubject) => (
                    <option key={subject.subjectId} value={subject.subjectId}>
                      {t.subjectOption(subject.name, subject.materials.length)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-2">
                <label htmlFor={ids.search} className="text-xl font-bold">
                  {t.searchLabel}
                </label>
                <input
                  id={ids.search}
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  aria-describedby={ids.hint}
                  autoComplete="off"
                  className={FIELD}
                />
                <p id={ids.hint}>{t.searchHint}</p>
              </div>
              <p role="status" className="text-xl font-bold lg:col-span-2">
                {t.resultCount(found)}
              </p>
            </section>

            {found === 0 ? (
              <p className="rounded-lg border-4 border-foreground p-6 text-xl font-semibold">{t.noMatch}</p>
            ) : (
              // Subjects sit side by side on a wide screen: most have only a few materials.
              <div className="grid items-start gap-x-6 gap-y-8 md:grid-cols-2 xl:grid-cols-3">
                {shown.map((subject) => (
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
                      {subject.materials.map((entry) => (
                        <li key={entry.material.materialId}>
                          <MaterialLink entry={entry} progress={progress[entry.material.materialId]} />
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </>
        )
      ) : null}
    </div>
  );
}

function progressText(progress: MaterialProgress | undefined) {
  const t = vi.learn;
  if (!progress) return t.notStarted;
  if (progress.pages > 0 && progress.done.length >= progress.pages) return t.progressFinished;
  return t.progressAt(progress.page, progress.pages);
}

function MaterialLink({ entry, progress }: { entry: LibraryMaterial; progress: MaterialProgress | undefined }) {
  const t = vi.learn;
  const { material, topicName } = entry;
  const pages = material.pageCount ?? 0;
  return (
    <Link
      to={`/learn/${material.materialId}`}
      className="group flex h-full min-h-28 gap-4 rounded-lg border-4 border-foreground bg-card p-5 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-ring"
    >
      <BookOpen aria-hidden className="mt-1 size-8 shrink-0" />
      {/* One sentence per line; the full stops keep a screen reader from running them together. */}
      <span className="flex min-w-0 flex-col gap-1">
        <span className="text-2xl font-extrabold break-words underline-offset-4 group-hover:underline">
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
