import { ExportExcelButton } from "@/components/workbench/ExportExcelButton";
import { fetchAllPages } from "@/api/pagination";
import { useDebouncedSearch } from "@/lib/useDebouncedSearch";
import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { ArrowRight, ListChecks } from "lucide-react";
import {
  contactStatuses,
  getContactRequests,
  parseRequestMessage,
  type ContactRequest,
  type ContactStatus,
} from "@/api/universityContact";
import { Button } from "@/shared/ui/primitives/button";
import { Checkbox } from "@/shared/ui/primitives/checkbox";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/primitives/table";
import { PageHeading } from "@/components/workbench/Workbench";
import { ChoiceField } from "@/components/workbench/Fields";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { adminKeys, useExpiredAdminSession } from "../api/useAdminData";
import { canSetUpInBulk } from "../bulkUniversitySetup";
import { EmptyRow, FilterPanel, TablePanel, formatDate } from "../components/AdminSurfaces";
import { BulkSetupDialog } from "../components/BulkSetupDialog";
import {
  RequestStatusBadge,
  contactRequestResource,
  statusLabels,
} from "../components/UniversityRequestSurfaces";

/** FR-63 — every registration a university sent from the home page, newest first. */
export function UniversityRequestsRoute() {
  useRouteAnnouncer("University requests · LearnAble Admin", "University requests");
  const { query, setQuery, search, searchNow, reset: resetSearch } = useDebouncedSearch(() => setPage(1));
  const [status, setStatus] = useState<"all" | ContactStatus>("all");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState("10");

  const list = useQuery({
    placeholderData: keepPreviousData,
    queryKey: adminKeys.list(contactRequestResource, ["list", search, status, page, size]),
    queryFn: () =>
      getContactRequests({
        Search: search || undefined,
        Status: status === "all" ? undefined : status,
        PageNumber: page,
        PageSize: Number(size),
      }),
  });
  useExpiredAdminSession(list.error);
  const rows = list.data?.items ?? [];

  // Ticked requests are kept whole, so a selection survives a change of page or filter.
  const [selected, setSelected] = useState<Record<string, ContactRequest>>({});
  const [settingUp, setSettingUp] = useState(false);
  const chosen = Object.values(selected);
  const eligible = rows.filter(canSetUpInBulk);
  const allTicked = eligible.length > 0 && eligible.every((row) => selected[row.requestId]);
  const tick = (row: ContactRequest, on: boolean) =>
    setSelected((old) => {
      const next = { ...old };
      if (on) next[row.requestId] = row;
      else delete next[row.requestId];
      return next;
    });

  return (
    <div className="space-y-6">
      <PageHeading
        title="University requests"
        description="Registrations sent from the public home page. Review each one, then set the university up. To handle several at once, tick them and choose Approve and set up selected."
      />

      <FilterPanel
        searchLabel="Search requests"
        searchPlaceholder="University name or contact email"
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
            ...contactStatuses.map((value) => ({ value, label: statusLabels[value] })),
          ]}
          onChange={(value) => {
            setStatus(value as "all" | ContactStatus);
            setPage(1);
          }}
        />
      </FilterPanel>

      <TablePanel
        actions={
          <>
          <Button type="button" disabled={!chosen.length} onClick={() => setSettingUp(true)}>
            <ListChecks aria-hidden />
            Approve and set up selected ({chosen.length})
          </Button>
          <ExportExcelButton
            name="university-requests"
            sheet="University requests"
            disabled={list.isPending}
            load={() =>
              fetchAllPages((PageNumber, PageSize) =>
                getContactRequests({ Search: search || undefined, Status: status === "all" ? undefined : status, PageNumber, PageSize }),
              ).then((result) => result.items)}
            columns={[
              { header: "University", value: (row) => row.universityName },
              { header: "University code", value: (row) => parseRequestMessage(row.message).universityCode },
              { header: "Contact person", value: (row) => row.contactName },
              { header: "Contact email", value: (row) => row.contactEmail },
              { header: "Sent", value: (row) => formatDate(row.createdAt) },
              { header: "Status", value: (row) => row.status },
            ]}
          />
          </>
        }
        heading="All requests"
        shown={rows.length}
        total={list.data?.totalCount ?? 0}
        noun="requests"
        tableLabel="University requests table"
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
            <TableHead className="w-14">
              <div className="flex min-h-11 min-w-11 items-center justify-center">
                <Checkbox
                  className="size-5 after:-inset-3"
                  aria-label="Select every request on this page that can be set up"
                  checked={allTicked}
                  disabled={!eligible.length}
                  onCheckedChange={(value) => eligible.forEach((row) => tick(row, value === true))}
                />
              </div>
            </TableHead>
            <TableHead>University</TableHead>
            <TableHead>Contact person</TableHead>
            <TableHead>Sent</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const code = parseRequestMessage(row.message).universityCode;
            return (
              <TableRow key={row.requestId}>
                <TableCell>
                  <div className="flex min-h-11 min-w-11 items-center justify-center">
                    <Checkbox
                      className="size-5 after:-inset-3"
                      aria-label={
                        canSetUpInBulk(row)
                          ? `Select request from ${row.universityName}`
                          : `Request from ${row.universityName} cannot be selected: it is closed or its university already exists`
                      }
                      checked={Boolean(selected[row.requestId])}
                      disabled={!canSetUpInBulk(row)}
                      onCheckedChange={(value) => tick(row, value === true)}
                    />
                  </div>
                </TableCell>
                <TableCell className="min-w-64 max-w-md whitespace-normal">
                  <p className="font-bold leading-relaxed">{row.universityName}</p>
                  {code && <p className="mt-1 text-xs text-muted-foreground">Code: {code}</p>}
                </TableCell>
                <TableCell className="whitespace-normal">
                  <p>{row.contactName}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{row.contactEmail}</p>
                </TableCell>
                <TableCell>
                  <span className="tabular-nums">{formatDate(row.createdAt)}</span>
                </TableCell>
                <TableCell>
                  <RequestStatusBadge row={row} />
                </TableCell>
                <TableCell>
                  <Button asChild variant="outline">
                    <Link to={`/admin/university-requests/${row.requestId}`}>
                      Open
                      <span className="sr-only"> request from {row.universityName}</span>
                      <ArrowRight aria-hidden />
                    </Link>
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
          {!rows.length && (
            <EmptyRow
              columns={6}
              title={search || status !== "all" ? "No requests match your filters." : "No university has sent a request yet."}
              hint={
                search || status !== "all"
                  ? "Try another search or status."
                  : "Requests sent from the home page appear here as New."
              }
            />
          )}
        </TableBody>
      </TablePanel>

      {settingUp && chosen.length > 0 && (
        <BulkSetupDialog
          rows={chosen}
          onClose={(finished) => {
            setSettingUp(false);
            if (finished) setSelected({});
          }}
        />
      )}
    </div>
  );
}
