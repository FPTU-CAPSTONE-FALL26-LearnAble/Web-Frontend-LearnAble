import { ExportExcelButton } from "@/components/workbench/ExportExcelButton";
import { useDebouncedSearch, useDebouncedValue } from "@/lib/useDebouncedSearch";
import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Megaphone, Plus } from "lucide-react";
import {
  archiveManagedNotification,
  createManagedNotification,
  deleteManagedNotification,
  getManagedNotifications,
  getNotificationRecipientCandidates,
  publishManagedNotification,
  updateManagedNotification,
  type ManagedNotification,
  type NotificationWriteInput,
} from "@/api/notifications";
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
import { PageHeading, StatusBadge } from "@/components/workbench/Workbench";
import { ChoiceField, TextField } from "@/components/workbench/Fields";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { adminKeys, useAdminWrite, useExpiredAdminSession } from "../api/useAdminData";
import { ConfirmAction, EmptyRow, FilterPanel, FormDialog, TablePanel } from "../components/AdminSurfaces";
import { formatDateTime } from "../components/SystemSurfaces";

/**
 * UC-61 / SCR-63 — System announcements. Built on the deployed notification
 * API: an announcement is a notification the admin writes as a draft, then
 * publishes to every account in LearnAble (audience `System`) or to chosen
 * accounts (`Users`). Publishing delivers it to each recipient's notification
 * list (UC-06); withdrawing archives it, which takes it out of those lists.
 *
 * The API has no publish time, so an announcement goes out when Publish is
 * pressed; there is no scheduled sending yet.
 */

const resource = "announcements";
const types = [
  { value: "GeneralAnnouncement", label: "General announcement" },
  { value: "SystemMaintenance", label: "System maintenance" },
] as const;
const typeLabel = (value: string) => types.find((type) => type.value === value)?.label ?? value;
const statusText: Record<string, string> = { Draft: "Draft", Published: "Published", Archived: "Withdrawn" };

type Draft = {
  title: string;
  content: string;
  notificationType: NotificationWriteInput["notificationType"];
  actionUrl: string;
  expiresAt: string;
  audience: "System" | "Users";
  userIds: string[];
};
const emptyDraft: Draft = {
  title: "",
  content: "",
  notificationType: "GeneralAnnouncement",
  actionUrl: "",
  expiresAt: "",
  audience: "System",
  userIds: [],
};

/** `datetime-local` wants local "yyyy-MM-ddTHH:mm". */
const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

export function validateAnnouncement(draft: Draft, now = new Date()): string[] {
  const found: string[] = [];
  if (!draft.title.trim()) found.push("Title is required.");
  else if (draft.title.trim().length > 250) found.push("Title can be at most 250 characters.");
  if (!draft.content.trim()) found.push("Content is required.");
  else if (draft.content.length > 20000) found.push("Content can be at most 20,000 characters.");
  const url = draft.actionUrl.trim();
  if (url && (!url.startsWith("/") || url.startsWith("//"))) found.push("Link must be a page in LearnAble, starting with /, for example /schedule.");
  if (draft.expiresAt && new Date(draft.expiresAt) <= now) found.push("Expiry must be in the future.");
  if (draft.audience === "Users" && !draft.userIds.length) found.push("Recipients: choose at least one account.");
  return found;
}

const toInput = (draft: Draft): NotificationWriteInput => ({
  title: draft.title.trim(),
  content: draft.content.trim(),
  notificationType: draft.notificationType,
  actionUrl: draft.actionUrl.trim() || null,
  expiresAt: draft.expiresAt ? new Date(draft.expiresAt).toISOString() : null,
  audience: draft.audience === "System"
    ? { type: "System", userIds: [], roles: [] }
    : { type: "Users", userIds: draft.userIds, roles: [] },
});

const audienceText = (row: ManagedNotification) =>
  row.audience.type === "System"
    ? "Everyone in LearnAble"
    : row.audience.type === "Users"
      ? `${row.audience.userIds.length} chosen account${row.audience.userIds.length === 1 ? "" : "s"}`
      : row.audience.type;

export function SystemAnnouncementsRoute() {
  useRouteAnnouncer("System announcements · LearnAble Admin", "System announcements");
  const { query, setQuery, search, searchNow, reset: resetSearch } = useDebouncedSearch(() => setPage(1));
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState("10");
  const [editing, setEditing] = useState<ManagedNotification | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [errors, setErrors] = useState<string[]>([]);
  const [candidateQuery, setCandidateQuery] = useState("");
  const [confirm, setConfirm] = useState<{ action: "publish" | "withdraw" | "delete"; row: ManagedNotification } | null>(null);

  const list = useQuery({ queryKey: adminKeys.list(resource), queryFn: () => getManagedNotifications() });
  useExpiredAdminSession(list.error);
  const all = list.data?.items ?? [];
  const filtered = all.filter(
    (row) =>
      (status === "all" || row.status === status) &&
      (!search || `${row.title} ${row.content}`.toLowerCase().includes(search.toLowerCase())),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / Number(size)));
  const rows = filtered.slice((page - 1) * Number(size), page * Number(size));

  const formOpen = creating || editing !== null;
  const candidateKeyword = useDebouncedValue(candidateQuery.trim());
  const candidates = useQuery({
    queryKey: adminKeys.list(resource, ["candidates", candidateKeyword]),
    queryFn: () => getNotificationRecipientCandidates(candidateKeyword),
    placeholderData: keepPreviousData,
    enabled: formOpen && draft.audience === "Users",
  });

  const close = () => {
    setCreating(false);
    setEditing(null);
    setDraft(emptyDraft);
    setErrors([]);
    setCandidateQuery("");
  };
  const create = useAdminWrite({
    resource,
    action: "Save announcement draft",
    mutationFn: () => createManagedNotification(toInput(draft)).then(() => undefined),
    onSuccess: close,
  });
  const update = useAdminWrite({
    resource,
    action: "Update announcement draft",
    mutationFn: () => updateManagedNotification(editing!.notificationId, editing!.revision, toInput(draft)).then(() => undefined),
    onSuccess: close,
  });
  const act = useAdminWrite<{ action: "publish" | "withdraw" | "delete"; row: ManagedNotification }>({
    resource,
    action: confirm ? { publish: "Publish announcement", withdraw: "Withdraw announcement", delete: "Delete draft" }[confirm.action] : "Announcement change",
    mutationFn: async ({ action, row }) => {
      if (action === "publish") await publishManagedNotification(row.notificationId, row.revision);
      else if (action === "withdraw") await archiveManagedNotification(row.notificationId, row.revision);
      else await deleteManagedNotification(row.notificationId, row.revision);
    },
    onSuccess: () => setConfirm(null),
    onError: () => setConfirm(null),
  });

  const submit = () => {
    const found = validateAnnouncement(draft);
    setErrors(found);
    if (found.length) return;
    if (editing) update.mutate();
    else create.mutate();
  };
  const set = <K extends keyof Draft>(key: K) => (value: Draft[K]) => setDraft((old) => ({ ...old, [key]: value }));
  const fieldError = (prefix: string) => errors.find((error) => error.startsWith(prefix));
  const toggleUser = (id: string, on: boolean) =>
    setDraft((old) => ({ ...old, userIds: on ? [...old.userIds, id] : old.userIds.filter((item) => item !== id) }));

  return (
    <div className="space-y-6">
      <PageHeading
        title="System announcements"
        description="News for LearnAble users. Publishing puts the announcement in each recipient's notifications; withdrawing takes it out again."
      >
        <Button
          onClick={() => {
            setDraft(emptyDraft);
            setErrors([]);
            setCreating(true);
          }}
        >
          <Plus aria-hidden />
          New announcement
        </Button>
      </PageHeading>

      <FilterPanel
        searchLabel="Search announcements"
        searchPlaceholder="Title or content"
        query={query}
        onQueryChange={setQuery}
        onSearch={() => {
          searchNow();
          setPage(1);
        }}
        onReset={() => {
          resetSearch();
          setStatus("all");
          setPage(1);
        }}
      >
        <ChoiceField
          label="Status"
          value={status}
          options={[
            { value: "all", label: "All statuses" },
            { value: "Draft", label: "Draft" },
            { value: "Published", label: "Published" },
            { value: "Archived", label: "Withdrawn" },
          ]}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
        />
      </FilterPanel>

      <TablePanel
        actions={
          <ExportExcelButton
            name="announcements"
            sheet="Announcements"
            disabled={list.isPending}
            load={() => filtered}
            columns={[
              { header: "Title", value: (row) => row.title },
              { header: "Content", value: (row) => row.content },
              { header: "Type", value: (row) => typeLabel(row.notificationType) },
              { header: "Recipients", value: (row) => audienceText(row) },
              { header: "Status", value: (row) => statusText[row.status] ?? row.status },
              { header: "Published", value: (row) => row.publishedAt ? formatDateTime(row.publishedAt) : "Not yet" },
              { header: "Expires", value: (row) => row.expiresAt ? formatDateTime(row.expiresAt) : "" },
            ]}
          />
        }
        heading="All announcements"
        shown={rows.length}
        total={filtered.length}
        noun="announcements"
        tableLabel="System announcements table"
        read={list}
        page={page}
        pages={pages}
        size={size}
        onPage={setPage}
        onSize={(value) => {
          setSize(value);
          setPage(1);
        }}
      >
        <TableHeader>
          <TableRow>
            <TableHead>Announcement</TableHead>
            <TableHead>Recipients</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Published</TableHead>
            <TableHead>Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.notificationId}>
              <TableCell className="min-w-72 max-w-md whitespace-normal">
                <p className="font-bold leading-relaxed">{row.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {typeLabel(row.notificationType)}
                  {row.expiresAt ? ` · until ${formatDateTime(row.expiresAt)}` : ""}
                </p>
              </TableCell>
              <TableCell className="whitespace-normal">{audienceText(row)}</TableCell>
              <TableCell>
                <StatusBadge
                  value={statusText[row.status] ?? row.status}
                  tone={row.status === "Published" ? "success" : row.status === "Draft" ? "warning" : "neutral"}
                />
              </TableCell>
              <TableCell>
                <span className="tabular-nums">{row.publishedAt ? formatDateTime(row.publishedAt) : "Not yet"}</span>
              </TableCell>
              <TableCell>
                <div className="flex flex-wrap gap-2">
                  {row.status === "Draft" && (
                    <>
                      <Button onClick={() => setConfirm({ action: "publish", row })}>
                        Publish<span className="sr-only"> {row.title}</span>
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setEditing(row);
                          setErrors([]);
                          setDraft({
                            title: row.title,
                            content: row.content,
                            notificationType: row.notificationType === "SystemMaintenance" ? "SystemMaintenance" : "GeneralAnnouncement",
                            actionUrl: row.actionUrl ?? "",
                            expiresAt: toLocalInput(row.expiresAt),
                            audience: row.audience.type === "Users" ? "Users" : "System",
                            userIds: row.audience.userIds,
                          });
                        }}
                      >
                        Edit<span className="sr-only"> {row.title}</span>
                      </Button>
                      <Button variant="ghost" onClick={() => setConfirm({ action: "delete", row })}>
                        Delete<span className="sr-only"> {row.title}</span>
                      </Button>
                    </>
                  )}
                  {row.status === "Published" && (
                    <Button variant="outline" onClick={() => setConfirm({ action: "withdraw", row })}>
                      Withdraw<span className="sr-only"> {row.title}</span>
                    </Button>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
          {!rows.length && (
            <EmptyRow
              columns={5}
              title={search || status !== "all" ? "No announcements match your filters." : "No announcements yet."}
              hint={search || status !== "all" ? "Try another search or status." : "Write the first one with New announcement."}
            />
          )}
        </TableBody>
      </TablePanel>

      <FormDialog
        open={formOpen}
        onOpenChange={(open) => {
          if (!open) close();
        }}
        title={editing ? "Edit announcement" : "New announcement"}
        description="It is saved as a draft. Nobody sees it until you publish it."
        submitLabel={editing ? "Save changes" : "Save draft"}
        pending={create.isPending || update.isPending}
        errors={errors}
        onSubmit={submit}
      >
        <TextField label="Title" required value={draft.title} onChange={set("title")} error={fieldError("Title")} />
        <TextField label="Content" required multiline value={draft.content} onChange={set("content")} error={fieldError("Content")} />
        <div className="grid gap-4 sm:grid-cols-2">
          <ChoiceField
            label="Type"
            value={draft.notificationType}
            options={types.map((type) => ({ value: type.value, label: type.label }))}
            onChange={(value) => set("notificationType")(value as Draft["notificationType"])}
          />
          <TextField
            label="Expires (optional)"
            type="datetime-local"
            value={draft.expiresAt}
            onChange={set("expiresAt")}
            error={fieldError("Expiry")}
          />
        </div>
        <TextField
          label="Link to a LearnAble page (optional)"
          placeholder="/schedule"
          value={draft.actionUrl}
          onChange={set("actionUrl")}
          error={fieldError("Link")}
        />
        <ChoiceField
          label="Recipients"
          value={draft.audience}
          options={[
            { value: "System", label: "Everyone in LearnAble" },
            { value: "Users", label: "Chosen accounts" },
          ]}
          onChange={(value) => set("audience")(value as Draft["audience"])}
        />
        {draft.audience === "Users" && (
          <fieldset className="space-y-3 rounded-lg border border-border p-3">
            <legend className="px-1 text-sm font-bold">
              Choose accounts ({draft.userIds.length} chosen)
            </legend>
            <TextField label="Search accounts" value={candidateQuery} onChange={setCandidateQuery} />
            {fieldError("Recipients") && <p className="text-sm font-bold text-destructive">{fieldError("Recipients")}</p>}
            <ul className="max-h-56 space-y-1 overflow-y-auto">
              {(candidates.data?.items ?? []).map((person) => {
                const id = `announce-user-${person.userId}`;
                return (
                  <li key={person.userId} className="flex min-h-11 items-center gap-3">
                    <Checkbox
                      id={id}
                      checked={draft.userIds.includes(person.userId)}
                      onCheckedChange={(checked) => toggleUser(person.userId, checked === true)}
                    />
                    <Label htmlFor={id}>
                      {person.name} · {person.role} · {person.email}
                    </Label>
                  </li>
                );
              })}
              {candidates.isPending ? <li className="text-sm text-muted-foreground">Loading accounts…</li> : null}
              {!candidates.isPending && !candidates.data?.items.length ? (
                <li className="text-sm text-muted-foreground">No accounts match.</li>
              ) : null}
            </ul>
          </fieldset>
        )}
      </FormDialog>

      <ConfirmAction
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
        title={
          confirm?.action === "publish"
            ? "Publish this announcement?"
            : confirm?.action === "withdraw"
              ? "Withdraw this announcement?"
              : "Delete this draft?"
        }
        description={
          confirm
            ? confirm.action === "publish"
              ? `"${confirm.row.title}" goes to ${audienceText(confirm.row).toLowerCase()} now, as a notification.`
              : confirm.action === "withdraw"
                ? `"${confirm.row.title}" disappears from every recipient's notification list.`
                : `"${confirm.row.title}" is deleted. It was never sent.`
            : ""
        }
        confirmLabel={confirm?.action === "publish" ? "Publish" : confirm?.action === "withdraw" ? "Withdraw" : "Delete"}
        pending={act.isPending}
        onConfirm={() => confirm && act.mutate(confirm)}
      />

      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Megaphone aria-hidden className="size-4" />
        Announcements go out when you press Publish; sending at a set time is not available yet.
      </p>
    </div>
  );
}
