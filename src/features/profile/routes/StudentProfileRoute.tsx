import { PageKeys } from "@/lib/a11y/PageKeys";
import { KeyBadge, shortcut, useNumberedItems, usePageShortcuts } from "@/lib/a11y/pageShortcuts";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BookOpen, GraduationCap, KeyRound, Settings, ShieldCheck, UserRound } from "lucide-react";
import { Link } from "react-router";
import { getAccountPhoto } from "@/api/accountPhotos";
import { getCurriculumSubjects } from "@/api/admin";
import { getSubjects } from "@/api/catalog";
import { getCurriculumName, getMajorName, getMyAccount, getStudentProfile } from "@/api/studentProfile";
import { describeError } from "@/app/providers";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { localDateFormat } from "@/shared/strings/catalog";
import { vi } from "@/shared/strings/vi";
import { cn } from "@/shared/ui/cn";

const SECTION = "flex flex-col gap-5 rounded-lg border-2 border-border bg-muted p-6";
const BUTTON =
  "inline-flex min-h-14 w-fit items-center gap-3 rounded-md border-4 border-foreground px-6 text-xl font-extrabold underline-offset-4 hover:underline focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-ring";

const birthday = localDateFormat({ day: "numeric", month: "long", year: "numeric" });
/** A date of birth is a calendar day: read at noon, so no time zone moves it to the day before. */
function formatDay(value: string | null | undefined) {
  if (!value) return null;
  const day = new Date(`${value.slice(0, 10)}T12:00:00`);
  return Number.isFinite(day.getTime()) ? birthday.format(day) : value;
}

/** A known value in words; an unknown one as the Backend spells it, split into words. */
const label = (labels: Record<string, string>, value: string | null | undefined) =>
  value ? (labels[value] ?? value.replace(/([a-z])([A-Z])/g, "$1 $2")) : null;

const named = (name: string | null | undefined, code: string | null | undefined) =>
  name && code ? vi.profile.codeAndName(name, code) : (name ?? code ?? null);

const silent = { retry: false, meta: { silent: true } } as const;

/**
 * The student's own details: who they are, what they study and their account.
 *
 * Every detail is a term and its value in a description list, so a screen
 * reader says "Student code, SE180001" in one stop, and the page reflows to a
 * single column at any text size. Nothing here can be edited: the university
 * keeps these records, and the page says so.
 */
/** An action on its own line, full width, text on the left. */
const ROW = "w-full justify-start";

export function StudentProfileRoute() {
  const t = vi.profile;
  useRouteAnnouncer(t.pageTitle, t.title);
  usePageShortcuts();
  const numbered = useNumberedItems();

  const account = useQuery({ queryKey: ["profile", "account"], queryFn: getMyAccount, ...silent });
  const userId = account.data?.userId;
  const profile = useQuery({
    queryKey: ["profile", "student", userId],
    queryFn: () => getStudentProfile(userId!),
    enabled: Boolean(userId),
    ...silent,
  });
  const majorId = profile.data?.majorId;
  const curriculumId = profile.data?.curriculumId;
  const major = useQuery({
    queryKey: ["profile", "major", majorId],
    queryFn: () => getMajorName(majorId!),
    enabled: Boolean(majorId),
    ...silent,
  });
  const curriculum = useQuery({
    queryKey: ["profile", "curriculum", curriculumId],
    queryFn: () => getCurriculumName(curriculumId!),
    enabled: Boolean(curriculumId),
    ...silent,
  });
  const subjects = useQuery({
    queryKey: ["profile", "subjects", curriculumId],
    queryFn: async () => {
      const [inCurriculum, catalogue] = await Promise.all([getCurriculumSubjects(curriculumId!), getSubjects()]);
      const names = new Map(catalogue.items.map((subject) => [subject.subjectId, subject]));
      return inCurriculum.subjectIds
        .map((subjectId) => names.get(subjectId))
        .filter((subject) => subject !== undefined)
        .map((subject) => ({ id: subject.subjectId, name: named(subject.subjectNameEn, subject.subjectCode)! }))
        .sort((a, b) => a.name.localeCompare(b.name));
    },
    enabled: Boolean(curriculumId),
    ...silent,
  });
  const photo = useQuery({
    queryKey: ["profile", "photo", userId],
    queryFn: () => getAccountPhoto({ userId: userId!, role: "Student" }),
    enabled: Boolean(userId && profile.data?.hasPhoto),
    ...silent,
  });

  const retry = () => {
    void account.refetch();
    if (userId) void profile.refetch();
    if (majorId) void major.refetch();
    if (curriculumId) {
      void curriculum.refetch();
      void subjects.refetch();
    }
  };
  const someFailed = [profile, major, curriculum, subjects, photo].some((query) => query.isError);

  return (
    <div className="flex flex-col gap-8 text-lg">
      <header className="flex flex-col gap-3 border-b-4 border-foreground pb-6">
        <h1 tabIndex={-1} className="text-5xl font-extrabold tracking-tight md:text-7xl">
          {t.title}
        </h1>
        <p className="max-w-prose text-xl">{t.intro}</p>
      </header>

      {account.isPending ? <p role="status">{t.loading}</p> : null}
      {account.isError ? (
        <div role="alert" className="flex flex-col items-start gap-4 rounded-lg border-4 border-destructive p-5">
          <p className="text-xl font-bold text-destructive">{t.loadError}</p>
          <p>{describeError(account.error)}</p>
          <button type="button" onClick={retry} className={BUTTON}>
            {t.retry}
          </button>
        </div>
      ) : null}

      {account.data ? (
        <>
          {someFailed ? (
            <div role="alert" className="flex flex-col items-start gap-4 rounded-lg border-4 border-destructive p-5">
              <p className="text-xl font-bold">{t.partError}</p>
              <button type="button" onClick={retry} className={BUTTON}>
                {t.retry}
              </button>
            </div>
          ) : null}

          {/* One column, in reading order: who, personal details, studies, account. */}
          <div className="flex flex-col gap-6">
            {/* Who: the photo and the name a student is known by. */}
            <section aria-labelledby="profile-name" className={cn(SECTION, "items-center text-center")}>
              <div className="flex size-44 items-center justify-center overflow-hidden rounded-lg border-4 border-foreground bg-muted">
                {photo.data?.url ? (
                  <img src={photo.data.url} alt={t.photoAlt} className="size-full object-cover" />
                ) : (
                  <UserRound aria-hidden className="size-24" />
                )}
              </div>
              {photo.data?.url ? null : <p>{t.noPhoto}</p>}
              <h2 id="profile-name" className="text-3xl font-extrabold tracking-tight break-words">
                {account.data.fullName ?? t.notProvided}
              </h2>
              {account.data.userCode ? <p className="text-2xl font-bold">{account.data.userCode}</p> : null}
            </section>

            <div className="flex min-w-0 flex-col gap-6">
              <Section id="profile-personal" title={t.personalTitle} icon={<UserRound aria-hidden className="size-8" />}>
                <Details>
                  <Detail term={t.fullName}>{account.data.fullName}</Detail>
                  <Detail term={t.studentCode}>{account.data.userCode}</Detail>
                  <Detail term={t.email}>{account.data.email}</Detail>
                  <Detail term={t.phone}>{account.data.phone}</Detail>
                  <Detail term={t.dateOfBirth}>{formatDay(account.data.dateOfBirth)}</Detail>
                  <Detail term={t.gender}>{label(t.genders, account.data.gender)}</Detail>
                </Details>
              </Section>

              <Section id="profile-studies" title={t.studiesTitle} icon={<GraduationCap aria-hidden className="size-8" />}>
                <Details>
                  <Detail term={t.university}>
                    {named(account.data.university?.name, account.data.university?.code)}
                  </Detail>
                  <Detail term={t.major} loading={profile.isPending || (Boolean(majorId) && major.isPending)}>
                    {named(major.data?.majorName, major.data?.majorCode)}
                  </Detail>
                  <Detail
                    term={t.curriculum}
                    loading={profile.isPending || (Boolean(curriculumId) && curriculum.isPending)}
                  >
                    {named(curriculum.data?.curriculumName, curriculum.data?.curriculumCode)}
                  </Detail>
                  <Detail term={t.intakeYear} loading={profile.isPending}>
                    {profile.data?.intakeYear ? String(profile.data.intakeYear) : null}
                  </Detail>
                  <Detail term={t.enrollmentStatus} loading={profile.isPending}>
                    {label(t.enrollmentStatuses, profile.data?.enrollmentStatus)}
                  </Detail>
                </Details>

                <div className="flex flex-col gap-3 border-t-2 border-border pt-5">
                  <h3 className="text-2xl font-extrabold tracking-tight">{t.subjectsTitle}</h3>
                  {profile.data && !curriculumId ? (
                    <p>{t.noCurriculum}</p>
                  ) : subjects.isPending ? (
                    <p>{t.loadingValue}</p>
                  ) : subjects.data?.length ? (
                    <>
                      <p className="font-bold">{t.subjectsCount(subjects.data.length)}</p>
                      <ul className="flex flex-col gap-2">
                        {subjects.data.map((subject) => (
                          <li key={subject.id} className="flex items-start gap-3 rounded-md border-2 border-border p-3">
                            <BookOpen aria-hidden className="mt-1 size-6 shrink-0" />
                            <span className="break-words">{subject.name}</span>
                          </li>
                        ))}
                      </ul>
                      <Link to="/learn" className={cn(BUTTON, ROW)} {...shortcut(1)}>
                        <KeyBadge value={1} />
                        {t.openLearn}
                        <ArrowRight aria-hidden className="size-6" />
                      </Link>
                    </>
                  ) : subjects.data ? (
                    <p>{t.subjectsEmpty}</p>
                  ) : null}
                </div>
              </Section>

              <Section id="profile-account" title={t.accountTitle} icon={<ShieldCheck aria-hidden className="size-8" />}>
                <Details>
                  <Detail term={t.accountStatus}>{label(t.accountStatuses, account.data.status)}</Detail>
                  <Detail term={t.googleLinked}>
                    {account.data.googleLinked == null ? null : account.data.googleLinked ? t.googleYes : t.googleNo}
                  </Detail>
                </Details>
                <Link to="/profile/password" className={cn(BUTTON, ROW)} {...shortcut(2)}>
                  <KeyBadge value={2} />
                  <KeyRound aria-hidden className="size-6" />
                  {vi.changePassword.link}
                </Link>
                <Link to="/settings/accessibility" className={cn(BUTTON, ROW)} {...shortcut(3)}>
                  <KeyBadge value={3} />
                  <Settings aria-hidden className="size-6" />
                  {t.accessibilityLink}
                </Link>
              </Section>
            </div>
          </div>
        </>
      ) : null}
      <PageKeys keys={[]} navigation={numbered ? [["1–9", vi.app.keys.chooseItem]] : []} />
    </div>
  );
}

function Section({ id, title, icon, children }: { id: string; title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className={SECTION}>
      <h2 id={id} className="flex items-center gap-3 text-3xl font-extrabold tracking-tight">
        {icon}
        {title}
      </h2>
      {children}
    </section>
  );
}

function Details({ children }: { children: ReactNode }) {
  return <dl className="flex flex-col gap-5">{children}</dl>;
}

function Detail({ term, loading = false, children }: { term: string; loading?: boolean; children: ReactNode }) {
  const t = vi.profile;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="font-bold text-muted-foreground">{term}</dt>
      <dd className="text-xl font-semibold break-words">
        {children || <span className="font-normal">{loading ? t.loadingValue : t.notProvided}</span>}
      </dd>
    </div>
  );
}
