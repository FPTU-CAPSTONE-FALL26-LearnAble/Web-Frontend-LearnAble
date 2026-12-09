import { ExportExcelButton } from "@/components/workbench/ExportExcelButton";
import { fetchAllPages } from "@/api/pagination";
import { useDebouncedSearch, useDebouncedValue } from "@/lib/useDebouncedSearch";
import { useState } from "react";
import { Link } from "react-router";
import { accountDetailPath } from "@/features/staff/routes/AccountDetailRoute";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/shared/ui/primitives/toast";
import { GraduationCap, Pencil, Trash2, UserPlus, UserRound } from "lucide-react";
import {
  changeEnrollmentStatus,
  createStudentProfile,
  deleteStudentProfile,
  enrollmentStatuses,
  getAdminUsers,
  getStudentProfiles,
  type EnrollmentStatus,
  type StudentProfile,
  type AdminUser,
} from "@/api/admin";
import { Button } from "@/shared/ui/primitives/button";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/primitives/table";
import {
  PageHeading,
  ReadState,
  StatusBadge,
  SummaryCard,
} from "@/components/workbench/Workbench";
import { ChoiceField, TextField } from "@/components/workbench/Fields";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { describeError } from "@/app/providers";
import { foldText } from "@/lib/foldText";
import { useAuthStore } from "@/features/auth/store/authStore";
import {
  adminKeys,
  curriculumLabel,
  majorLabel,
  useAdminWrite,
  useCurriculumOptions,
  useExpiredAdminSession,
  useMajorOptions,
  useUserOptions,
  userLabel,
} from "../api/useAdminData";
import {
  ConfirmAction,
  EmptyRow,
  FilterPanel,
  FormDialog,
  TablePanel,
  formatDate,
} from "../components/AdminSurfaces";
import { StudentAcademicDialog } from "../components/StudentAcademicDialog";
import { SelectAllBox, SelectRowBox, SelectionBar, runEach, useRowSelection } from "../components/BulkSelection";

type Draft = {
  userId: string;
  majorId: string;
  curriculumId: string;
  intakeYear: string;
};
/** How many matching student accounts a search reads the profile of. */
const SEARCH_ACCOUNT_LIMIT = 50;
/** Student accounts are read 100 at a time, up to this many pages, to match a student ID. */
const ACCOUNT_PAGES = 20;

/** The account behind a profile row, as the photo editor needs it. */
const photoPerson = (accounts: AdminUser[], userId: string, role: string) => {
  const account = accounts.find((item) => item.userId === userId);
  return account ? { userId, fullName: account.fullName, userCode: account.userCode, role } : null;
};

async function allStudentAccounts(): Promise<AdminUser[]> {
  const all: AdminUser[] = [];
  for (let pageNumber = 1; pageNumber <= ACCOUNT_PAGES; pageNumber += 1) {
    const result = await getAdminUsers({ Role: "Student", PageNumber: pageNumber, PageSize: 100 });
    all.push(...result.items);
    if (!result.hasNextPage) break;
  }
  return all;
}

const emptyDraft: Draft = {
  userId: "",
  majorId: "",
  curriculumId: "",
  intakeYear: "",
};

const statusTone = (status: string) =>
  status === "Studying"
    ? ("success" as const)
    : status === "Graduated"
      ? ("info" as const)
      : status === "Reserved"
        ? ("warning" as const)
        : status === "DroppedOut"
          ? ("danger" as const)
          : ("neutral" as const);

export function StudentProfilesRoute() {
  useRouteAnnouncer("Student Profiles · LearnAble", "Student Profiles");
  const isStaff = useAuthStore(
    (state) => state.user?.role?.toLowerCase() === "staff",
  );
  const [major, setMajor] = useState("all");
  const [curriculum, setCurriculum] = useState("all");
  const [enrollment, setEnrollment] = useState("all");
  const {
    query: intake,
    setQuery: setIntake,
    search: appliedIntake,
    searchNow: applyIntake,
    reset: resetIntake,
  } = useDebouncedSearch(() => setPage(1));
  const { query, setQuery, search, searchNow, reset: resetSearch } = useDebouncedSearch(() => setPage(1));
  const [page, setPage] = useState(1);
  const [size, setSize] = useState("10");
  const [creating, setCreating] = useState(false);
  const [studentAccountSearch, setStudentAccountSearch] = useState("");
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [errors, setErrors] = useState<string[]>([]);
  const [statusChange, setStatusChange] = useState<{
    row: StudentProfile;
    next: EnrollmentStatus;
  } | null>(null);
  const [removing, setRemoving] = useState<StudentProfile | null>(null);
  const [editingAcademic, setEditingAcademic] = useState<StudentProfile | null>(null);

  const students = useUserOptions("Student");
  const studentAccountKeyword = useDebouncedValue(studentAccountSearch.trim());
  const studentCandidates = useQuery({
    queryKey: adminKeys.list("users", [
      "student-profile-candidates",
      studentAccountKeyword,
    ]),
    queryFn: () =>
      getAdminUsers({
        Role: "Student",
        Status: "Active",
        SearchTerm: studentAccountKeyword,
        PageNumber: 1,
        PageSize: 25,
      }),
    enabled: creating && studentAccountKeyword.length >= 2,
  });
  const majors = useMajorOptions();
  // Draft narrows its own curriculum options to the chosen major.
  const draftMajor = creating ? draft.majorId : undefined;
  const curriculums = useCurriculumOptions(draftMajor);
  const allCurriculums = useCurriculumOptions();

  const studentRows = students.data?.items ?? [];
  const studentCandidateRows = studentCandidates.data?.items ?? [];
  const majorRows = majors.data?.items ?? [];
  const curriculumRows = allCurriculums.data?.items ?? [];

  // Letters in the year box would reach the Backend as NaN and fail the whole list.
  const intakeYear = /^\d{4}$/.test(appliedIntake) ? Number(appliedIntake) : undefined;
  const filters = {
    MajorId: major === "all" ? undefined : major,
    CurriculumId: curriculum === "all" ? undefined : curriculum,
    EnrollmentStatus: enrollment === "all" ? undefined : enrollment,
    IntakeYear: intakeYear,
  };
  /** Every profile the search finds, with the other filters applied: all of them, not one page. */
  const searchProfiles = async () => {
    // Neither endpoint can find a student by ID: StudentProfiles filters by account
    // only, and the Users search matches names and emails but not the student code.
    // So the Student accounts are read here and matched on their code (and name),
    // together with what the Backend's own search finds, and the profile of each
    // account found is read with the other filters applied.
    const words = foldText(search);
    const [byText, everyone] = await Promise.all([
      getAdminUsers({ Role: "Student", SearchTerm: search, PageNumber: 1, PageSize: SEARCH_ACCOUNT_LIMIT }),
      allStudentAccounts(),
    ]);
    const matched = new Map<string, AdminUser>();
    for (const account of everyone) {
      if (foldText(`${account.userCode ?? ""} ${account.fullName ?? ""}`).includes(words)) {
        matched.set(account.userId, account);
      }
    }
    for (const account of byText.items) matched.set(account.userId, account);
    const accounts = { items: [...matched.values()].slice(0, SEARCH_ACCOUNT_LIMIT) };
    const found = await Promise.all(
      accounts.items.map((account) =>
        getStudentProfiles({ ...filters, UserId: account.userId, PageNumber: 1, PageSize: 1 }),
      ),
    );
    return found.flatMap((result) => result.items);
  };
  const list = useQuery({
    placeholderData: keepPreviousData,
    queryKey: adminKeys.list("studentProfiles", [
      major,
      curriculum,
      enrollment,
      intakeYear,
      search,
      page,
      size,
      isStaff,
    ]),
    queryFn: async () => {
      if (!search) {
        return getStudentProfiles({
          ...filters,
          PageNumber: page,
          PageSize: Number(size),
          ...(isStaff ? { SortBy: "-createdAt" } : {}),
        });
      }
      const items = await searchProfiles();
      const pageSize = Number(size);
      return {
        items: items.slice((page - 1) * pageSize, page * pageSize),
        totalCount: items.length,
        totalPages: Math.max(1, Math.ceil(items.length / pageSize)),
      };
    },
  });
  useExpiredAdminSession(list.error);
  const rows = list.data?.items ?? [];

  const closeForm = () => {
    setCreating(false);
    setStudentAccountSearch("");
    setDraft(emptyDraft);
    setErrors([]);
  };
  const create = useAdminWrite({
    resource: "studentProfiles",
    action: "Create student profile",
    mutationFn: () =>
      createStudentProfile({
        userId: draft.userId,
        majorId: draft.majorId,
        curriculumId: draft.curriculumId,
        intakeYear: Number(draft.intakeYear),
      }),
    onSuccess: closeForm,
  });
  const changeStatus = useAdminWrite<{
    id: string;
    status: EnrollmentStatus;
  }>({
    resource: "studentProfiles",
    action: "Enrollment status change",
    mutationFn: ({ id, status }) => changeEnrollmentStatus(id, status),
    onSuccess: () => setStatusChange(null),
  });
  const remove = useAdminWrite<string>({
    resource: "studentProfiles",
    action: "Delete student profile",
    mutationFn: (id) => deleteStudentProfile(id),
    onSuccess: () => setRemoving(null),
  });

  const queryClient = useQueryClient();
  const selection = useRowSelection(rows, (row) => row.userId);
  const [bulk, setBulk] = useState<{ kind: "delete" } | { kind: "status"; next: EnrollmentStatus } | null>(null);
  const [bulkPending, setBulkPending] = useState(false);
  const nameOf = (row: StudentProfile) => userLabel(studentRows, row.userId) ?? "A student";
  const bulkTargets =
    bulk?.kind === "status"
      ? selection.chosen.filter((row) => row.enrollmentStatus !== bulk.next)
      : selection.chosen;
  const runBulk = async () => {
    if (!bulk) return;
    setBulkPending(true);
    const { done, failed } = await runEach(
      bulkTargets,
      (row) => (bulk.kind === "delete" ? deleteStudentProfile(row.userId) : changeEnrollmentStatus(row.userId, bulk.next)),
      nameOf,
    );
    void queryClient.invalidateQueries({ queryKey: adminKeys.resource("studentProfiles") });
    selection.pick(done.map((row) => row.userId), false);
    setBulkPending(false);
    setBulk(null);
    const verb = bulk.kind === "delete" ? "deleted" : `moved to ${bulk.next}`;
    toast({
      title: failed.length
        ? `${done.length} of ${bulkTargets.length} profiles ${verb}`
        : `${done.length} profile${done.length === 1 ? "" : "s"} ${verb}`,
      description: failed.length ? `Not changed: ${failed.join(" ")}` : undefined,
      variant: failed.length ? "error" : "success",
    });
  };

  const submit = () => {
    const found: string[] = [];
    if (creating) {
      if (!draft.userId) found.push("Student account is required.");
      if (!draft.majorId) found.push("Major is required.");
      if (!draft.curriculumId) found.push("Curriculum is required.");
      const intakeValue = Number(draft.intakeYear);
      if (
        !draft.intakeYear ||
        !Number.isInteger(intakeValue) ||
        intakeValue < 1900
      )
        found.push("Intake year must be a four-digit year.");
    }
    setErrors(found);
    if (found.length) return;
    create.mutate();
  };
  const reset = () => {
    setMajor("all");
    setCurriculum("all");
    setEnrollment("all");
    resetIntake();
    resetSearch();
    setPage(1);
  };
  const count = (value: string) =>
    rows.filter((row) => row.enrollmentStatus === value).length;
  const referencePending =
    students.isPending || majors.isPending || allCurriculums.isPending;
  const referenceError = students.error || majors.error || allCurriculums.error;

  return (
    <div className="space-y-6">
      <PageHeading title="Student Profiles">
        <Button
          disabled={!studentRows.length || !majorRows.length}
          onClick={() => {
            setDraft(emptyDraft);
            setErrors([]);
            setStudentAccountSearch("");
            setCreating(true);
          }}
        >
          <UserPlus aria-hidden />
          New student profile
        </Button>
      </PageHeading>
      {!referencePending && !referenceError && !studentRows.length && (
        <p
          role="status"
          className="rounded-xl border border-warning-foreground/30 bg-warning p-4 text-sm text-warning-foreground"
        >
          Create a user account with the Student role first — a profile attaches
          to an existing account.
        </p>
      )}

      <section
        aria-label="Student profile summary"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        <SummaryCard
          label="Total profiles"
          value={list.data?.totalCount ?? "Not available"}
          icon={<UserRound aria-hidden className="size-5" />}
        />
        <SummaryCard
          label="Studying on this page"
          value={count("Studying")}
          icon={<GraduationCap aria-hidden className="size-5" />}
        />
        <SummaryCard
          label="Reserved on this page"
          value={count("Reserved")}
          icon={<UserRound aria-hidden className="size-5" />}
        />
        <SummaryCard
          label="Graduated on this page"
          value={count("Graduated")}
          icon={<GraduationCap aria-hidden className="size-5" />}
        />
      </section>

      <FilterPanel
        searchLabel="Search student profiles"
        searchPlaceholder="Search by student ID or full name"
        query={query}
        onQueryChange={setQuery}
        onSearch={() => {
          searchNow();
          applyIntake();
          setPage(1);
        }}
        onReset={reset}
        hint={`Intake year filters as you type, like the search box. A search shows up to ${SEARCH_ACCOUNT_LIMIT} matching students.`}
      >
        <ChoiceField
          label="Major"
          value={major}
          options={[
            { value: "all", label: "All majors" },
            ...majorRows.map((row) => ({
              value: row.majorId,
              label: `${row.majorCode} · ${row.majorName}`,
            })),
          ]}
          onChange={(value) => {
            setMajor(value);
            setCurriculum("all");
            setPage(1);
          }}
        />
        <ChoiceField
          label="Curriculum"
          value={curriculum}
          options={[
            { value: "all", label: "All curriculums" },
            ...curriculumRows
              .filter((row) => major === "all" || row.majorId === major)
              .map((row) => ({
                value: row.curriculumId,
                label: `${row.curriculumCode} · ${row.version}`,
              })),
          ]}
          onChange={(value) => {
            setCurriculum(value);
            setPage(1);
          }}
        />
        <ChoiceField
          label="Enrollment status"
          value={enrollment}
          options={[
            { value: "all", label: "All enrollment statuses" },
            ...enrollmentStatuses.map((value) => ({ value, label: value })),
          ]}
          onChange={(value) => {
            setEnrollment(value);
            setPage(1);
          }}
        />
        <TextField label="Intake year" type="number" min="1900" value={intake} onChange={setIntake} />
      </FilterPanel>
      <ReadState
        pending={referencePending}
        error={referenceError}
        retry={() => {
          void students.refetch();
          void majors.refetch();
          void allCurriculums.refetch();
        }}
      />

      <SelectionBar count={selection.chosen.length} noun="profile" label="Selected student profiles" onClear={selection.clear}>
        <div className="w-56">
          <ChoiceField
            label="Set enrollment status of selected profiles"
            visuallyHiddenLabel
            value=""
            placeholder="Set enrollment status"
            options={enrollmentStatuses.map((value) => ({ value, label: value }))}
            onChange={(value) => setBulk({ kind: "status", next: value as EnrollmentStatus })}
          />
        </div>
        <Button variant="outline" onClick={() => setBulk({ kind: "delete" })}>
          <Trash2 aria-hidden />
          Delete {selection.chosen.length}
        </Button>
      </SelectionBar>

      <TablePanel
        actions={
          <ExportExcelButton
            name="student-profiles"
            sheet="Student profiles"
            disabled={list.isPending}
            load={() =>
              search
                ? searchProfiles()
                : fetchAllPages((PageNumber, PageSize) =>
                    getStudentProfiles({ ...filters, PageNumber, PageSize, ...(isStaff ? { SortBy: "-createdAt" } : {}) }),
                  ).then((result) => result.items)}
            columns={[
              { header: "Student", value: (row) => userLabel(studentRows, row.userId) ?? "Account not in list" },
              { header: "Major", value: (row) => majorLabel(majorRows, row.majorId) ?? "Not available" },
              { header: "Curriculum", value: (row) => curriculumLabel(curriculumRows, row.curriculumId) ?? "Not available" },
              { header: "Intake year", value: (row) => row.intakeYear },
              { header: "Enrollment", value: (row) => row.enrollmentStatus },
              { header: "Created", value: (row) => formatDate(row.createdAt) },
            ]}
          />
        }
        heading="All student profiles"
        shown={rows.length}
        total={list.data?.totalCount ?? 0}
        noun="profiles"
        tableLabel="Student profiles table"
        read={list}
        page={page}
        pages={list.data?.totalPages ?? 1}
        size={size}
        onPage={setPage}
        onSize={(value) => {
          setSize(value);
          setPage(1);
        }}
      >
        <TableHeader>
          <TableRow>
            <TableHead>
              <SelectAllBox label="Select all student profiles on this page" selection={selection} />
            </TableHead>
            <TableHead>Student</TableHead>
            <TableHead>Major</TableHead>
            <TableHead>Curriculum</TableHead>
            <TableHead>Intake</TableHead>
            <TableHead>Enrollment</TableHead>
            <TableHead>Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.userId}>
              <TableCell>
                <SelectRowBox
                  label={`Select ${userLabel(studentRows, row.userId) ?? "this student"}`}
                  checked={selection.isPicked(row)}
                  onChange={(on) => selection.pick([row.userId], on)}
                />
              </TableCell>
              <TableCell className="min-w-56 whitespace-normal">
                <p className="font-bold leading-relaxed">
                  {userLabel(studentRows, row.userId) ?? "Account not in list"}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Created {formatDate(row.createdAt)}
                </p>
              </TableCell>
              <TableCell className="min-w-56 whitespace-normal">
                <p className="font-bold">
                  {majorLabel(majorRows, row.majorId) ?? "Not available"}
                </p>
              </TableCell>
              <TableCell className="min-w-44 whitespace-normal">
                {curriculumLabel(curriculumRows, row.curriculumId) ??
                  "Not available"}
              </TableCell>
              <TableCell><span className="tabular-nums">{row.intakeYear}</span></TableCell>
              <TableCell>
                <StatusBadge
                  value={row.enrollmentStatus}
                  tone={statusTone(row.enrollmentStatus)}
                />
              </TableCell>
              <TableCell>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" asChild>
                    <Link
                      to={accountDetailPath(row.userId)}
                      aria-label={`Details of ${userLabel(studentRows, row.userId) ?? "this student"}`}
                    >
                      Details
                    </Link>
                  </Button>
                  <Button
                    variant="outline"
                    aria-label={`Edit academic record of ${userLabel(studentRows, row.userId) ?? "this student"}`}
                    onClick={() => setEditingAcademic(row)}
                  >
                    <Pencil aria-hidden />
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    aria-label={`Delete profile of ${userLabel(studentRows, row.userId) ?? "this student"}`}
                    onClick={() => setRemoving(row)}
                  >
                    <Trash2 aria-hidden />
                    Delete
                  </Button>
                </div>
                <div className="mt-2">
                  <ChoiceField
                    label="Set enrollment status"
                    visuallyHiddenLabel
                    value={row.enrollmentStatus}
                    placeholder="Change status"
                    options={enrollmentStatuses.map((value) => ({
                      value,
                      label: value,
                    }))}
                    onChange={(value) =>
                      value !== row.enrollmentStatus &&
                      setStatusChange({
                        row,
                        next: value as EnrollmentStatus,
                      })
                    }
                  />
                </div>
              </TableCell>
            </TableRow>
          ))}
          {!rows.length && (
            <EmptyRow
              columns={7}
              title="No student profiles match your filters."
              hint="Adjust the selects, or create a profile for a student account."
            />
          )}
        </TableBody>
      </TablePanel>

      <FormDialog
        open={creating}
        onOpenChange={(open) => {
          if (!open) closeForm();
        }}
        title="New student profile"
        description="Choose the student account, major, curriculum and intake year. You can correct the academic record later with Edit."
        submitLabel="Create profile"
        pending={create.isPending}
        errors={errors}
        onSubmit={submit}
      >
        <TextField
          label="Find student account"
          value={studentAccountSearch}
          placeholder="Search by student code or full name"
          onChange={(value) => {
            setStudentAccountSearch(value);
            setDraft((old) => ({ ...old, userId: "" }));
          }}
        />
        {studentCandidates.error ? (
          <p role="alert" className="text-sm text-destructive">
            {describeError(studentCandidates.error)}
          </p>
        ) : !studentAccountSearch.trim() ? (
          <p className="text-sm text-muted-foreground">
            Enter at least 2 characters to search active student accounts.
          </p>
        ) : studentAccountSearch.trim().length < 2 ? (
          <p className="text-sm text-muted-foreground">
            Type one more character to start the search.
          </p>
        ) : null}
        <ChoiceField
          label="Student account"
          required
          value={draft.userId}
          placeholder="Select a student account"
          disabled={
            studentAccountSearch.trim().length < 2 ||
            studentCandidates.isPending
          }
          options={studentCandidateRows.map((row) => ({
            value: row.userId,
            label: `${row.userCode} · ${row.fullName}`,
          }))}
          onChange={(value) => setDraft((old) => ({ ...old, userId: value }))}
        />
        <ChoiceField
          label="Major of student"
          required
          value={draft.majorId}
          placeholder="Select a major"
          options={majorRows.map((row) => ({
            value: row.majorId,
            label: `${row.majorCode} · ${row.majorName}`,
          }))}
          onChange={(value) =>
            setDraft((old) => ({
              ...old,
              majorId: value,
              curriculumId: "",
            }))
          }
        />
        <ChoiceField
          label="Curriculum of student"
          required
          value={draft.curriculumId}
          placeholder="Select a curriculum"
          options={(curriculums.data?.items ?? []).map((row) => ({
            value: row.curriculumId,
            label: `${row.curriculumCode} · ${row.version} · ${row.intakeYear}`,
          }))}
          onChange={(value) =>
            setDraft((old) => ({ ...old, curriculumId: value }))
          }
        />
        <TextField
          label="Intake year of student"
          required
          type="number"
          min="1900"
          value={draft.intakeYear}
          onChange={(value) =>
            setDraft((old) => ({ ...old, intakeYear: value }))
          }
          error={
            errors.some((e) => e.startsWith("Intake year"))
              ? "Intake year must be a four-digit year."
              : undefined
          }
        />
      </FormDialog>

      {editingAcademic ? (
        <StudentAcademicDialog
          key={editingAcademic.userId}
          profile={editingAcademic}
          studentLabel={userLabel(studentRows, editingAcademic.userId) ?? "this student"}
          currentCurriculumLabel={curriculumLabel(curriculumRows, editingAcademic.curriculumId)}
          majors={majorRows}
          photoOf={photoPerson(studentRows, editingAcademic.userId, "Student")}
          onClose={() => setEditingAcademic(null)}
        />
      ) : null}

      <ConfirmAction
        open={statusChange !== null}
        onOpenChange={(open) => {
          if (!open) setStatusChange(null);
        }}
        title="Change enrollment status?"
        description={`${userLabel(studentRows, statusChange?.row.userId) ?? "This student"} moves from ${statusChange?.row.enrollmentStatus ?? ""} to ${statusChange?.next ?? ""}.`}
        confirmLabel="Change status"
        onConfirm={() =>
          statusChange &&
          changeStatus.mutate({
            id: statusChange.row.userId,
            status: statusChange.next,
          })
        }
      />

      <ConfirmAction
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        title="Delete student profile?"
        description={`The academic record for ${userLabel(studentRows, removing?.userId) ?? "this student"} will be removed. The user account itself is not deleted. This cannot be undone.`}
        confirmLabel="Delete profile"
        onConfirm={() => removing && remove.mutate(removing.userId)}
      />

      <ConfirmAction
        open={bulk !== null}
        onOpenChange={(open) => {
          if (!open && !bulkPending) setBulk(null);
        }}
        title={bulk?.kind === "delete" ? `Delete ${bulkTargets.length} student profiles?` : `Change enrollment status of ${bulkTargets.length} profiles?`}
        description={
          bulk?.kind === "delete"
            ? "The academic records of the selected students will be removed. Their user accounts are not deleted. This cannot be undone."
            : bulkTargets.length
              ? `The selected students move to ${bulk?.next ?? ""}. Profiles already ${bulk?.next ?? ""} are left as they are.`
              : `Every selected profile is already ${bulk?.next ?? ""}.`
        }
        confirmLabel={bulk?.kind === "delete" ? "Delete profiles" : "Change status"}
        pendingLabel={bulk?.kind === "delete" ? "Deleting…" : "Changing…"}
        pending={bulkPending}
        onConfirm={() => {
          if (!bulkPending && bulkTargets.length) void runBulk();
          else if (!bulkTargets.length) setBulk(null);
        }}
      />
    </div>
  );
}
