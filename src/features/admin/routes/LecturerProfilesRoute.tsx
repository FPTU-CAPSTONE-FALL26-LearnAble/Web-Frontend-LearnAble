import { ExportExcelButton } from "@/components/workbench/ExportExcelButton";
import { fetchAllPages } from "@/api/pagination";
import { useDebouncedSearch, useDebouncedValue } from "@/lib/useDebouncedSearch";
import { useState } from "react";
import { Link } from "react-router";
import { accountDetailPath } from "@/features/staff/routes/AccountDetailRoute";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/shared/ui/primitives/toast";
import { SelectAllBox, SelectRowBox, SelectionBar, runEach, useRowSelection } from "../components/BulkSelection";
import { BadgeCheck, Building2, Trash2, UserPlus, Users } from "lucide-react";
import {
  createLecturerProfile,
  deleteLecturerProfile,
  getAdminUsers,
  getLecturerProfiles,
  updateLecturerProfile,
  type LecturerProfile,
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
  SummaryCard,
} from "@/components/workbench/Workbench";
import { ChoiceField, TextField } from "@/components/workbench/Fields";
import { PersonAvatar } from "@/components/workbench/PersonAvatar";
import { AccountPhotoSection } from "@/features/staff/components/AccountPhotoDialog";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { describeError } from "@/app/providers";
import { useAuthStore } from "@/features/auth/store/authStore";
import {
  adminKeys,
  departmentLabel,
  useAdminWrite,
  useDepartmentOptions,
  useExpiredAdminSession,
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
  toDateInput,
} from "../components/AdminSurfaces";

type Draft = {
  userId: string;
  departmentId: string;
  academicRank: string;
  officeRoom: string;
  hireDate: string;
  bio: string;
};
const emptyDraft: Draft = {
  userId: "",
  departmentId: "",
  academicRank: "",
  officeRoom: "",
  hireDate: "",
  bio: "",
};
const noDepartment = "none";

export function LecturerProfilesRoute() {
  useRouteAnnouncer("Lecturer Profiles · LearnAble", "Lecturer Profiles");
  const isStaff = useAuthStore(
    (state) => state.user?.role?.toLowerCase() === "staff",
  );
  const { query, setQuery, search, searchNow, reset: resetSearch } = useDebouncedSearch(() => setPage(1));
  const [department, setDepartment] = useState("all");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState("10");
  const [creating, setCreating] = useState(false);
  const [lecturerAccountSearch, setLecturerAccountSearch] = useState("");
  const [editing, setEditing] = useState<LecturerProfile | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [errors, setErrors] = useState<string[]>([]);
  const [removing, setRemoving] = useState<LecturerProfile | null>(null);

  const lecturers = useUserOptions("Lecturer");
  const lecturerAccountKeyword = useDebouncedValue(lecturerAccountSearch.trim());
  const lecturerCandidates = useQuery({
    queryKey: adminKeys.list("users", [
      "lecturer-profile-candidates",
      lecturerAccountKeyword,
    ]),
    queryFn: () =>
      getAdminUsers({
        Role: "Lecturer",
        Status: "Active",
        SearchTerm: lecturerAccountKeyword,
        PageNumber: 1,
        PageSize: 25,
      }),
    enabled: creating && lecturerAccountKeyword.length >= 2,
  });
  const departments = useDepartmentOptions();
  const lecturerRows = lecturers.data?.items ?? [];
  const lecturerCandidateRows = lecturerCandidates.data?.items ?? [];
  const departmentRows = departments.data?.items ?? [];

  const list = useQuery({
    placeholderData: keepPreviousData,
    queryKey: adminKeys.list("lecturerProfiles", [
      search,
      department,
      page,
      size,
      isStaff,
    ]),
    queryFn: () =>
      getLecturerProfiles({
        SearchTerm: search,
        DepartmentId: department === "all" ? undefined : department,
        PageNumber: page,
        PageSize: Number(size),
        ...(isStaff ? { SortBy: "-createdAt" } : {}),
      }),
  });
  useExpiredAdminSession(list.error);
  const rows = list.data?.items ?? [];

  const closeForm = () => {
    setCreating(false);
    setLecturerAccountSearch("");
    setEditing(null);
    setDraft(emptyDraft);
    setErrors([]);
  };
  const body = () => ({
    departmentId:
      draft.departmentId === noDepartment || !draft.departmentId
        ? null
        : draft.departmentId,
    academicRank: draft.academicRank.trim() || null,
    officeRoom: draft.officeRoom.trim() || null,
    hireDate: draft.hireDate || null,
    bio: draft.bio.trim() || null,
  });
  const create = useAdminWrite({
    resource: "lecturerProfiles",
    action: "Create lecturer profile",
    mutationFn: () =>
      createLecturerProfile({ userId: draft.userId, ...body() }),
    onSuccess: closeForm,
  });
  const update = useAdminWrite({
    resource: "lecturerProfiles",
    action: "Update lecturer profile",
    mutationFn: () => updateLecturerProfile(editing!.userId, body()),
    onSuccess: closeForm,
  });
  const remove = useAdminWrite<string>({
    resource: "lecturerProfiles",
    action: "Delete lecturer profile",
    mutationFn: (id) => deleteLecturerProfile(id),
    onSuccess: () => setRemoving(null),
  });

  const queryClient = useQueryClient();
  const selection = useRowSelection(rows, (row) => row.userId);
  const [bulkDelete, setBulkDelete] = useState(false);
  const [bulkPending, setBulkPending] = useState(false);
  const runBulkDelete = async () => {
    const targets = selection.chosen;
    setBulkPending(true);
    const { done, failed } = await runEach(
      targets,
      (row) => deleteLecturerProfile(row.userId),
      (row) => userLabel(lecturerRows, row.userId) ?? "A lecturer",
    );
    void queryClient.invalidateQueries({ queryKey: adminKeys.resource("lecturerProfiles") });
    selection.pick(done.map((row) => row.userId), false);
    setBulkPending(false);
    setBulkDelete(false);
    toast({
      title: failed.length
        ? `${done.length} of ${targets.length} profiles deleted`
        : `${done.length} profile${done.length === 1 ? "" : "s"} deleted`,
      description: failed.length ? `Not deleted: ${failed.join(" ")}` : undefined,
      variant: failed.length ? "error" : "success",
    });
  };

  const submit = () => {
    const found: string[] = [];
    if (creating && !draft.userId) found.push("Lecturer account is required.");
    if (isStaff && (!draft.departmentId || draft.departmentId === noDepartment))
      found.push("Department is required for a lecturer.");
    setErrors(found);
    if (found.length) return;
    if (creating) create.mutate();
    else update.mutate();
  };
  const reset = () => {
    resetSearch();
    setDepartment("all");
    setPage(1);
  };
  const withDepartment = rows.filter((row) => row.departmentId).length;
  const referencePending = lecturers.isPending || departments.isPending;
  const referenceError = lecturers.error || departments.error;

  // The account behind the profile being edited, for its photo.
  const editingAccount = editing ? lecturerRows.find((row) => row.userId === editing.userId) : undefined;
  return (
    <div className="space-y-6">
      <PageHeading
        title="Lecturer Profiles"
        description="Staff records behind lecturer accounts: owning department, academic rank, office and hire date."
      >
        <Button
          disabled={!lecturerRows.length}
          onClick={() => {
            setDraft(emptyDraft);
            setErrors([]);
            setLecturerAccountSearch("");
            setCreating(true);
          }}
        >
          <UserPlus aria-hidden />
          New lecturer profile
        </Button>
      </PageHeading>
      {!referencePending && !referenceError && !lecturerRows.length && (
        <p
          role="status"
          className="rounded-xl border border-warning-foreground/30 bg-warning p-4 text-sm text-warning-foreground"
        >
          Create a user account with the Lecturer role first — a profile
          attaches to an existing account.
        </p>
      )}

      <section
        aria-label="Lecturer profile summary"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
      >
        <SummaryCard
          label="Total profiles"
          value={list.data?.totalCount ?? "Not available"}
          detail="Matching your current query"
          icon={<Users aria-hidden className="size-5" />}
        />
        <SummaryCard
          label="With a department"
          value={withDepartment}
          detail={`Of ${rows.length} rows shown`}
          icon={<Building2 aria-hidden className="size-5" />}
        />
        <SummaryCard
          label="Academic rank recorded"
          value={
            rows.filter((row) => row.academicRank !== "Not available").length
          }
          detail="Rank is optional on this endpoint"
          icon={<BadgeCheck aria-hidden className="size-5" />}
        />
      </section>

      <FilterPanel
        searchLabel="Search lecturer profiles"
        searchPlaceholder="Search by academic rank or office"
        query={query}
        onQueryChange={setQuery}
        onSearch={() => {
          searchNow();
          setPage(1);
        }}
        onReset={reset}
      >
        <ChoiceField
          label="Department"
          value={department}
          options={[
            { value: "all", label: "All departments" },
            ...departmentRows.map((row) => ({
              value: row.departmentId,
              label: `${row.departmentCode} · ${row.departmentName}`,
            })),
          ]}
          onChange={(value) => {
            setDepartment(value);
            setPage(1);
          }}
        />
      </FilterPanel>
      <ReadState
        pending={referencePending}
        error={referenceError}
        retry={() => {
          void lecturers.refetch();
          void departments.refetch();
        }}
      />

      <SelectionBar count={selection.chosen.length} noun="profile" label="Selected lecturer profiles" onClear={selection.clear}>
        <Button variant="outline" onClick={() => setBulkDelete(true)}>
          <Trash2 aria-hidden />
          Delete {selection.chosen.length}
        </Button>
      </SelectionBar>

      <TablePanel
        actions={
          <ExportExcelButton
            name="lecturer-profiles"
            sheet="Lecturer profiles"
            disabled={list.isPending}
            load={() =>
              fetchAllPages((PageNumber, PageSize) =>
                getLecturerProfiles({ SearchTerm: search, DepartmentId: department === "all" ? undefined : department, ...(isStaff ? { SortBy: "-createdAt" } : {}), PageNumber, PageSize }),
              ).then((result) => result.items)}
            columns={[
              { header: "Lecturer", value: (row) => userLabel(lecturerRows, row.userId) ?? "Account not in list" },
              { header: "Bio", value: (row) => row.bio },
              { header: "Department", value: (row) => departmentLabel(departmentRows, row.departmentId) ?? "Not assigned" },
              { header: "Academic rank", value: (row) => row.academicRank },
              { header: "Office", value: (row) => row.officeRoom ?? "Not available" },
              { header: "Hired", value: (row) => formatDate(row.hireDate) },
            ]}
          />
        }
        heading="All lecturer profiles"
        shown={rows.length}
        total={list.data?.totalCount ?? 0}
        noun="profiles"
        tableLabel="Lecturer profiles table"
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
              <SelectAllBox label="Select all lecturer profiles on this page" selection={selection} />
            </TableHead>
            <TableHead>Lecturer</TableHead>
            <TableHead>Department</TableHead>
            <TableHead>Academic rank</TableHead>
            <TableHead>Office</TableHead>
            <TableHead>Hired</TableHead>
            <TableHead>Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.userId}>
              <TableCell>
                <SelectRowBox
                  label={`Select ${userLabel(lecturerRows, row.userId) ?? "this lecturer"}`}
                  checked={selection.isPicked(row)}
                  onChange={(on) => selection.pick([row.userId], on)}
                />
              </TableCell>
              <TableCell className="min-w-56 whitespace-normal">
                <p className="font-bold leading-relaxed">
                  {userLabel(lecturerRows, row.userId) ?? "Account not in list"}
                </p>
                {row.bio && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {row.bio}
                  </p>
                )}
              </TableCell>
              <TableCell className="min-w-44 whitespace-normal">
                {departmentLabel(departmentRows, row.departmentId) ??
                  "Not assigned"}
              </TableCell>
              <TableCell>{row.academicRank}</TableCell>
              <TableCell>{row.officeRoom ?? "Not available"}</TableCell>
              <TableCell>
                <span className="tabular-nums">{formatDate(row.hireDate)}</span>
              </TableCell>
              <TableCell>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" asChild>
                    <Link
                      to={accountDetailPath(row.userId)}
                      aria-label={`Details of ${userLabel(lecturerRows, row.userId) ?? "this lecturer"}`}
                    >
                      Details
                    </Link>
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setEditing(row);
                      setErrors([]);
                      setDraft({
                        userId: row.userId,
                        departmentId: row.departmentId ?? noDepartment,
                        academicRank:
                          row.academicRank === "Not available"
                            ? ""
                            : row.academicRank,
                        officeRoom: row.officeRoom ?? "",
                        hireDate: toDateInput(row.hireDate),
                        bio: row.bio ?? "",
                      });
                    }}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    aria-label={`Delete profile of ${userLabel(lecturerRows, row.userId) ?? "this lecturer"}`}
                    onClick={() => setRemoving(row)}
                  >
                    <Trash2 aria-hidden />
                    Delete
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
          {!rows.length && (
            <EmptyRow
              columns={7}
              title="No lecturer profiles match your filters."
              hint="Try another search, or create a profile for a lecturer account."
            />
          )}
        </TableBody>
      </TablePanel>

      <FormDialog
        open={creating || editing !== null}
        onOpenChange={(open) => {
          if (!open) closeForm();
        }}
        title={creating ? "New lecturer profile" : "Edit lecturer profile"}
        description={
          creating
            ? "The lecturer account is permanent once the profile exists. Every other field can be changed later."
            : `Update the profile of ${userLabel(lecturerRows, editing?.userId) ?? "this lecturer"}.`
        }
        submitLabel={creating ? "Create profile" : "Save changes"}
        pending={create.isPending || update.isPending}
        errors={errors}
        onSubmit={submit}
      >
        {editingAccount ? (
          <AccountPhotoSection
            person={{
              userId: editingAccount.userId,
              fullName: editingAccount.fullName,
              userCode: editingAccount.userCode,
              role: "Lecturer",
            }}
          />
        ) : null}
        {creating && (
          <>
            <TextField
              label="Find lecturer account"
              value={lecturerAccountSearch}
              placeholder="Search by lecturer code or full name"
              onChange={(value) => {
                setLecturerAccountSearch(value);
                setDraft((old) => ({ ...old, userId: "" }));
              }}
            />
            {lecturerCandidates.error ? (
              <p role="alert" className="text-sm text-destructive">
                {describeError(lecturerCandidates.error)}
              </p>
            ) : !lecturerAccountSearch.trim() ? (
              <p className="text-sm text-muted-foreground">
                Enter at least 2 characters to search active lecturer accounts.
              </p>
            ) : lecturerAccountSearch.trim().length < 2 ? (
              <p className="text-sm text-muted-foreground">
                Type one more character to start the search.
              </p>
            ) : null}
          </>
        )}
        <ChoiceField
          label="Lecturer account"
          required
          value={draft.userId}
          placeholder="Select a lecturer account"
          disabled={
            !creating ||
            lecturerAccountSearch.trim().length < 2 ||
            lecturerCandidates.isPending
          }
          options={(creating ? lecturerCandidateRows : lecturerRows).map(
            (row) => ({
              value: row.userId,
              label: `${row.userCode} · ${row.fullName}`,
              leading: <PersonAvatar name={row.fullName} avatarUrl={row.avatarUrl} />,
            }),
          )}
          onChange={(value) => setDraft((old) => ({ ...old, userId: value }))}
        />
        <ChoiceField
          label="Owning department of lecturer"
          required
          value={draft.departmentId || noDepartment}
          placeholder="Select a department"
          options={[
            ...(isStaff
              ? []
              : [{ value: noDepartment, label: "No department" }]),
            ...departmentRows.map((row) => ({
              value: row.departmentId,
              label: `${row.departmentCode} · ${row.departmentName}`,
            })),
          ]}
          onChange={(value) =>
            setDraft((old) => ({ ...old, departmentId: value }))
          }
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Academic rank"
            value={draft.academicRank}
            onChange={(value) =>
              setDraft((old) => ({ ...old, academicRank: value }))
            }
          />
          <TextField
            label="Office room"
            value={draft.officeRoom}
            onChange={(value) =>
              setDraft((old) => ({ ...old, officeRoom: value }))
            }
          />
        </div>
        <TextField
          label="Hire date"
          type="date"
          value={draft.hireDate}
          onChange={(value) => setDraft((old) => ({ ...old, hireDate: value }))}
        />
        <TextField
          label="Biography"
          value={draft.bio}
          multiline
          onChange={(value) => setDraft((old) => ({ ...old, bio: value }))}
        />
      </FormDialog>

      <ConfirmAction
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        title="Delete lecturer profile?"
        description={`The staff record for ${userLabel(lecturerRows, removing?.userId) ?? "this lecturer"} will be removed. The user account itself is not deleted. This cannot be undone.`}
        confirmLabel="Delete profile"
        onConfirm={() => removing && remove.mutate(removing.userId)}
      />

      <ConfirmAction
        open={bulkDelete}
        onOpenChange={(open) => {
          if (!open && !bulkPending) setBulkDelete(false);
        }}
        title={`Delete ${selection.chosen.length} lecturer profiles?`}
        description="The staff records of the selected lecturers will be removed. Their user accounts are not deleted. This cannot be undone."
        confirmLabel="Delete profiles"
        pending={bulkPending}
        onConfirm={() => {
          if (!bulkPending) void runBulkDelete();
        }}
      />
    </div>
  );
}
