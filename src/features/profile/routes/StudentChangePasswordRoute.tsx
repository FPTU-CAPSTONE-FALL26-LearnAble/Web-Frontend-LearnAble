import { ArrowLeft } from "lucide-react";
import { Link } from "react-router";
import { ChangePasswordForm } from "@/features/shared/account/ChangePasswordForm";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { vi } from "@/shared/strings/vi";

/**
 * The student's change-password page: three labelled fields and one button in
 * the large type of the other student pages. Results are written on the page
 * and spoken; a password itself is never spoken.
 */
export function StudentChangePasswordRoute() {
  const t = vi.changePassword;
  useRouteAnnouncer(t.pageTitle, t.title);
  return (
    <div className="flex flex-col gap-8 text-lg">
      <header className="flex flex-col gap-3 border-b-4 border-foreground pb-6">
        <h1 tabIndex={-1} className="text-5xl font-extrabold tracking-tight md:text-7xl">
          {t.title}
        </h1>
        <p className="max-w-prose text-xl">{t.intro}</p>
      </header>
      <section
        aria-label={t.title}
        className="flex max-w-2xl flex-col gap-5 rounded-lg border-2 border-border bg-muted p-6"
      >
        <ChangePasswordForm copy={t} variant="student" />
      </section>
      <Link
        to="/profile"
        className="inline-flex min-h-14 w-fit items-center gap-3 rounded-md border-4 border-foreground px-6 text-xl font-extrabold underline-offset-4 hover:underline focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-ring"
      >
        <ArrowLeft aria-hidden className="size-6" />
        {t.back}
      </Link>
    </div>
  );
}
