import { PageKeys } from "@/lib/a11y/PageKeys";
import { KeyBadge, shortcut, useNumberedItems, usePageShortcuts } from "@/lib/a11y/pageShortcuts";
import { localDateFormat } from "@/shared/strings/catalog";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, CalendarDays, CheckCheck, Mail, MailOpen, type LucideIcon } from "lucide-react";
import { Link } from "react-router";
import type { z } from "zod";
import {
  getMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type inboxNotificationSchema,
} from "@/api/notifications";
import { isStudentPath } from "@/features/auth/roleRouting";
import { announce } from "@/shared/a11y/announcer";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { StatusTag, type StatusTone } from "@/features/shared/StatusTag";
import { vi } from "@/shared/strings/vi";

type InboxItem = z.infer<typeof inboxNotificationSchema>;

const t = vi.notifications;
const receivedFormat = localDateFormat({
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export const isScheduleNotification = (item: InboxItem) =>
  item.notificationType === "ExamSchedulePublished" ||
  /ExamSchedule/i.test(item.relatedEntityType ?? "");

/**
 * Where a student's notification leads. The Backend links a published schedule
 * to `/exam-schedules/{id}`, a path this app does not have, so it always opens
 * the student's schedule page. Any other link is followed only when it is a
 * page a student can open.
 */
export function studentNotificationTarget(item: InboxItem): string | null {
  if (isScheduleNotification(item)) return "/schedule";
  return item.actionUrl && isStudentPath(item.actionUrl) ? item.actionUrl : null;
}

/** The same large outlined button as the Results page. */
const resultButton =
  "inline-flex min-h-14 w-fit items-center justify-center rounded-md border-4 border-foreground px-6 text-xl font-extrabold underline-offset-4 hover:underline";

/** A state in words and an icon inside a bordered tag, never colour alone — as on Results. */
function Tag({ icon, tone = "neutral", children }: { icon: LucideIcon; tone?: StatusTone; children: string }) {
  return (
    <StatusTag tone={tone} icon={icon}>
      {children}
    </StatusTag>
  );
}

/** FFCB-279 — the student's inbox; a published exam schedule arrives here. */
export function StudentNotificationsRoute() {
  useRouteAnnouncer(t.pageTitle, t.title);
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["my-notifications"], queryFn: () => getMyNotifications() });
  // The prefix also covers the unread count shown in the navigation.
  const refresh = () => client.invalidateQueries({ queryKey: ["my-notifications"] });
  const read = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => {
      announce(t.markedRead);
      return refresh();
    },
  });
  const readAll = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => {
      announce(t.markedAllRead);
      return refresh();
    },
  });

  const items = query.data?.items ?? [];
  const unread = items.filter((item) => !item.readAt).length;
  usePageShortcuts({ m: () => (unread && !readAll.isPending ? readAll.mutate() : undefined) });
  const numbered = useNumberedItems();

  return (
    <div className="flex flex-col gap-8 text-lg">
      <header className="flex flex-col items-start gap-4 border-b-4 border-foreground pb-6">
        <div className="flex flex-col gap-3">
          <h1 tabIndex={-1} className="text-5xl font-extrabold tracking-tight md:text-7xl">
            {t.title}
          </h1>
          <p className="max-w-prose text-xl">{t.intro}</p>
        </div>
        {/* Shown only when there is something to mark: a greyed-out button is hard to see and says nothing. */}
        {unread ? (
          <button
            type="button"
            disabled={readAll.isPending}
            onClick={() => readAll.mutate()}
            aria-keyshortcuts="M"
            className={`${resultButton} gap-3`}
          >
            <KeyBadge value="M" />
            <CheckCheck aria-hidden className="size-6" strokeWidth={2.5} />
            {t.markAllRead}
          </button>
        ) : null}
      </header>

      {read.isError || readAll.isError ? (
        <p role="alert" className="rounded-lg border-4 border-destructive p-5 text-xl font-bold text-destructive">
          {t.actionError}
        </p>
      ) : null}

      {query.isPending ? <p role="status">{t.loading}</p> : null}

      {query.isError ? (
        <div role="alert" className="flex flex-col items-start gap-4 rounded-lg border-4 border-destructive p-5">
          <p className="font-bold text-destructive">{t.loadError}</p>
          <button type="button" onClick={() => void query.refetch()} className={resultButton}>
            {vi.common.retry}
          </button>
        </div>
      ) : null}

      {query.data && !items.length ? (
        <div className="rounded-lg border-2 border-border bg-muted p-6">
          <h2 className="text-3xl font-extrabold tracking-tight">{t.empty}</h2>
          <p className="mt-2 text-xl">{t.emptyHint}</p>
        </div>
      ) : null}

      {items.length ? (
        <>
          <p className="text-xl font-bold">{t.unreadSummary(unread)}</p>
          <ul aria-label={t.listLabel} className="flex flex-col gap-5">
            {items.map((item, index) => {
              // The number presses the item's first action: open it, or mark it read when there is nothing to open.
              const number = index < 9 ? index + 1 : null;
              const target = studentNotificationTarget(item);
              const isSchedule = isScheduleNotification(item);
              const headingId = `notification-${item.notificationId}`;
              return (
                <li key={item.notificationId}>
                  <article
                    aria-labelledby={headingId}
                    className="flex flex-col gap-5 rounded-lg border-2 border-border bg-muted p-6"
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-3">
                      <div className="flex flex-wrap gap-3">
                        <Tag icon={item.readAt ? MailOpen : Mail} tone={item.readAt ? "neutral" : "attention"}>{item.readAt ? t.read : t.unread}</Tag>
                        {isSchedule ? <Tag icon={CalendarDays} tone="info">{t.typeSchedule}</Tag> : null}
                      </div>
                      <h2 id={headingId} className="text-3xl font-extrabold tracking-tight break-words">
                        {item.title}
                      </h2>
                      <p className="text-xl whitespace-pre-wrap">{item.content}</p>
                      <p className="flex items-center gap-2">
                        <CalendarClock aria-hidden className="size-5 shrink-0" />
                        <time dateTime={item.receivedAt}>
                          {t.received(receivedFormat.format(new Date(item.receivedAt)))}
                        </time>
                      </p>
                    </div>
                    {target || !item.readAt ? (
                      <div className="flex flex-col gap-3 [&>*]:w-full [&>*]:justify-start [&>*]:gap-3">
                        {target ? (
                          <Link
                            to={target}
                            aria-label={isSchedule ? t.viewScheduleFor(item.title) : t.openFor(item.title)}
                            onClick={() => {
                              if (!item.readAt) read.mutate(item.notificationId);
                            }}
                            className={resultButton}
                            {...shortcut(number)}
                          >
                            {number !== null ? <KeyBadge value={number} /> : null}
                            {isSchedule ? t.viewSchedule : t.open}
                          </Link>
                        ) : null}
                        {!item.readAt ? (
                          <button
                            type="button"
                            disabled={read.isPending}
                            aria-label={t.markReadFor(item.title)}
                            onClick={() => read.mutate(item.notificationId)}
                            className={resultButton}
                            {...shortcut(target ? null : number)}
                          >
                            {!target && number !== null ? <KeyBadge value={number} /> : null}
                            {t.markRead}
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </article>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
      <PageKeys
        keys={unread ? [["M", vi.app.keys.markAllRead]] : []}
        navigation={numbered ? [["1–9", vi.app.keys.chooseItem]] : []}
      />
    </div>
  );
}
