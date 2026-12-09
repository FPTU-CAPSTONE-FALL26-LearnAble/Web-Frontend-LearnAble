import { TopicsImport } from "../components/CatalogImports";
import { ExportExcelButton } from "@/components/workbench/ExportExcelButton";
import { fetchAllPages } from "@/api/pagination";
import { useDebouncedSearch } from "@/lib/useDebouncedSearch";
import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CheckCircle2, ListTree, Plus, PowerOff } from "lucide-react";
import {
  createTopic,
  getAdminTopics,
  setTopicActive,
  updateTopic,
  type AdminTopic,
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
import {
  adminKeys,
  subjectLabel,
  useAdminWrite,
  useExpiredAdminSession,
  useSubjectOptions,
} from "../api/useAdminData";
import {
  ConfirmAction,
  EmptyRow,
  FilterPanel,
  FormDialog,
  TablePanel,
  formatDate,
} from "../components/AdminSurfaces";

type Draft = {
  subjectId: string;
  topicCode: string;
  topicName: string;
  description: string;
};
const emptyDraft: Draft = {
  subjectId: "",
  topicCode: "",
  topicName: "",
  description: "",
};

/**
 * The topic list. Only Lecturers may create topics (the Backend refuses Staff),
 * so the New topic form and the Excel import are offered to Lecturers; Staff can
 * edit topics and switch them on or off.
 */
export function TopicsRoute({ canCreate = false }: { canCreate?: boolean } = {}) {
  useRouteAnnouncer("Topics · LearnAble", "Topics");
  const { query, setQuery, search, searchNow, reset: resetSearch } = useDebouncedSearch(() => setPage(1));
  const [subject, setSubject] = useState("all");
  const [active, setActive] = useState("all");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState("10");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<AdminTopic | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [errors, setErrors] = useState<string[]>([]);
  const [toggling, setToggling] = useState<AdminTopic | null>(null);

  const subjects = useSubjectOptions();
  const subjectRows = subjects.data?.items ?? [];

  const list = useQuery({
    placeholderData: keepPreviousData,
    queryKey: adminKeys.list("topics", [
      search,
      subject,
      active,
      page,
      size,
    ]),
    queryFn: () =>
      getAdminTopics({
        SearchTerm: search,
        SubjectId: subject === "all" ? undefined : subject,
        IsActive: active === "all" ? undefined : active === "active",
        PageNumber: page,
        PageSize: Number(size),
      }),
  });
  useExpiredAdminSession(list.error);
  const rows = list.data?.items ?? [];

  const closeForm = () => {
    setCreating(false);
    setEditing(null);
    setDraft(emptyDraft);
    setErrors([]);
  };
  const create = useAdminWrite({
    resource: "topics",
    action: "Create topic",
    mutationFn: () =>
      createTopic({
        subjectId: draft.subjectId,
        topicCode: draft.topicCode.trim(),
        topicName: draft.topicName.trim(),
        description: draft.description.trim() || null,
      }),
    onSuccess: closeForm,
  });
  const update = useAdminWrite({
    resource: "topics",
    action: "Update topic",
    mutationFn: () =>
      updateTopic(editing!.topicId, {
        topicName: draft.topicName.trim(),
        description: draft.description.trim() || null,
      }),
    onSuccess: closeForm,
  });
  const toggle = useAdminWrite<{ id: string; next: boolean }>({
    resource: "topics",
    action: "Topic status change",
    mutationFn: ({ id, next }) => setTopicActive(id, next),
    onSuccess: () => setToggling(null),
  });

  const submit = () => {
    const found: string[] = [];
    if (creating && !draft.subjectId) found.push("Subject is required.");
    if (creating && !draft.topicCode.trim())
      found.push("Topic code is required.");
    if (!draft.topicName.trim()) found.push("Topic name is required.");
    setErrors(found);
    if (found.length) return;
    if (creating) create.mutate();
    else update.mutate();
  };
  const reset = () => {
    resetSearch();
    setSubject("all");
    setActive("all");
    setPage(1);
  };
  const activeCount = rows.filter((row) => row.isActive).length;

  return (
    <div className="space-y-6">
      <PageHeading
        title="Topics"
        description={
          canCreate
            ? "The smallest unit of the catalogue. Questions and learning materials are filed against a topic."
            : "The smallest unit of the catalogue. Lecturers add topics; here you can edit them and switch them on or off."
        }
      >
        {canCreate ? <Button
          disabled={!subjectRows.length}
          onClick={() => {
            setDraft(emptyDraft);
            setErrors([]);
            setCreating(true);
          }}
        >
          <Plus aria-hidden />
          New topic
        </Button> : null}
      </PageHeading>
      {!subjects.isPending && !subjects.error && !subjectRows.length && (
        <p
          role="status"
          className="rounded-xl border border-warning-foreground/30 bg-warning p-4 text-sm text-warning-foreground"
        >
          Create a subject first — every topic belongs to one.
        </p>
      )}

      <section
        aria-label="Topic summary"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
      >
        <SummaryCard
          label="Total topics"
          value={list.data?.totalCount ?? "Not available"}
          detail="Matching your current query"
          icon={<ListTree aria-hidden className="size-5" />}
        />
        <SummaryCard
          label="Active on this page"
          value={activeCount}
          detail={`Of ${rows.length} rows shown`}
          icon={<CheckCircle2 aria-hidden className="size-5" />}
        />
        <SummaryCard
          label="Inactive on this page"
          value={rows.length - activeCount}
          detail="Existing questions stay readable"
          icon={<PowerOff aria-hidden className="size-5" />}
        />
      </section>

      <FilterPanel
        searchLabel="Search topics"
        searchPlaceholder="Search by topic code or name"
        query={query}
        onQueryChange={setQuery}
        onSearch={() => {
          searchNow();
          setPage(1);
        }}
        onReset={reset}
      >
        <ChoiceField
          label="Subject"
          value={subject}
          options={[
            { value: "all", label: "All subjects" },
            ...subjectRows.map((row) => ({
              value: row.subjectId,
              label: `${row.subjectCode} · ${row.subjectNameEn}`,
            })),
          ]}
          onChange={(value) => {
            setSubject(value);
            setPage(1);
          }}
        />
        <ChoiceField
          label="Status"
          value={active}
          options={[
            { value: "all", label: "All statuses" },
            { value: "active", label: "Active only" },
            { value: "inactive", label: "Inactive only" },
          ]}
          onChange={(value) => {
            setActive(value);
            setPage(1);
          }}
        />
      </FilterPanel>
      <ReadState
        pending={subjects.isPending}
        error={subjects.error}
        retry={() => void subjects.refetch()}
      />

      <TablePanel
        actions={
          <>
          {canCreate ? <TopicsImport /> : null}
          <ExportExcelButton
            name="topics"
            sheet="Topics"
            disabled={list.isPending}
            load={() =>
              fetchAllPages((PageNumber, PageSize) =>
                getAdminTopics({ SearchTerm: search, SubjectId: subject === "all" ? undefined : subject, IsActive: active === "all" ? undefined : active === "active", PageNumber, PageSize }),
              ).then((result) => result.items)}
            columns={[
              { header: "Code", value: (row) => row.topicCode },
              { header: "Topic", value: (row) => row.topicName },
              { header: "Description", value: (row) => row.description },
              { header: "Subject", value: (row) => subjectLabel(subjectRows, row.subjectId) ?? "Not available" },
              { header: "Status", value: (row) => row.isActive ? "Active" : "Inactive" },
              { header: "Last updated", value: (row) => formatDate(row.updatedAt) },
            ]}
          />
          </>
        }
        heading="All topics"
        shown={rows.length}
        total={list.data?.totalCount ?? 0}
        noun="topics"
        tableLabel="Topics table"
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
            <TableHead>Code</TableHead>
            <TableHead>Topic</TableHead>
            <TableHead>Subject</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Last updated</TableHead>
            <TableHead>Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.topicId}>
              <TableCell><span className="font-bold">{row.topicCode}</span></TableCell>
              <TableCell className="min-w-72 max-w-md whitespace-normal">
                <p className="font-bold leading-relaxed">{row.topicName}</p>
                {row.description && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {row.description}
                  </p>
                )}
              </TableCell>
              <TableCell className="min-w-44 whitespace-normal">
                {subjectLabel(subjectRows, row.subjectId) ?? "Not available"}
              </TableCell>
              <TableCell>
                <StatusBadge
                  value={row.isActive ? "Active" : "Inactive"}
                  tone={row.isActive ? "success" : "neutral"}
                />
              </TableCell>
              <TableCell><span className="tabular-nums">{formatDate(row.updatedAt)}</span></TableCell>
              <TableCell>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() => {
                      setEditing(row);
                      setErrors([]);
                      setDraft({
                        subjectId: row.subjectId,
                        topicCode: row.topicCode,
                        topicName: row.topicName,
                        description: row.description ?? "",
                      });
                    }}
                  >
                    Edit
                  </Button>
                  <Button variant="ghost" onClick={() => setToggling(row)}>
                    {row.isActive ? "Deactivate" : "Activate"}
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
          {!rows.length && (
            <EmptyRow
              columns={6}
              title="No topics match your filters."
              hint="Try another search, or add a topic to a subject."
            />
          )}
        </TableBody>
      </TablePanel>

      <FormDialog
        open={creating || editing !== null}
        onOpenChange={(open) => {
          if (!open) closeForm();
        }}
        title={creating ? "New topic" : "Edit topic"}
        description={
          creating
            ? "The subject and topic code are permanent once created."
            : `Update ${editing?.topicCode ?? ""}. Subject and code cannot be changed.`
        }
        submitLabel={creating ? "Create topic" : "Save changes"}
        pending={create.isPending || update.isPending}
        errors={errors}
        onSubmit={submit}
      >
        <ChoiceField
          label="Subject of topic"
          value={draft.subjectId}
          placeholder="Select a subject"
          disabled={!creating}
          options={subjectRows.map((row) => ({
            value: row.subjectId,
            label: `${row.subjectCode} · ${row.subjectNameEn}`,
          }))}
          onChange={(value) =>
            setDraft((old) => ({ ...old, subjectId: value }))
          }
        />
        <TextField
          label="Topic code"
          value={draft.topicCode}
          disabled={!creating}
          onChange={(value) =>
            setDraft((old) => ({ ...old, topicCode: value }))
          }
          error={
            errors.some((e) => e.startsWith("Topic code"))
              ? "Topic code is required."
              : undefined
          }
        />
        <TextField
          label="Topic name"
          value={draft.topicName}
          onChange={(value) =>
            setDraft((old) => ({ ...old, topicName: value }))
          }
          error={
            errors.some((e) => e.startsWith("Topic name"))
              ? "Topic name is required."
              : undefined
          }
        />
        <TextField
          label="Topic description"
          value={draft.description}
          multiline
          onChange={(value) =>
            setDraft((old) => ({ ...old, description: value }))
          }
        />
      </FormDialog>

      <ConfirmAction
        open={toggling !== null}
        onOpenChange={(open) => {
          if (!open) setToggling(null);
        }}
        title={toggling?.isActive ? "Deactivate topic?" : "Activate topic?"}
        description={
          toggling?.isActive
            ? `${toggling?.topicName} will stop appearing in lecturer topic selectors. Questions and materials already filed against it stay readable.`
            : `${toggling?.topicName} will appear in lecturer topic selectors again.`
        }
        confirmLabel={toggling?.isActive ? "Deactivate" : "Activate"}
        onConfirm={() =>
          toggling &&
          toggle.mutate({ id: toggling.topicId, next: !toggling.isActive })
        }
      />
    </div>
  );
}
