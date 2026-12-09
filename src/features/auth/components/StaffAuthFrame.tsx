import type { ReactNode } from "react";
import { ArrowLeft, ArrowRight, BookOpenCheck, ClipboardList, Info, MonitorCheck } from "lucide-react";
import { Link } from "react-router";
import { BrandIdentity } from "@/components/BrandIdentity";
import { KeyNavBar, type KeyNavAction } from "@/lib/a11y/KeyNavBar";
import { SkipLink } from "@/shared/a11y/SkipLink";

/** What staff do here, in one line each: no figures, nothing the product does not do. */
const highlights = [
  { icon: BookOpenCheck, title: "Prepare", body: "Question banks, course materials and audio, reused for practice and exams." },
  { icon: ClipboardList, title: "Plan", body: "Exam papers, schedules, rooms and each candidate's accommodations." },
  { icon: MonitorCheck, title: "Run", body: "Live room monitoring on exam day, then grading and result release." },
];

/**
 * The frame the staff sign-in and password recovery share: the form on the
 * right with the brand and one link above it, and the ink panel that says what
 * staff do in LearnAble on the left. The form comes first in reading and Tab
 * order; the panel shows on wide screens only.
 */
export function StaffAuthFrame({
  titleId,
  headerLink,
  note,
  keyActions,
  children,
}: {
  /** The id of the page's h1, which names the form's section. */
  titleId: string;
  /** The one link beside the brand; the arrow points the way it goes. */
  headerLink: { to: string; label: string; icon: "before" | "after" };
  /** The quiet line under the form. */
  note: ReactNode;
  keyActions: readonly KeyNavAction[];
  children: ReactNode;
}) {
  return (
    <div className="grid min-h-dvh grid-cols-1 bg-background text-foreground lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <SkipLink />

      {/* The form comes first in reading and Tab order; the brand panel only sits to its left on wide screens. */}
      <main id="main" className="flex min-h-dvh flex-col px-6 py-6 sm:px-10 lg:col-start-2 lg:row-start-1 lg:px-16">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link to="/" aria-label="Go to LearnAble home page" className="shrink-0 rounded-md">
            <BrandIdentity />
          </Link>
          <Link
            to={headerLink.to}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border px-4 text-sm font-medium transition-colors hover:bg-accent"
          >
            {headerLink.icon === "before" ? <ArrowLeft aria-hidden className="size-4" /> : null}
            {headerLink.label}
            {headerLink.icon === "after" ? <ArrowRight aria-hidden className="size-4" /> : null}
          </Link>
        </div>

        <div className="flex flex-1 items-center justify-center py-12">
          <section aria-labelledby={titleId} className="flex w-full max-w-sm flex-col gap-8">
            {children}
          </section>
        </div>

        <p className="mx-auto flex max-w-sm gap-2 text-sm text-muted-foreground">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>{note}</span>
        </p>
      </main>

      {/* Ink becomes the fill, so the panel follows every colour theme. Shown on wide screens only. */}
      <aside
        aria-labelledby="staff-auth-panel-title"
        className="relative hidden overflow-hidden bg-foreground text-background lg:col-start-1 lg:row-start-1 lg:flex lg:flex-col lg:justify-between lg:p-14"
      >
        {/* Soft brand glow and a faint grid: decoration only. */}
        <div aria-hidden className="pointer-events-none absolute -top-32 -left-24 size-96 rounded-full bg-primary/40 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -right-24 -bottom-40 size-[28rem] rounded-full bg-primary/20 blur-3xl" />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(currentColor_1px,transparent_1px),linear-gradient(90deg,currentColor_1px,transparent_1px)] [background-size:48px_48px]"
        />

        <p className="relative text-sm font-medium tracking-wide text-background/80 uppercase">LearnAble for universities</p>

        <div className="relative flex flex-col gap-10">
          <h2 id="staff-auth-panel-title" className="max-w-md text-4xl leading-tight font-semibold tracking-tight">
            Run accessible courses and exams from one workspace.
          </h2>
          <ul className="flex flex-col gap-6">
            {highlights.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex items-start gap-4">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-background/10 ring-1 ring-background/15">
                  <Icon aria-hidden className="size-5" />
                </span>
                <span className="flex flex-col gap-0.5">
                  <span className="font-semibold">{title}</span>
                  <span className="text-sm leading-relaxed text-background/75">{body}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-sm text-background/70">
          Built for lecturers, examiners, university staff and administrators.
        </p>
      </aside>

      <KeyNavBar actions={keyActions} className="lg:col-span-2" />
    </div>
  );
}
