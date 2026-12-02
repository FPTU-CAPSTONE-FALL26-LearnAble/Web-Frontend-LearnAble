import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router";
import { ArrowRight, CheckCircle2, ClipboardCheck, XCircle } from "lucide-react";
import {
  getContactRequest,
  parseRequestMessage,
  updateContactRequest,
  type ContactRequest,
  type ContactRequestUpdate,
} from "@/api/universityContact";
import { Button } from "@/shared/ui/primitives/button";
import { Card, CardContent } from "@/shared/ui/primitives/card";
import { Breadcrumb, PageHeading, ReadState } from "@/components/workbench/Workbench";
import { TextField } from "@/components/workbench/Fields";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { adminKeys, useAdminWrite, useExpiredAdminSession } from "../api/useAdminData";
import { ConfirmAction, FormDialog } from "../components/AdminSurfaces";
import { formatDateTime } from "../components/SystemSurfaces";
import {
  RequestStatusBadge,
  contactRequestResource,
  readAdminNote,
  statusLabels,
  writeAdminNote,
} from "../components/UniversityRequestSurfaces";

const listPath = "/admin/university-requests";

/** What the admin does next, for each status. */
const nextStep: Record<ContactRequest["status"], string> = {
  New: "Start the review when you begin checking this university, or reject the request if it is spam or the details are wrong.",
  InProgress: "Approve the request once the details are confirmed, or reject it with a reason.",
  Contacted: "Approved. Continue the setup checklist: create the university, add its Staff account and activate it.",
  Closed: "This request is closed. It stays here for reference and cannot be reopened.",
};

export function useContactRequest(requestId: string) {
  const query = useQuery({
    queryKey: adminKeys.list(contactRequestResource, ["detail", requestId]),
    queryFn: () => getContactRequest(requestId),
    enabled: Boolean(requestId),
  });
  useExpiredAdminSession(query.error);
  return query;
}

function Details({ title, rows }: { title: string; rows: [string, ReactNode][] }) {
  return (
    <Card>
      <CardContent>
        <h2 className="text-lg font-bold">{title}</h2>
        <dl className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-[minmax(10rem,auto)_1fr]">
          {rows.map(([term, value]) => (
            <div key={term} className="contents">
              <dt className="text-sm font-semibold text-muted-foreground">{term}</dt>
              <dd className="min-w-0 break-words">{value || <span className="text-muted-foreground">Not given</span>}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

/** FR-63 — one registration in full, with the actions its status allows. */
export function UniversityRequestDetailRoute() {
  const { requestId = "" } = useParams();
  const detail = useContactRequest(requestId);
  const row = detail.data;
  useRouteAnnouncer(
    `${row?.universityName ?? "University request"} · LearnAble Admin`,
    row?.universityName ?? "University request",
  );
  const [confirm, setConfirm] = useState<"review" | "approve" | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string[]>([]);

  const useStatusChange = (action: string) =>
    useAdminWrite<ContactRequestUpdate, ContactRequest>({
      resource: contactRequestResource,
      action,
      mutationFn: (body) => updateContactRequest(row!, body),
      onSuccess: () => {
        setConfirm(null);
        setRejecting(false);
        setReason("");
      },
      // 412 means someone else changed it: show them the current request.
      onError: () => void detail.refetch(),
    });
  const review = useStatusChange("Start review");
  const approve = useStatusChange("Approve request");
  const reject = useStatusChange("Reject request");

  if (!row) {
    return (
      <div className="space-y-6">
        <Breadcrumb parent="University requests" path={listPath} current="Request" />
        <ReadState pending={detail.isPending} error={detail.error} retry={() => void detail.refetch()} />
      </div>
    );
  }

  const details = parseRequestMessage(row.message);
  const note = readAdminNote(row.adminNote);
  const submitReject = () => {
    const text = reason.trim();
    const found = !text
      ? ["Enter the reason for rejecting this request. It is kept with the request."]
      : text.length > 1000
        ? ["Keep the reason to 1000 characters or fewer."]
        : [];
    setReasonError(found);
    if (found.length) return;
    reject.mutate({ status: "Closed", adminNote: writeAdminNote({ ...note, outcome: "Rejected", outcomeText: text }) });
  };

  return (
    <div className="space-y-6">
      <Breadcrumb parent="University requests" path={listPath} current={row.universityName} />
      <PageHeading
        title={row.universityName}
        description={`Sent ${formatDateTime(row.createdAt)} by ${row.contactName}.`}
      >
        {row.status === "New" && (
          <Button onClick={() => setConfirm("review")}>
            <ClipboardCheck aria-hidden />
            Start review
          </Button>
        )}
        {row.status === "InProgress" && (
          <Button onClick={() => setConfirm("approve")}>
            <CheckCircle2 aria-hidden />
            Approve
          </Button>
        )}
        {row.status === "Contacted" && (
          <Button asChild>
            <Link to={`${listPath}/${row.requestId}/setup`}>
              Continue setup
              <ArrowRight aria-hidden />
            </Link>
          </Button>
        )}
        {(row.status === "New" || row.status === "InProgress") && (
          <Button
            variant="outline"
            onClick={() => {
              setReason("");
              setReasonError([]);
              setRejecting(true);
            }}
          >
            <XCircle aria-hidden />
            Reject
          </Button>
        )}
      </PageHeading>

      <Card>
        <CardContent>
          <h2 className="admin-kicker">Status</h2>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <RequestStatusBadge row={row} />
            <span className="text-sm text-muted-foreground">Last updated {formatDateTime(row.updatedAt)}</span>
          </div>
          {note.outcome && note.outcomeText && (
            <p className="mt-3">
              <span className="font-bold">{note.outcome === "Rejected" ? "Reason:" : "Result:"}</span> {note.outcomeText}
            </p>
          )}
          <p className="mt-3 text-sm text-muted-foreground">{nextStep[row.status]}</p>
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Details
          title="University"
          rows={[
            ["Name", row.universityName],
            ["Code or short name", details.universityCode],
            ["Address", details.address],
            [
              "Website",
              details.website && (
                <a href={details.website} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                  {details.website}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              ),
            ],
          ]}
        />
        <Details
          title="Contact person"
          rows={[
            ["Full name", row.contactName],
            ["Position or department", details.contactPosition],
            [
              "Email",
              <a href={`mailto:${row.contactEmail}`} className="underline underline-offset-4">
                {row.contactEmail}
              </a>,
            ],
            [
              "Phone",
              <a href={`tel:${row.contactPhone}`} className="underline underline-offset-4">
                {row.contactPhone}
              </a>,
            ],
          ]}
        />
        <Details
          title="What they need"
          rows={[
            ["Expected visually impaired students", details.expectedStudents],
            ["Subjects", details.subjects],
            ["Agreed to be contacted", details.consent ? "Yes" : "Not stated"],
          ]}
        />
        <Card>
          <CardContent>
            <h2 className="text-lg font-bold">Message</h2>
            <p className="mt-3 whitespace-pre-wrap break-words">
              {details.notes || <span className="text-muted-foreground">No further message.</span>}
            </p>
            {note.notes && (
              <>
                <h3 className="mt-5 text-sm font-bold">Admin note</h3>
                <p className="mt-1 whitespace-pre-wrap break-words">{note.notes}</p>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <section aria-labelledby="history-heading" className="space-y-3">
        <h2 id="history-heading" className="text-lg font-bold">
          History
        </h2>
        <ol className="space-y-3 border-l-2 border-border pl-5">
          <li>
            <p className="font-bold">Sent from the home page</p>
            <p className="text-sm text-muted-foreground">
              {formatDateTime(row.createdAt)} · {row.contactName}
            </p>
          </li>
          {row.updatedAt !== row.createdAt && (
            <li>
              <p className="font-bold">Moved to {statusLabels[row.status]}</p>
              <p className="text-sm text-muted-foreground">
                {formatDateTime(row.updatedAt)} · by an administrator
              </p>
            </li>
          )}
        </ol>
        <p className="text-sm text-muted-foreground">
          The server keeps the latest change here; every earlier change is in the system audit log.
        </p>
      </section>

      <ConfirmAction
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
        title={confirm === "approve" ? "Approve this request?" : "Start reviewing this request?"}
        description={
          confirm === "approve"
            ? `${row.universityName} moves to Setting up, and the setup checklist opens: create the university, add its Staff account, then activate it.`
            : `${row.universityName} moves to In review, so other admins know you are handling it.`
        }
        confirmLabel={confirm === "approve" ? "Approve" : "Start review"}
        pending={review.isPending || approve.isPending}
        onConfirm={() =>
          confirm === "approve"
            ? approve.mutate({ status: "Contacted", adminNote: writeAdminNote(note) })
            : review.mutate({ status: "InProgress", adminNote: writeAdminNote(note) })
        }
      />

      <FormDialog
        open={rejecting}
        onOpenChange={(open) => {
          if (!open) setRejecting(false);
        }}
        title="Reject this request?"
        description={`The request from ${row.universityName} is closed and cannot be reopened. LearnAble does not email the contact person yet, so send them this reason yourself.`}
        submitLabel="Reject request"
        pending={reject.isPending}
        errors={reasonError}
        onSubmit={submitReject}
      >
        <TextField
          label="Reason for rejecting"
          multiline
          value={reason}
          onChange={setReason}
          error={reasonError[0]}
        />
      </FormDialog>
    </div>
  );
}
