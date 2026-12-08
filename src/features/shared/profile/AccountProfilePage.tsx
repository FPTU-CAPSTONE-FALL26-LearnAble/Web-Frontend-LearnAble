import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Building2,
  GraduationCap,
  KeyRound,
  Mail,
  MapPin,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { Link } from "react-router";
import { getCurrentUser } from "@/api/auth";
import { getDepartment } from "@/api/admin";
import { getAccountPhoto } from "@/api/accountPhotos";
import {
  getAccountUniversity,
  getOwnLecturerProfile,
} from "@/api/accountProfile";
import { useAuthStore } from "@/features/auth/store/authStore";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/shared/ui/primitives/avatar";
import { Badge } from "@/shared/ui/primitives/badge";
import { Button } from "@/shared/ui/primitives/button";
import "./account-profile.css";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const readable = (value?: string | null) =>
  value?.trim() && !uuid.test(value.trim()) ? value.trim() : null;
const date = (value?: string | null) => {
  if (!value) return null;
  const parsed = new Date(value.slice(0, 10) + "T12:00:00");
  return Number.isFinite(parsed.getTime())
    ? new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(parsed)
    : null;
};
function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="account-profile__detail">
      <dt>{label}</dt>
      <dd>
        {children || (
          <span className="font-normal text-muted-foreground">
            Not provided
          </span>
        )}
      </dd>
    </div>
  );
}

export function AccountProfilePage({
  accountRole: role,
}: {
  accountRole: "Lecturer" | "Examiner";
}) {
  useRouteAnnouncer(`${role} profile`, "My profile");
  const sessionUser = useAuthStore((state) => state.user);
  const account = useQuery({
    queryKey: ["auth", "me", sessionUser?.id],
    queryFn: getCurrentUser,
    enabled: Boolean(sessionUser),
    retry: false,
    meta: { silent: true },
  });
  const user = account.data ?? sessionUser;
  const university = useQuery({
    queryKey: ["account-profile", "university", user?.universityId],
    queryFn: () => getAccountUniversity(user!.universityId!),
    enabled: Boolean(user?.universityId),
    retry: false,
    meta: { silent: true },
  });
  const academic = useQuery({
    queryKey: ["account-profile", "lecturer", user?.id],
    queryFn: () => getOwnLecturerProfile(user!.id),
    enabled: role === "Lecturer" && Boolean(user?.id),
    retry: false,
    meta: { silent: true },
  });
  const department = useQuery({
    queryKey: ["account-profile", "department", academic.data?.departmentId],
    queryFn: () => getDepartment(academic.data!.departmentId!),
    enabled: Boolean(academic.data?.departmentId),
    retry: false,
    meta: { silent: true },
  });
  // The photo Staff uploaded for this account. Only Staff and Admin can change it.
  const photo = useQuery({
    queryKey: ["account-photo", user?.id],
    queryFn: () => getAccountPhoto({ userId: user!.id, role }),
    enabled: Boolean(user?.id),
    retry: false,
    meta: { silent: true },
  });
  if (!user) return <p role="status">Sign in to view your profile.</p>;
  const name =
    readable(academic.data?.fullName) ?? readable(user.fullName) ?? role;
  const initials = name
    .split(/\s+/)
    .slice(-2)
    .map((part) => Array.from(part)[0])
    .join("")
    .toUpperCase();
  const universityName =
    readable(university.data?.name) ??
    readable(university.data?.nameEn) ??
    readable(university.data?.shortName);
  const departmentName = readable(department.data?.departmentName);
  const refreshing =
    account.isFetching ||
    university.isFetching ||
    academic.isFetching ||
    department.isFetching;
  const failed =
    account.isError ||
    university.isError ||
    academic.isError ||
    department.isError;
  const refresh = () => {
    void account.refetch();
    if (user.universityId) void university.refetch();
    if (role === "Lecturer") void academic.refetch();
    if (academic.data?.departmentId) void department.refetch();
  };
  return (
    <div
      className="account-profile"
      data-profile-role={role}
      aria-label={`${role} profile`}
    >
      <header className="account-profile__heading">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-primary">
            My profile
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Your account and university information.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="exam-compact" asChild>
            <Link to={`/${role.toLowerCase()}/profile/password`}>
              <KeyRound aria-hidden />
              Change password
            </Link>
          </Button>
          <Button
            variant="outline"
            size="exam-compact"
            onClick={refresh}
            disabled={refreshing}
          >
            <RefreshCw
              aria-hidden
              className={
                refreshing ? "animate-spin motion-reduce:animate-none" : undefined
              }
            />
            Refresh details
          </Button>
        </div>
      </header>
      {failed ? (
        <div
          role="alert"
          className="rounded-xl border border-border bg-warning p-4 text-sm text-warning-foreground"
        >
          Some profile details could not be loaded. Available information is
          shown below. Select Refresh details to try again.
        </div>
      ) : null}
      {refreshing ? (
        <p role="status" className="text-sm text-muted-foreground">
          Updating profile details…
        </p>
      ) : null}
      <div className="account-profile__layout">
        <section
          className="account-profile__identity"
          aria-labelledby="profile-name"
        >
          <div className="account-profile__portrait">
            <Avatar aria-hidden="true">
              <AvatarImage
                src={photo.data?.url || academic.data?.avatarUrl?.trim() || undefined}
                alt=""
              />
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
          </div>
          <div className="account-profile__identity-copy">
            <div className="account-profile__name-row">
              <h2 id="profile-name">{name}</h2>
              <Badge variant="outline">{role}</Badge>
            </div>
            {readable(academic.data?.academicRank) ? (
              <p className="account-profile__rank">
                {readable(academic.data?.academicRank)}
              </p>
            ) : null}
            <div className="account-profile__affiliation">
              <Building2 aria-hidden className="size-4 shrink-0 text-primary" />
              <p>
                {universityName ??
                  (university.isPending && user.universityId
                    ? "Loading university…"
                    : "University details unavailable")}
                {departmentName ? (
                  <span className="mt-1 block text-muted-foreground">
                    {departmentName}
                  </span>
                ) : null}
              </p>
            </div>
          </div>
          <p className="account-profile__managed">
            <ShieldCheck aria-hidden className="size-4 shrink-0" />
            Profile details and your photo are managed by your university.
          </p>
        </section>
        <div className="account-profile__sections">
          <section
            aria-labelledby="profile-account-title"
            className="account-profile__section"
          >
            <h2
              id="profile-account-title"
              className="account-profile__section-title"
            >
              <ShieldCheck aria-hidden />
              Account information
            </h2>
            <dl className="account-profile__details">
              <Detail label="Full name">{name}</Detail>
              <Detail label="Role">{role}</Detail>
              <Detail label="Institutional email">
                {readable(user.email) ? (
                  <a
                    className="account-profile__link"
                    href={`mailto:${user.email}`}
                  >
                    <Mail aria-hidden className="size-4 shrink-0" />
                    {user.email}
                  </a>
                ) : null}
              </Detail>
              {readable(academic.data?.lecturerCode) ? (
                <Detail label="Lecturer code">
                  {readable(academic.data?.lecturerCode)}
                </Detail>
              ) : null}
            </dl>
          </section>
          {role === "Lecturer" ? (
            <section
              aria-labelledby="profile-academic-title"
              className="account-profile__section"
            >
              <h2
                id="profile-academic-title"
                className="account-profile__section-title"
              >
                <GraduationCap aria-hidden />
                Academic profile
              </h2>
              {academic.data ? (
                <>
                  <dl className="account-profile__details">
                    <Detail label="Department">
                      {departmentName ??
                        (department.isFetching
                          ? "Loading department…"
                          : academic.data.departmentId
                            ? "Department details unavailable"
                            : null)}
                    </Detail>
                    <Detail label="Academic rank">
                      {readable(academic.data.academicRank)}
                    </Detail>
                    <Detail label="Office">
                      {readable(academic.data.officeRoom)}
                    </Detail>
                    <Detail label="Joined university">
                      {date(academic.data.hireDate)}
                    </Detail>
                  </dl>
                  {readable(academic.data.bio) ? (
                    <div className="account-profile__bio">
                      <h3 className="text-sm font-medium text-muted-foreground">
                        About
                      </h3>
                      <p className="mt-2 whitespace-pre-line text-sm leading-7 wrap-anywhere">
                        {readable(academic.data.bio)}
                      </p>
                    </div>
                  ) : null}
                  {date(academic.data.updatedAt) ? (
                    <p className="account-profile__updated">
                      Profile updated {date(academic.data.updatedAt)}
                    </p>
                  ) : null}
                </>
              ) : (
                <p className="account-profile__empty">
                  {academic.isFetching
                    ? "Loading academic profile…"
                    : academic.isError
                      ? "Academic details could not be loaded. Refresh to try again."
                      : "Your university has not added an academic profile yet."}
                </p>
              )}
            </section>
          ) : null}
          <section
            aria-labelledby="profile-university-title"
            className="account-profile__section"
          >
            <h2
              id="profile-university-title"
              className="account-profile__section-title"
            >
              <Building2 aria-hidden />
              University
            </h2>
            <dl className="account-profile__details">
              <Detail label="University name">
                {universityName ??
                  (university.isFetching ? "Loading university…" : null)}
              </Detail>
              <Detail label="University code">
                {readable(university.data?.code)}
              </Detail>
              {readable(university.data?.nameEn) &&
              university.data?.nameEn !== universityName ? (
                <Detail label="English name">
                  {readable(university.data?.nameEn)}
                </Detail>
              ) : null}
              <Detail label="Contact email">
                {readable(university.data?.contactEmail) ? (
                  <a
                    className="account-profile__link"
                    href={`mailto:${university.data!.contactEmail}`}
                  >
                    {university.data!.contactEmail}
                  </a>
                ) : null}
              </Detail>
              <Detail label="Contact phone">
                {readable(university.data?.phone) ? (
                  <a
                    className="account-profile__link"
                    href={`tel:${university.data!.phone}`}
                  >
                    {university.data!.phone}
                  </a>
                ) : null}
              </Detail>
              {readable(university.data?.address) ? (
                <div className="account-profile__detail account-profile__address">
                  <dt>Address</dt>
                  <dd className="flex items-start gap-2">
                    <MapPin
                      aria-hidden
                      className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                    />
                    {readable(university.data?.address)}
                  </dd>
                </div>
              ) : null}
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}
