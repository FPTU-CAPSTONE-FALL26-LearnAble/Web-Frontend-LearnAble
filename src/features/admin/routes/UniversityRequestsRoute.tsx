import { ExportExcelButton } from "@/components/workbench/ExportExcelButton";
import { fetchAllPages } from "@/api/pagination";
import { useDebouncedSearch } from "@/lib/useDebouncedSearch";
import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { ArrowRight } from "lucide-react";
import {
  contactStatuses,
  getContactRequests,
  parseRequestMessage,
  type ContactStatus,
} from "@/api/universityContact";
import { Button } from "@/shared/ui/primitives/button";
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
import { EmptyRow, FilterPanel, TablePanel, formatDate } from "../components/AdminSurfaces";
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

  return (
    <div className="space-y-6">
      <PageHeading
        title="University requests"
        description="Registrations sent from the public home page. Review each one, then set the university up."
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
              columns={5}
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
    </div>
  );
}
