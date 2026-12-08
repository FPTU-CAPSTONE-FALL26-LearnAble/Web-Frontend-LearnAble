import { ArrowLeft } from "lucide-react";
import { Link } from "react-router";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { ChangePasswordForm, type ChangePasswordCopy } from "./ChangePasswordForm";

const copy: ChangePasswordCopy = {
  current: "Current password",
  next: "New password",
  nextHint: "Choose a password you do not use anywhere else.",
  confirm: "Confirm new password",
  showPasswords: "Show passwords",
  submit: "Change password",
  submitting: "Changing password…",
  currentRequired: "Enter your current password.",
  nextRequired: "Enter a new password.",
  confirmRequired: "Enter the new password again.",
  mismatch: "The two new passwords do not match.",
  sameAsCurrent: "The new password must be different from your current password.",
  errorTitle: "Your password was not changed",
  refused: "Check your current password and try again.",
  successTitle: "Password changed",
  success: "Your password was changed. Use the new password the next time you sign in.",
};

/**
 * Change-password page for the staff workspaces: Lecturer, Examiner, Staff and
 * Admin. Each layout mounts it on its own path; `back` is where that role
 * came from, when there is such a page.
 */
export function ChangePasswordRoute({ back }: { back?: { to: string; label: string } }) {
  useRouteAnnouncer("Change password — LearnAble", "Change password");
  return (
    <div className="flex max-w-xl flex-col gap-6">
      {back ? (
        <Link
          to={back.to}
          className="inline-flex min-h-11 items-center gap-2 self-start rounded-md text-sm font-semibold text-primary underline-offset-4 hover:underline"
        >
          <ArrowLeft aria-hidden className="size-4" />
          {back.label}
        </Link>
      ) : null}
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight text-primary">Change password</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Enter your current password, then the new one twice. You stay signed in on this device.
        </p>
      </header>
      <section aria-label="Change password form" className="rounded-xl border border-border bg-card p-6">
        <ChangePasswordForm copy={copy} variant="workspace" />
      </section>
    </div>
  );
}
