import { useId, type ReactNode } from "react";
import { useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { getAdminUser, getLecturerProfile, getStudentProfile } from "@/api/admin";
import { Breadcrumb, PageHeading, ReadState, StatusBadge } from "@/components/workbench/Workbench";
import {
  adminKeys,
  curriculumLabel,
  departmentLabel,
  majorLabel,
  universityLabel,
  useCurriculumOptions,
  useDepartmentOptions,
  useExpiredAdminSession,
  useMajorOptions,
  useUniversityOptions,
} from "@/features/admin/api/useAdminData";
import { formatDate } from "@/features/admin/components/AdminSurfaces";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/primitives/card";
import { AccountPhotoEditor } from "../components/AccountPhotoDialog";

const none = "Not recorded";

/** The list each kind of account is managed from, for the way back. */
const listOf = (role: string) =>
  role === "Student"
    ? { label: "Student Profiles", path: "/staff/student-profiles" }
    : role === "Lecturer"
      ? { label: "Lecturer Profiles", path: "/staff/lecturer-profiles" }
      : role === "Examiner"
        ? { label: "Examiner Records", path: "/staff/examiner-records" }
        : { label: "User Accounts", path: "/staff/users" };

/** Where a list's "Details" button leads. */
export const accountDetailPath = (userId: string) => `/staff/accounts/${encodeURIComponent(userId)}`;

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <Card role="region" aria-labelledby={id}>
      <CardHeader>
        <CardTitle id={id} role="heading" aria-level={2}>
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

/** Label and value pairs, read by a screen reader as one list of facts. */
function Facts({ items }: { items: [label: string, value: ReactNode][] }) {
  return (
    <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="mt-1 font-semibold break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Everything recorded about one account a Staff member manages: the account
 * itself, its photo, and the academic or employment profile of its role. It
 * only reads; each fact is changed from the list the account belongs to.
 */
export function AccountDetailRoute() {
  const { userId = "" } = useParams<"userId">();
  const account = useQuery({ queryKey: adminKeys.list("users", ["detail", userId]), queryFn: () => getAdminUser(userId) });
  useExpiredAdminSession(account.error);
  const role = account.data?.role ?? "";
  const student = useQuery({
    queryKey: adminKeys.list("studentProfiles", ["detail", userId]),
    queryFn: () => getStudentProfile(userId),
    enabled: role === "Student",
  });
  const lecturer = useQuery({
    queryKey: adminKeys.list("lecturerProfiles", ["detail", userId]),
    queryFn: () => getLecturerProfile(userId),
    enabled: role === "Lecturer",
  });
  const universities = useUniversityOptions(Boolean(account.data));
  const majors = useMajorOptions(role === "Student");
  const curriculums = useCurriculumOptions(student.data?.majorId);
  const departments = useDepartmentOptions(role === "Lecturer");

  const name = account.data?.fullName ?? "Account details";
  useRouteAnnouncer(`${name} · LearnAble`, name);

  if (!account.data) {
    return (
      <div className="space-y-6">
        <Breadcrumb parent="User Accounts" path="/staff/users" current="Account details" />
        <PageHeading title="Account details" />
        <ReadState pending={account.isPending} error={account.error} retry={() => void account.refetch()} />
      </div>
    );
  }

  const user = account.data;
  const list = listOf(user.role);
  return (
    <div className="space-y-6">
      <Breadcrumb parent={list.label} path={list.path} current={user.fullName} />
      <PageHeading title={user.fullName} description={`${user.role} · ${user.userCode}`}>
        <StatusBadge value={user.status} tone={user.status === "Active" ? "success" : "neutral"} />
      </PageHeading>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] lg:items-start">
        <Section title={user.role === "Student" ? "ID photo" : "Photo"}>
          <AccountPhotoEditor
            readOnly
            person={{ userId: user.userId, fullName: user.fullName, userCode: user.userCode, role: user.role }}
          />
        </Section>
        <div className="space-y-6">
          <Section title="Account">
            <Facts
              items={[
                ["User code", user.userCode],
                ["Full name", user.fullName],
                ["Email", user.email],
                ["Phone", user.phone ?? none],
                ["Date of birth", user.dateOfBirth ? formatDate(user.dateOfBirth) : none],
                ["Gender", user.gender ?? none],
                ["Role", user.role],
                ["Status", user.status],
                ["University", universityLabel(universities.data?.items ?? [], user.universityId) ?? "Not available"],
                ["Created", formatDate(user.createdAt)],
                ["Last updated", formatDate(user.updatedAt)],
              ]}
            />
          </Section>

          {user.role === "Student" ? (
            <Section title="Academic record">
              {student.data ? (
                <Facts
                  items={[
                    ["Major", majorLabel(majors.data?.items ?? [], student.data.majorId) ?? "Not available"],
                    ["Curriculum", curriculumLabel(curriculums.data?.items ?? [], student.data.curriculumId) ?? "Not available"],
                    ["Intake year", student.data.intakeYear],
                    ["Enrollment status", student.data.enrollmentStatus],
                    ["Profile created", formatDate(student.data.createdAt)],
                    ["Profile last updated", formatDate(student.data.updatedAt)],
                  ]}
                />
              ) : student.isPending || student.error ? (
                <ReadState pending={student.isPending} error={student.error} retry={() => void student.refetch()} />
              ) : (
                <p>This student has no academic record yet. Add one from Student Profiles.</p>
              )}
            </Section>
          ) : null}

          {user.role === "Lecturer" ? (
            <Section title="Lecturer profile">
              {lecturer.data ? (
                <Facts
                  items={[
                    ["Department", departmentLabel(departments.data?.items ?? [], lecturer.data.departmentId) ?? "Not assigned"],
                    ["Academic rank", lecturer.data.academicRank],
                    ["Office room", lecturer.data.officeRoom ?? none],
                    ["Hire date", lecturer.data.hireDate ? formatDate(lecturer.data.hireDate) : none],
                    ["Profile created", formatDate(lecturer.data.createdAt)],
                    ["Profile last updated", formatDate(lecturer.data.updatedAt)],
                    ["Bio", lecturer.data.bio ?? none],
                  ]}
                />
              ) : lecturer.isPending || lecturer.error ? (
                <ReadState pending={lecturer.isPending} error={lecturer.error} retry={() => void lecturer.refetch()} />
              ) : (
                <p>This lecturer has no profile yet. Add one from Lecturer Profiles.</p>
              )}
            </Section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
