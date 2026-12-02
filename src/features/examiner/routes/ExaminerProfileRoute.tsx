import { useQuery } from "@tanstack/react-query";
import { Building2, IdCard, Mail, RefreshCw, ShieldCheck } from "lucide-react";
import { getCurrentUser } from "@/api/auth";
import { useAuthStore } from "@/features/auth/store/authStore";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { Avatar, AvatarFallback } from "@/shared/ui/primitives/avatar";
import { Button } from "@/shared/ui/primitives/button";

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(-2).map((part) => part[0]).join("").toUpperCase() || "EX";
}

export function ExaminerProfileRoute() {
  useRouteAnnouncer("Examiner profile", "Examiner profile");
  const sessionUser = useAuthStore((state) => state.user)!;
  const profile = useQuery({ queryKey: ["auth", "me", sessionUser.id], queryFn: getCurrentUser, retry: false });
  const user = profile.data ?? sessionUser;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-3xl font-bold text-primary">My profile</h1>
          <p className="mt-2 text-sm text-muted-foreground">Account details for your examiner access.</p>
        </div>
        <Button type="button" variant="outline" onClick={() => void profile.refetch()} disabled={profile.isFetching}>
          <RefreshCw aria-hidden className={profile.isFetching ? "animate-spin motion-reduce:animate-none" : undefined} />
          Refresh details
        </Button>
      </header>

      {profile.isPending ? <p role="status" className="text-sm text-muted-foreground">Updating account details…</p> : null}
      {profile.isError ? (
        <p role="alert" className="rounded-lg border border-warning bg-warning p-4 text-sm text-warning-foreground">
          Current details are unavailable. Showing the information saved when you signed in. Try refreshing again.
        </p>
      ) : null}

      <section aria-labelledby="examiner-identity" className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex flex-col gap-5 border-b border-border p-6 sm:flex-row sm:items-center">
          <Avatar className="size-20 shrink-0">
            <AvatarFallback className="bg-accent font-bold text-primary">{initials(user.fullName)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <h2 id="examiner-identity" className="break-words text-2xl font-bold text-foreground">{user.fullName}</h2>
            <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
              <ShieldCheck aria-hidden className="size-4 text-success-foreground" />
              Examiner account
            </p>
          </div>
        </div>
        <dl className="grid gap-px bg-border sm:grid-cols-2">
          <div className="min-w-0 bg-card p-6">
            <dt className="flex items-center gap-2 text-sm font-medium text-muted-foreground"><Mail aria-hidden className="size-4 text-info-foreground" />Email</dt>
            <dd className="mt-2 break-words font-semibold">{user.email || "Not provided"}</dd>
          </div>
          <div className="min-w-0 bg-card p-6">
            <dt className="flex items-center gap-2 text-sm font-medium text-muted-foreground"><IdCard aria-hidden className="size-4 text-info-foreground" />Account ID</dt>
            <dd className="mt-2 break-all font-semibold">{user.id}</dd>
          </div>
          {user.universityId ? (
            <div className="min-w-0 bg-card p-6 sm:col-span-2">
              <dt className="flex items-center gap-2 text-sm font-medium text-muted-foreground"><Building2 aria-hidden className="size-4 text-info-foreground" />University ID</dt>
              <dd className="mt-2 break-all font-semibold">{user.universityId}</dd>
            </div>
          ) : null}
        </dl>
      </section>
    </div>
  );
}
