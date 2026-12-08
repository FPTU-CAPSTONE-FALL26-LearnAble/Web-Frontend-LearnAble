import { ExamTypesImport } from "@/features/admin/components/CatalogImports";
import { ExportExcelButton } from "@/components/workbench/ExportExcelButton";
import { useDebouncedSearch } from "@/lib/useDebouncedSearch";
import { useId, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ClipboardList, Plus, PowerOff } from "lucide-react";
import {
  createExamType,
  deleteExamType,
  getAdminExamTypes,
  updateExamType,
  type AdminExamType,
  type ExamTypeBody,
} from "@/api/admin";
import { Button } from "@/shared/ui/primitives/button";
import { Checkbox } from "@/shared/ui/primitives/checkbox";
import { Label } from "@/shared/ui/primitives/label";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/primitives/table";
import {
  PageHeading,
  StatusBadge,
  SummaryCard,
} from "@/components/workbench/Workbench";
import { ChoiceField, TextField } from "@/components/workbench/Fields";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import {
  adminKeys,
  useAdminWrite,
  useExpiredAdminSession,
} from "@/features/admin/api/useAdminData";
import {
  ConfirmAction,
  EmptyRow,
  FilterPanel,
  FormDialog,
  TablePanel,
} from "@/features/admin/components/AdminSurfaces";
import { examTypeStrings as copy } from "../strings";

type Draft = { code: string; name: string; description: string; isActive: boolean };
const emptyDraft: Draft = { code: "", name: "", description: "", isActive: true };
const CODE_PATTERN = /^[A-Za-z0-9_-]{1,50}$/;

type Pending =
  | { row: AdminExamType; action: "toggle" }
  | { row: AdminExamType; action: "delete" };

/** Exam types are read by exam setup and the question bank under this key. */
const SHARED_EXAM_TYPE_KEY = ["exam-types"] as const;

export function validateExamTypeDraft(
  draft: Draft,
  rows: AdminExamType[],
  editingId: string | null,
) {
  const found: string[] = [];
  const code = draft.code.trim();
  if (!code) found.push(copy.errors.codeRequired);
  else if (!CODE_PATTERN.test(code)) found.push(copy.errors.codeFormat);
  else if (
    rows.some(
      (row) =>
        row.examTypeId !== editingId &&
        row.code.toLowerCase() === code.toLowerCase(),
    )
  )
    found.push(copy.errors.codeTaken);
  const name = draft.name.trim();
  if (!name) found.push(copy.errors.nameRequired);
  else if (name.length > 200) found.push(copy.errors.nameLength);
  return found;
}

export function ExamTypesRoute() {
  useRouteAnnouncer(copy.documentTitle, copy.title);
  const queryClient = useQueryClient();
  const activeId = useId();
  const { query, setQuery, search, searchNow, reset: resetSearch } = useDebouncedSearch(() => setPage(1));
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState("10");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<AdminExamType | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [errors, setErrors] = useState<string[]>([]);
  const [pending, setPending] = useState<Pending | null>(null);

  const list = useQuery({
    queryKey: adminKeys.list("examTypes"),
    queryFn: getAdminExamTypes,
  });
  useExpiredAdminSession(list.error);
  const all = useMemo(() => list.data ?? [], [list.data]);

  const filtered = useMemo(() => {
    const term = search.toLowerCase();
    return all.filter(
      (row) =>
        (status === "all" ||
          (status === "Active" ? row.isActive : !row.isActive)) &&
        (!term ||
          row.code.toLowerCase().includes(term) ||
          row.name.toLowerCase().includes(term)),
    );
  }, [all, search, status]);
  const pageSize = Number(size);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pages);
  const rows = filtered.slice((current - 1) * pageSize, current * pageSize);
  const activeCount = all.filter((row) => row.isActive).length;

  const refreshShared = () =>
    void queryClient.invalidateQueries({ queryKey: SHARED_EXAM_TYPE_KEY });
  const closeForm = () => {
    setCreating(false);
    setEditing(null);
    setDraft(emptyDraft);
    setErrors([]);
  };
  const body = (): ExamTypeBody => ({
    code: draft.code.trim(),
    name: draft.name.trim(),
    description: draft.description.trim() || null,
    isActive: draft.isActive,
  });
  const create = useAdminWrite({
    resource: "examTypes",
    action: copy.actions.create,
    mutationFn: () => createExamType(body()),
    onSuccess: () => {
      refreshShared();
      closeForm();
    },
  });
  const update = useAdminWrite({
    resource: "examTypes",
    action: copy.actions.update,
    mutationFn: () => updateExamType(editing!.examTypeId, body()),
    onSuccess: () => {
      refreshShared();
      closeForm();
    },
  });
  const toggle = useAdminWrite<AdminExamType>({
    resource: "examTypes",
    action: copy.actions.toggle,
    mutationFn: (row) =>
      updateExamType(row.examTypeId, {
        code: row.code,
        name: row.name,
        description: row.description || null,
        isActive: !row.isActive,
      }),
    onSuccess: () => {
      refreshShared();
      setPending(null);
    },
  });
  const remove = useAdminWrite<string>({
    resource: "examTypes",
    action: copy.actions.remove,
    mutationFn: (id) => deleteExamType(id),
    onSuccess: () => {
      refreshShared();
      setPending(null);
    },
  });

  const submit = () => {
    const found = validateExamTypeDraft(draft, all, editing?.examTypeId ?? null);
    setErrors(found);
    if (found.length) return;
    if (creating) create.mutate();
    else update.mutate();
  };
  const fieldError = (...messages: string[]) =>
    errors.find((message) => messages.includes(message));
  const reset = () => {
    resetSearch();
    setStatus("all");
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <PageHeading title={copy.title} description={copy.description}>
        <Button
          onClick={() => {
            setDraft(emptyDraft);
            setErrors([]);
            setCreating(true);
          }}
        >
          <Plus aria-hidden />
          {copy.newButton}
        </Button>
      </PageHeading>

      <section
        aria-label={copy.summaryLabel}
        className="grid gap-3 sm:grid-cols-3"
      >
        <SummaryCard
          label={copy.total}
          value={list.data ? all.length : "Not available"}
          detail={copy.totalDetail}
          icon={<ClipboardList aria-hidden className="size-5" />}
        />
        <SummaryCard
          label={copy.active}
          value={list.data ? activeCount : "Not available"}
          detail={copy.activeDetail}
          icon={<CheckCircle2 aria-hidden className="size-5" />}
        />
        <SummaryCard
          label={copy.inactive}
          value={list.data ? all.length - activeCount : "Not available"}
          detail={copy.inactiveDetail}
          icon={<PowerOff aria-hidden className="size-5" />}
        />
      </section>

      <FilterPanel
        searchLabel={copy.searchLabel}
        searchPlaceholder={copy.searchPlaceholder}
        query={query}
        onQueryChange={setQuery}
        onSearch={() => {
          searchNow();
          setPage(1);
        }}
        onReset={reset}
      >
        <ChoiceField
          label={copy.statusFilter}
          value={status}
          options={[
            { value: "all", label: copy.allStatuses },
            { value: "Active", label: copy.active },
            { value: "Inactive", label: copy.inactive },
          ]}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
        />
      </FilterPanel>

      <TablePanel
        actions={
          <>
          <ExamTypesImport onImported={refreshShared} />
          <ExportExcelButton
            name="exam-types"
            sheet={copy.heading}
            disabled={list.isPending}
            load={() => filtered}
            columns={[
              { header: copy.columns.code, value: (row) => row.code },
              { header: copy.columns.name, value: (row) => row.name },
              { header: copy.columns.description, value: (row) => row.description },
              { header: copy.columns.status, value: (row) => row.isActive ? copy.active : copy.inactive },
            ]}
          />
          </>
        }
        heading={copy.heading}
        shown={rows.length}
        total={filtered.length}
        noun={copy.noun}
        tableLabel={copy.tableLabel}
        read={list}
        page={current}
        pages={pages}
        size={size}
        onPage={setPage}
        onSize={(value) => {
          setSize(value);
          setPage(1);
        }}
        tableClassName="min-w-[880px]"
      >
        <TableHeader>
          <TableRow>
            <TableHead>{copy.columns.code}</TableHead>
            <TableHead>{copy.columns.name}</TableHead>
            <TableHead>{copy.columns.description}</TableHead>
            <TableHead>{copy.columns.status}</TableHead>
            <TableHead>{copy.columns.actions}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.examTypeId}>
              <TableCell>
                <span className="font-bold">{row.code}</span>
              </TableCell>
              <TableCell className="min-w-48 whitespace-normal">
                <span className="font-bold">{row.name}</span>
              </TableCell>
              <TableCell className="min-w-56 whitespace-normal">
                {row.description || (
                  <span className="text-muted-foreground">
                    {copy.noDescription}
                  </span>
                )}
              </TableCell>
              <TableCell>
                <StatusBadge
                  value={row.isActive ? copy.active : copy.inactive}
                  tone={row.isActive ? "success" : "neutral"}
                />
              </TableCell>
              <TableCell>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    aria-label={copy.rowAction(copy.edit, row.code)}
                    onClick={() => {
                      setEditing(row);
                      setErrors([]);
                      setDraft({
                        code: row.code,
                        name: row.name,
                        description: row.description,
                        isActive: row.isActive,
                      });
                    }}
                  >
                    {copy.edit}
                  </Button>
                  <Button
                    variant="ghost"
                    aria-label={copy.rowAction(
                      row.isActive ? copy.disable : copy.enable,
                      row.code,
                    )}
                    onClick={() => setPending({ row, action: "toggle" })}
                  >
                    {row.isActive ? copy.disable : copy.enable}
                  </Button>
                  <Button
                    variant="destructive"
                    aria-label={copy.rowAction(copy.delete, row.code)}
                    onClick={() => setPending({ row, action: "delete" })}
                  >
                    {copy.delete}
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
          {!rows.length && (
            <EmptyRow
              columns={5}
              title={copy.emptyTitle}
              hint={copy.emptyHint}
            />
          )}
        </TableBody>
      </TablePanel>

      <FormDialog
        open={creating || editing !== null}
        onOpenChange={(open) => {
          if (!open) closeForm();
        }}
        title={creating ? copy.form.createTitle : copy.form.editTitle}
        description={
          creating
            ? copy.form.createDescription
            : copy.form.editDescription(editing?.code ?? "")
        }
        submitLabel={creating ? copy.form.createSubmit : copy.form.editSubmit}
        pending={create.isPending || update.isPending}
        errors={errors}
        onSubmit={submit}
      >
        <TextField
          label={copy.form.code}
          value={draft.code}
          onChange={(value) => setDraft((old) => ({ ...old, code: value }))}
          error={fieldError(
            copy.errors.codeRequired,
            copy.errors.codeFormat,
            copy.errors.codeTaken,
          )}
        />
        <TextField
          label={copy.form.name}
          value={draft.name}
          onChange={(value) => setDraft((old) => ({ ...old, name: value }))}
          error={fieldError(copy.errors.nameRequired, copy.errors.nameLength)}
        />
        <TextField
          label={copy.form.descriptionField}
          multiline
          value={draft.description}
          onChange={(value) =>
            setDraft((old) => ({ ...old, description: value }))
          }
        />
        <div className="space-y-1">
          <div className="flex min-h-11 items-center gap-3">
            <Checkbox
              id={activeId}
              checked={draft.isActive}
              aria-describedby={`${activeId}-hint`}
              onCheckedChange={(checked) =>
                setDraft((old) => ({ ...old, isActive: checked === true }))
              }
            />
            <Label htmlFor={activeId} className="min-h-11 flex-1 cursor-pointer">
              {copy.form.activeField}
            </Label>
          </div>
          <p id={`${activeId}-hint`} className="text-sm text-muted-foreground">
            {copy.form.activeHint}
          </p>
        </div>
      </FormDialog>

      <ConfirmAction
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) setPending(null);
        }}
        title={
          pending?.action === "delete"
            ? copy.confirm.deleteTitle
            : pending?.row.isActive
              ? copy.confirm.disableTitle
              : copy.confirm.enableTitle
        }
        description={
          !pending
            ? ""
            : pending.action === "delete"
              ? copy.confirm.deleteDescription(pending.row.name)
              : pending.row.isActive
                ? copy.confirm.disableDescription(pending.row.name)
                : copy.confirm.enableDescription(pending.row.name)
        }
        confirmLabel={
          pending?.action === "delete"
            ? copy.delete
            : pending?.row.isActive
              ? copy.disable
              : copy.enable
        }
        pending={toggle.isPending || remove.isPending}
        pendingLabel={
          pending?.action === "delete"
            ? copy.confirm.pendingDelete
            : copy.confirm.pendingSave
        }
        onConfirm={() => {
          if (!pending) return;
          if (pending.action === "delete") remove.mutate(pending.row.examTypeId);
          else toggle.mutate(pending.row);
        }}
      />
    </div>
  );
}
