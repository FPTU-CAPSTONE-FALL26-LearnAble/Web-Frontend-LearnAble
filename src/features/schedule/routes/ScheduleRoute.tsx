import { useEffect } from "react";
import {
  Armchair,
  ChevronRight,
  DoorOpen,
  LogIn,
  PencilLine,
  type LucideIcon,
} from "lucide-react";
import type { MyExamSchedule } from "@/api/exams";
import { announce } from "@/shared/a11y/announcer";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { vi } from "@/shared/strings/vi";
import { cn } from "@/shared/ui/cn";
import { useMyExamSchedules } from "@/features/schedule/api/useMyExamSchedules";
import { ScheduleStatus } from "@/features/schedule/components/ScheduleStatus";
import {
  examMinutes,
  examWhen,
  formatExamDate,
  formatExamTime,
  groupSchedules,
  type ExamWhen,
} from "@/features/schedule/scheduleView";

const t = vi.schedule;

/** The large outlined button of the Results page. */
const scheduleButton =
  "inline-flex min-h-14 w-fit items-center justify-center rounded-md border-4 border-foreground px-6 text-xl font-extrabold underline-offset-4 hover:underline";

const whenText = (when: ExamWhen) =>
  when.kind === "days" ? t.when.days(when.days) : t.when[when.kind];

type Size = "next" | "later";

/**
 * One fact as a row: an icon, a short label, then the value in large type.
 * Rows run top to bottom in the order the student needs them on the day.
 */
function Fact({
  icon: Icon,
  label,
  size,
  hint,
  children,
}: {
  icon: LucideIcon;
  label: string;
  size: Size;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-1",
        // The next exam's rows are divided by rules; later exams sit in a two-column grid.
        size === "next" &&
          "border-t-2 border-foreground py-4 first:border-t-0 first:pt-0 last:pb-0",
      )}
    >
      <dt className="flex items-center gap-3 text-lg font-extrabold tracking-wide uppercase">
        <Icon
          aria-hidden
          className={cn("shrink-0", size === "next" ? "size-8" : "size-7")}
          strokeWidth={2.25}
        />
        {label}
      </dt>
      <dd
        className={cn(
          "flex min-w-0 flex-col gap-1",
          size === "next" ? "ps-11" : "ps-10",
        )}
      >
        <span
          className={cn(
            "font-extrabold tabular-nums break-words",
            size === "next" ? "text-4xl" : "text-2xl",
          )}
        >
          {children}
        </span>
        {hint ? <span className="text-lg">{hint}</span> : null}
      </dd>
    </div>
  );
}

/**
 * An upcoming exam, written to be understood at a glance: its name, then when
 * it is in plain words ("Tomorrow") before the full date, then check-in, exam
 * time, room and seat as large labelled rows. The next exam is the biggest
 * thing on the page.
 */
function UpcomingCard({
  item,
  isNext,
}: {
  item: MyExamSchedule;
  isNext: boolean;
}) {
  const { schedule, seatCode } = item;
  const headingId = `exam-${schedule.examScheduleId}`;
  const when = examWhen(schedule.startsAt, schedule.endsAt);
  const size: Size = isNext ? "next" : "later";
  const range = (start: string, end: string) =>
    t.timeRange(formatExamTime(start), formatExamTime(end));
  const cancelled = schedule.status === "Cancelled";
  return (
    <article
      aria-labelledby={headingId}
      className={cn(
        "flex flex-col gap-5 rounded-lg border-4 border-foreground bg-card text-card-foreground",
        isNext ? "p-6 sm:p-8" : "p-6",
      )}
    >
      <div className="flex flex-wrap items-center gap-3">
        {isNext ? (
          <span className="rounded-md bg-foreground px-3 py-1 text-base font-extrabold tracking-wide text-background uppercase">
            {t.nextExam}
          </span>
        ) : null}
        <p>
          <span className="sr-only">{t.statusLabel}: </span>
          <ScheduleStatus status={schedule.status} />
        </p>
      </div>

      <h3
        id={headingId}
        className={cn(
          "font-extrabold tracking-tight break-words",
          isNext ? "text-4xl sm:text-5xl" : "text-3xl",
        )}
      >
        {schedule.examName?.trim() || t.untitledExam}
      </h3>

      <p className="flex flex-col gap-1">
        {when && !cancelled ? (
          <span
            className={cn(
              "font-extrabold uppercase",
              isNext ? "text-3xl" : "text-2xl",
            )}
          >
            {whenText(when)}
          </span>
        ) : null}
        <time dateTime={schedule.startsAt} className="text-2xl font-bold">
          {formatExamDate(schedule.startsAt)}
        </time>
      </p>

      {cancelled ? (
        <p className="rounded-lg border-4 border-foreground p-5 text-2xl font-extrabold">
          {t.cancelledNote}
        </p>
      ) : (
        <dl
          className={cn(
            isNext
              ? "flex flex-col rounded-lg border-2 border-foreground p-5"
              : "grid gap-5 sm:grid-cols-2",
          )}
        >
          <Fact
            icon={LogIn}
            label={t.checkIn}
            size={size}
            hint={isNext ? t.checkInHint : undefined}
          >
            {range(schedule.entryOpensAt, schedule.entryClosesAt)}
          </Fact>
          <Fact
            icon={PencilLine}
            label={t.examLabel}
            size={size}
            hint={t.duration(examMinutes(schedule.startsAt, schedule.endsAt))}
          >
            {range(schedule.startsAt, schedule.endsAt)}
          </Fact>
          <Fact icon={DoorOpen} label={t.room} size={size}>
            {schedule.roomName?.trim() || t.roomPending}
          </Fact>
          <Fact icon={Armchair} label={t.seat} size={size}>
            {seatCode?.trim() || t.seatPending}
          </Fact>
        </dl>
      )}
    </article>
  );
}

/** A finished exam: only what a student looks back for. */
function PastCard({ item }: { item: MyExamSchedule }) {
  const { schedule } = item;
  const headingId = `exam-${schedule.examScheduleId}`;
  return (
    <article
      aria-labelledby={headingId}
      className="flex flex-col gap-3 rounded-lg border-2 border-foreground bg-card p-5 text-card-foreground"
    >
      <h3
        id={headingId}
        className="text-2xl font-extrabold tracking-tight break-words"
      >
        {schedule.examName?.trim() || t.untitledExam}
      </h3>
      <p className="text-xl font-bold">
        <time dateTime={schedule.startsAt}>
          {formatExamDate(schedule.startsAt)}
        </time>
        {", "}
        <span className="tabular-nums">
          {t.timeRange(
            formatExamTime(schedule.startsAt),
            formatExamTime(schedule.endsAt),
          )}
        </span>
      </p>
      <p>
        <span className="sr-only">{t.statusLabel}: </span>
        <ScheduleStatus status={schedule.status} />
      </p>
    </article>
  );
}

/** FFCB-106 — the student's published exam schedule: when, where, and which seat. */
export function ScheduleRoute() {
  useRouteAnnouncer(t.pageTitle, t.title);
  const query = useMyExamSchedules();
  const groups = query.data ? groupSchedules(query.data) : null;
  const upcomingCount = groups?.upcoming.length;
  const pastCount = groups?.past.length;
  const hasExams = !!groups && groups.upcoming.length + groups.past.length > 0;

  useEffect(() => {
    if (upcomingCount === undefined || pastCount === undefined) return;
    announce(t.announceLoaded(upcomingCount, pastCount));
  }, [upcomingCount, pastCount]);

  const [next, ...later] = groups?.upcoming ?? [];

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-10 text-lg">
      <header className="flex flex-col gap-3 border-b-4 border-foreground pb-6">
        <h1 tabIndex={-1} className="text-5xl font-extrabold tracking-tight">
          {t.title}
        </h1>
        <p className="max-w-prose text-xl">{t.intro}</p>
      </header>

      {query.isPending ? <p role="status">{t.loading}</p> : null}

      {query.isError ? (
        <div
          role="alert"
          className="flex flex-col items-start gap-4 rounded-lg border-4 border-destructive p-5"
        >
          <p className="font-bold text-destructive">{t.loadError}</p>
          <button
            type="button"
            onClick={() => void query.refetch()}
            className={scheduleButton}
          >
            {vi.common.retry}
          </button>
        </div>
      ) : null}

      {groups && !hasExams ? (
        <div className="flex flex-col gap-2 rounded-lg border-4 border-foreground p-6">
          <h2 className="text-3xl font-extrabold tracking-tight">{t.empty}</h2>
          <p className="text-xl">{t.emptyHint}</p>
        </div>
      ) : null}

      {groups && hasExams ? (
        <>
          <section
            aria-labelledby="schedule-upcoming"
            className="flex flex-col gap-5"
          >
            <div className="flex flex-col gap-1">
              <h2
                id="schedule-upcoming"
                className="text-3xl font-extrabold tracking-tight"
              >
                {t.upcoming}
              </h2>
              <p className="text-xl font-bold">
                {next ? t.upcomingCount(groups.upcoming.length) : t.noUpcoming}
              </p>
            </div>
            {next ? <UpcomingCard item={next} isNext /> : null}
            {later.length ? (
              <ul aria-label={t.laterExams} className="flex flex-col gap-5">
                {later.map((item) => (
                  <li key={item.schedule.examScheduleId}>
                    <UpcomingCard item={item} isNext={false} />
                  </li>
                ))}
              </ul>
            ) : null}
          </section>

          {groups.past.length ? (
            <section
              aria-labelledby="schedule-past"
              className="flex flex-col gap-4"
            >
              <h2
                id="schedule-past"
                className="text-3xl font-extrabold tracking-tight"
              >
                {t.past}
              </h2>
              {/* Folded away: the page is about what is coming, not what is done. */}
              <details className="group flex flex-col gap-4">
                <summary
                  className={cn(
                    scheduleButton,
                    "cursor-pointer list-none gap-2 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-ring [&::-webkit-details-marker]:hidden",
                  )}
                >
                  <ChevronRight
                    aria-hidden
                    className="size-6 transition-transform group-open:rotate-90 motion-reduce:transition-none"
                    strokeWidth={3}
                  />
                  {t.showPast(groups.past.length)}
                </summary>
                <ul className="mt-4 flex flex-col gap-4">
                  {groups.past.map((item) => (
                    <li key={item.schedule.examScheduleId}>
                      <PastCard item={item} />
                    </li>
                  ))}
                </ul>
              </details>
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
