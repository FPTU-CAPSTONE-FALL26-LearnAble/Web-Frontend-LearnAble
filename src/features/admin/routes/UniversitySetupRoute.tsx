import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router";
import { Circle, CircleCheck, KeyRound, Mail, Power } from "lucide-react";
import {
  createUniversity,
  createUser,
  getAdminUsers,
  getUniversities,
  setUniversityActive,
  updateUniversity,
  type University,
} from "@/api/admin";
import {
  parseRequestMessage,
  updateContactRequest,
  type ContactRequest,
} from "@/api/universityContact";
import { Alert, AlertDescription, AlertTitle } from "@/shared/ui/primitives/alert";
import { Button } from "@/shared/ui/primitives/button";
import { Breadcrumb, PageHeading, ReadState, StatusBadge } from "@/components/workbench/Workbench";
import { TextField } from "@/components/workbench/Fields";
import { useRouteAnnouncer } from "@/shared/a11y/useRouteAnnouncer";
import { cn } from "@/lib/utils";
import { adminKeys, useAdminWrite, useExpiredAdminSession } from "../api/useAdminData";
import { ConfirmAction, FormDialog } from "../components/AdminSurfaces";
import {
  contactRequestResource,
  readAdminNote,
  writeAdminNote,
  type AdminNote,
} from "../components/UniversityRequestSurfaces";
import { useContactRequest } from "./UniversityRequestDetailRoute";

const listPath = "/admin/university-requests";
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TEMP_PASSWORD_MIN = 8;
const optional = (value: string) => value.trim() || null;

/** A readable temporary password: no look-alike characters, at least one of each kind. */
export function temporaryPassword(random: (max: number) => number = (max) => crypto.getRandomValues(new Uint32Array(1))[0] % max) {
  const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnpqrstuvwxyz", "23456789", "!@#$%"];
  const pick = (set: string) => set[random(set.length)];
  const chars = [...sets.map(pick), ...Array.from({ length: 8 }, () => pick(sets.slice(0, 3).join("")))];
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = random(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

function Step({
  number,
  title,
  done,
  current,
  locked,
  children,
}: {
  number: number;
  title: string;
  done: boolean;
  current: boolean;
  locked?: string;
  children: ReactNode;
}) {
  const Icon = done ? CircleCheck : Circle;
  return (
    <section
      aria-labelledby={`setup-step-${number}`}
      className={cn("rounded-2xl border p-5", current ? "border-primary border-2" : "border-border")}
    >
      <h2 id={`setup-step-${number}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-lg font-bold">
        <Icon aria-hidden className="size-5 shrink-0" />
        Step {number} of 4: {title}{" "}
        <StatusBadge value={done ? "Done" : "Not done"} tone={done ? "success" : "neutral"} />
      </h2>
      <div className="mt-4 space-y-4">
        {locked ? <p className="text-sm text-muted-foreground">{locked}</p> : children}
      </div>
    </section>
  );
}

/**
 * FR-64 — after approval, the admin opens the university to LearnAble: create
 * it, give it a Staff account, hand over the sign-in details, then activate
 * it. Each step's state comes from the server (the university, its Staff
 * accounts, and lines in the request's admin note), so any admin can leave
 * and carry on where the last one stopped.
 */
export function UniversitySetupRoute() {
  const { requestId = "" } = useParams();
  const navigate = useNavigate();
  const detail = useContactRequest(requestId);
  const row = detail.data;
  useRouteAnnouncer(
    `Set up ${row?.universityName ?? "university"} · LearnAble Admin`,
    `Set up ${row?.universityName ?? "university"}`,
  );
  const details = row ? parseRequestMessage(row.message) : null;
  const note = readAdminNote(row?.adminNote);
  const code = note.universityCode ?? details?.universityCode ?? "";

  const universities = useQuery({
    queryKey: adminKeys.list("universities", ["setup", code]),
    queryFn: () => getUniversities({ SearchTerm: code, PageSize: 20 }),
    enabled: Boolean(row && code),
  });
  useExpiredAdminSession(universities.error);
  const matches = universities.data?.items ?? [];
  const linked = note.universityId ? matches.find((u) => u.universityId === note.universityId) : undefined;
  const sameCode = matches.find((u) => u.code.toLowerCase() === code.toLowerCase());
  const university = linked;

  const staff = useQuery({
    queryKey: adminKeys.list("users", ["setup-staff", university?.universityId]),
    queryFn: () => getAdminUsers({ Role: "Staff", UniversityId: university!.universityId, PageSize: 100 }),
    enabled: Boolean(university),
  });
  useExpiredAdminSession(staff.error);
  const staffRows = staff.data?.items ?? [];

  /* -------------------------------------------------------------- writes */
  const saveNote = (current: ContactRequest, next: AdminNote, status: ContactRequest["status"] = "Contacted") =>
    updateContactRequest(current, { status, adminNote: writeAdminNote(next) });

  const [universityDraft, setUniversityDraft] = useState<Record<string, string> | null>(null);
  const [universityErrors, setUniversityErrors] = useState<string[]>([]);
  const [editing, setEditing] = useState(false);
  const draftValue = (key: string, fallback: string) => universityDraft?.[key] ?? fallback;
  const setDraft = (key: string) => (value: string) => setUniversityDraft((old) => ({ ...(old ?? {}), [key]: value }));

  const createAndLink = useAdminWrite<{ code: string; body: Parameters<typeof createUniversity>[0] }>({
    resource: contactRequestResource,
    action: "Create university",
    alsoInvalidate: ["universities"],
    mutationFn: async ({ code: newCode, body }) => {
      await createUniversity(body);
      const found = (await getUniversities({ SearchTerm: newCode, PageSize: 20 })).items.find(
        (u) => u.code.toLowerCase() === newCode.toLowerCase(),
      );
      if (!found) throw new Error("The university was created but could not be found again. Reload the page.");
      // It stays closed to sign-in until step 4.
      if (found.status === "Active") await setUniversityActive(found.universityId, false);
      await saveNote(row!, { ...note, universityId: found.universityId, universityCode: found.code });
    },
    onSuccess: () => setUniversityDraft(null),
  });
  const link = useAdminWrite<University>({
    resource: contactRequestResource,
    action: "Link university",
    mutationFn: async (existing) => {
      await saveNote(row!, { ...note, universityId: existing.universityId, universityCode: existing.code });
    },
  });
  const editUniversity = useAdminWrite({
    resource: contactRequestResource,
    action: "Update university",
    alsoInvalidate: ["universities"],
    mutationFn: () =>
      updateUniversity(university!.universityId, {
        name: draftValue("name", university!.name).trim(),
        shortName: optional(draftValue("shortName", university!.shortName ?? "")),
        address: optional(draftValue("address", university!.address ?? "")),
        phone: optional(draftValue("phone", university!.phone ?? "")),
        contactEmail: optional(draftValue("contactEmail", university!.contactEmail ?? "")),
      }),
    onSuccess: () => {
      setEditing(false);
      setUniversityDraft(null);
    },
  });

  const [staffDraft, setStaffDraft] = useState<Record<string, string> | null>(null);
  const [staffErrors, setStaffErrors] = useState<string[]>([]);
  const [created, setCreated] = useState<{ name: string; email: string; password: string } | null>(null);
  const addStaff = useAdminWrite<{ fullName: string; email: string; phone: string | null; userCode: string; password: string }>({
    resource: "users",
    action: "Create Staff account",
    mutationFn: async (body) => {
      await createUser({ ...body, universityId: university!.universityId, role: "Staff" });
    },
    onSuccess: () => setStaffDraft(null),
  });
  const markSent = useAdminWrite({
    resource: contactRequestResource,
    action: "Mark sign-in details as sent",
    mutationFn: async () => {
      await saveNote(row!, { ...note, signInDetailsSent: true });
    },
  });
  const [activating, setActivating] = useState(false);
  const activate = useAdminWrite({
    resource: contactRequestResource,
    action: "Activate university",
    alsoInvalidate: ["universities"],
    mutationFn: async () => {
      await setUniversityActive(university!.universityId, true);
      await saveNote(
        row!,
        { ...note, outcome: "Completed", outcomeText: `${university!.code} activated with ${staffRows.length} Staff account${staffRows.length === 1 ? "" : "s"}.` },
        "Closed",
      );
    },
    onSuccess: () => navigate(`${listPath}/${requestId}`),
  });

  if (!row || !details) {
    return (
      <div className="space-y-6">
        <Breadcrumb parent="University requests" path={listPath} current="Setup" />
        <ReadState pending={detail.isPending} error={detail.error} retry={() => void detail.refetch()} />
      </div>
    );
  }

  const detailPath = `${listPath}/${row.requestId}`;
  if (row.status !== "Contacted") {
    return (
      <div className="space-y-6">
        <Breadcrumb parent="University requests" path={listPath} current={row.universityName} />
        <PageHeading title={`Set up ${row.universityName}`} description="Setup opens after the request is approved." />
        <Alert>
          <AlertTitle>{row.status === "Closed" ? "This request is closed" : "Approve the request first"}</AlertTitle>
          <AlertDescription>
            {row.status === "Closed"
              ? "Setup is finished or the request was rejected, so there is nothing left to do here."
              : "Review and approve the request; the setup checklist opens after that."}
            <Button asChild variant="outline" className="mt-3">
              <Link to={detailPath}>Back to the request</Link>
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const steps = [Boolean(university), staffRows.length > 0, note.signInDetailsSent];
  const current = steps.findIndex((done) => !done);
  const missing = [
    !steps[0] && "Create the university (step 1).",
    !steps[1] && "Create at least one Staff account (step 2).",
    !steps[2] && "Send the sign-in details and mark them as sent (step 3).",
  ].filter(Boolean) as string[];

  const submitUniversity = () => {
    const values = {
      code: draftValue("code", code).trim(),
      name: draftValue("name", row.universityName).trim(),
      shortName: draftValue("shortName", details.universityCode),
      address: draftValue("address", details.address),
      phone: draftValue("phone", ""),
      contactEmail: draftValue("contactEmail", row.contactEmail).trim(),
    };
    const found: string[] = [];
    if (!values.code) found.push("University code is required.");
    if (!values.name) found.push("University name is required.");
    if (values.contactEmail && !emailPattern.test(values.contactEmail)) found.push("Contact email must be a valid address.");
    setUniversityErrors(found);
    if (found.length) return;
    createAndLink.mutate({
      code: values.code,
      body: {
        code: values.code,
        name: values.name,
        shortName: optional(values.shortName),
        address: optional(values.address),
        phone: optional(values.phone),
        contactEmail: optional(values.contactEmail),
      },
    });
  };

  const staffValue = (key: string, fallback: string) => staffDraft?.[key] ?? fallback;
  const firstStaff = staffRows.length === 0;
  const staffDefaults = {
    fullName: firstStaff ? row.contactName : "",
    email: firstStaff ? row.contactEmail : "",
    phone: firstStaff ? row.contactPhone : "",
    userCode: `${university?.code ?? code}-STAFF${staffRows.length + 1}`.toUpperCase(),
    password: "",
  };
  const submitStaff = () => {
    const values = Object.fromEntries(
      Object.entries(staffDefaults).map(([key, fallback]) => [key, staffValue(key, fallback).trim()]),
    ) as typeof staffDefaults;
    const found: string[] = [];
    if (!values.fullName) found.push("Full name is required.");
    if (!emailPattern.test(values.email)) found.push("Email must be a valid address.");
    if (!values.userCode) found.push("Account code is required.");
    if (values.password.length < TEMP_PASSWORD_MIN) found.push(`Temporary password must be at least ${TEMP_PASSWORD_MIN} characters.`);
    setStaffErrors(found);
    if (found.length) return;
    addStaff.mutate(
      { fullName: values.fullName, email: values.email, phone: optional(values.phone), userCode: values.userCode, password: values.password },
      { onSuccess: () => setCreated({ name: values.fullName, email: values.email, password: values.password }) },
    );
  };
  const universityError = (prefix: string) => universityErrors.find((e) => e.startsWith(prefix));
  const staffError = (prefix: string) => staffErrors.find((e) => e.startsWith(prefix));

  return (
    <div className="space-y-6">
      <Breadcrumb parent="University requests" path={listPath} current={row.universityName} />
      <PageHeading
        title={`Set up ${row.universityName}`}
        description="Open the university to LearnAble. Its own departments, subjects and accounts are then managed by its University Staff."
      >
        <Button asChild variant="outline">
          <Link to={detailPath}>Back to the request</Link>
        </Button>
      </PageHeading>

      <nav aria-label="Setup progress">
        <ol className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {["University details", "Staff account", "Sign-in details", "Activate"].map((title, index) => {
            const done = index < 3 ? steps[index] : false;
            const Icon = done ? CircleCheck : Circle;
            return (
              <li key={title} aria-current={index === (current === -1 ? 3 : current) ? "step" : undefined}>
                <a
                  href={`#setup-step-${index + 1}`}
                  className={cn(
                    "flex min-h-11 items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold hover:underline",
                    index === (current === -1 ? 3 : current) ? "border-primary bg-secondary" : "border-border",
                  )}
                >
                  <Icon aria-hidden className="size-4 shrink-0" />
                  {index + 1}. {title}
                  <span className="sr-only">: {done ? "done" : "not done"}</span>
                </a>
              </li>
            );
          })}
        </ol>
      </nav>

      <Step number={1} title="University details" done={steps[0]} current={current === 0}>
        {university ? (
          <>
            <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[minmax(8rem,auto)_1fr]">
              {[
                ["Code", university.code],
                ["Name", university.name],
                ["Address", university.address ?? "Not given"],
                ["Contact email", university.contactEmail ?? "Not given"],
              ].map(([term, value]) => (
                <div key={term} className="contents">
                  <dt className="text-sm font-semibold text-muted-foreground">{term}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
              <div className="contents">
                <dt className="text-sm font-semibold text-muted-foreground">Status</dt>
                <dd>
                  <StatusBadge value={university.status} tone={university.status === "Active" ? "success" : "neutral"} />
                </dd>
              </div>
            </dl>
            <Button
              variant="outline"
              onClick={() => {
                setUniversityDraft(null);
                setUniversityErrors([]);
                setEditing(true);
              }}
            >
              Edit details
            </Button>
          </>
        ) : universities.isPending && code ? (
          <ReadState pending error={null} retry={() => undefined} />
        ) : sameCode ? (
          <Alert>
            <AlertTitle>A university with the code {sameCode.code} already exists</AlertTitle>
            <AlertDescription>
              {sameCode.name} is already in LearnAble. If it is the same university, link it to this request; otherwise
              reject the request or ask the contact for a different code.
              <Button className="mt-3" onClick={() => link.mutate(sameCode)} disabled={link.isPending}>
                Link {sameCode.code} to this request
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <form
            noValidate
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              submitUniversity();
            }}
          >
            <p className="text-sm text-muted-foreground">
              Filled in from the request. Check it: the code cannot be changed once the university exists. The university
              stays inactive, so nobody can sign in, until step 4.
            </p>
            {universityErrors.length > 0 && (
              <Alert variant="destructive">
                <AlertTitle>Fix these before creating the university</AlertTitle>
                <AlertDescription>
                  <ul className="list-disc pl-5">
                    {universityErrors.map((error) => (
                      <li key={error}>{error}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="University code" value={draftValue("code", code)} onChange={setDraft("code")} error={universityError("University code")} />
              <TextField label="Short name" value={draftValue("shortName", details.universityCode)} onChange={setDraft("shortName")} />
            </div>
            <TextField label="University name" value={draftValue("name", row.universityName)} onChange={setDraft("name")} error={universityError("University name")} />
            <TextField label="Address" value={draftValue("address", details.address)} onChange={setDraft("address")} />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Contact email"
                type="email"
                value={draftValue("contactEmail", row.contactEmail)}
                onChange={setDraft("contactEmail")}
                error={universityError("Contact email")}
              />
              <TextField label="University phone" value={draftValue("phone", "")} onChange={setDraft("phone")} />
            </div>
            <Button type="submit" disabled={createAndLink.isPending}>
              {createAndLink.isPending ? "Creating…" : "Create university"}
            </Button>
          </form>
        )}
      </Step>

      <Step
        number={2}
        title="Staff account"
        done={steps[1]}
        current={current === 1}
        locked={university ? undefined : "Available after step 1."}
      >
        <p className="text-sm text-muted-foreground">
          University Staff manage everything inside their university. The account is tied to {university?.code}.
        </p>
        {staffRows.length > 0 ? (
          <ul className="space-y-2">
            {staffRows.map((user) => (
              <li key={user.userId} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border p-3">
                <span className="font-bold">{user.fullName}</span>
                <span className="text-sm text-muted-foreground">{user.email}</span>
                <StatusBadge value={user.status} tone={user.status === "Active" ? "success" : "neutral"} />
              </li>
            ))}
          </ul>
        ) : staff.isPending ? (
          <ReadState pending error={null} retry={() => undefined} />
        ) : (
          <p>No Staff account yet.</p>
        )}
        {created && (
          <Alert>
            <KeyRound aria-hidden />
            <AlertTitle>Account created for {created.name}</AlertTitle>
            <AlertDescription>
              Temporary password: <span className="font-mono font-bold">{created.password}</span>. Send it to {created.email} in
              step 3. It is not shown again after you leave this page.
            </AlertDescription>
          </Alert>
        )}
        <form
          noValidate
          className="space-y-4 rounded-xl border border-border p-4"
          onSubmit={(event) => {
            event.preventDefault();
            submitStaff();
          }}
        >
          <h3 className="font-bold">{staffRows.length ? "Add another Staff account" : "Create the first Staff account"}</h3>
          {staffErrors.length > 0 && (
            <Alert variant="destructive">
              <AlertTitle>Fix these before creating the account</AlertTitle>
              <AlertDescription>
                <ul className="list-disc pl-5">
                  {staffErrors.map((error) => (
                    <li key={error}>{error}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Full name" value={staffValue("fullName", staffDefaults.fullName)} onChange={(v) => setStaffDraft((o) => ({ ...(o ?? {}), fullName: v }))} error={staffError("Full name")} />
            <TextField label="Email" type="email" value={staffValue("email", staffDefaults.email)} onChange={(v) => setStaffDraft((o) => ({ ...(o ?? {}), email: v }))} error={staffError("Email")} />
            <TextField label="Phone" value={staffValue("phone", staffDefaults.phone)} onChange={(v) => setStaffDraft((o) => ({ ...(o ?? {}), phone: v }))} />
            <TextField label="Account code" value={staffValue("userCode", staffDefaults.userCode)} onChange={(v) => setStaffDraft((o) => ({ ...(o ?? {}), userCode: v }))} error={staffError("Account code")} />
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-64 flex-1">
              <TextField
                label="Temporary password"
                value={staffValue("password", "")}
                onChange={(v) => setStaffDraft((o) => ({ ...(o ?? {}), password: v }))}
                error={staffError("Temporary password")}
              />
            </div>
            <Button type="button" variant="outline" onClick={() => setStaffDraft((o) => ({ ...(o ?? {}), password: temporaryPassword() }))}>
              Generate password
            </Button>
          </div>
          <Button type="submit" disabled={addStaff.isPending}>
            {addStaff.isPending ? "Creating…" : "Create Staff account"}
          </Button>
        </form>
      </Step>

      <Step
        number={3}
        title="Sign-in details"
        done={steps[2]}
        current={current === 2}
        locked={staffRows.length ? undefined : "Available after step 2."}
      >
        <p>
          LearnAble does not email sign-in details yet. Send each Staff account its email address and temporary password,
          and ask them to change the password after signing in. They can sign in once the university is activated.
        </p>
        <ul className="space-y-2">
          {staffRows.map((user) => (
            <li key={user.userId}>
              <a
                href={`mailto:${user.email}?subject=${encodeURIComponent("Your LearnAble Staff account")}`}
                className="inline-flex min-h-11 items-center gap-2 underline underline-offset-4"
              >
                <Mail aria-hidden className="size-4" />
                Write to {user.fullName} ({user.email})
              </a>
            </li>
          ))}
        </ul>
        {note.signInDetailsSent ? (
          <p className="flex items-center gap-2 font-bold">
            <CircleCheck aria-hidden className="size-5" />
            Marked as sent.
          </p>
        ) : (
          <Button onClick={() => markSent.mutate()} disabled={markSent.isPending}>
            {markSent.isPending ? "Saving…" : "Mark sign-in details as sent"}
          </Button>
        )}
      </Step>

      <Step number={4} title="Activate" done={false} current={current === -1}>
        <p>Activating lets the Staff accounts sign in and closes this request as completed.</p>
        {missing.length > 0 && (
          <div id="activate-missing">
            <p className="font-bold">Still to do:</p>
            <ul className="list-disc pl-5">
              {missing.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        )}
        <Button
          onClick={() => setActivating(true)}
          disabled={missing.length > 0 || activate.isPending}
          aria-describedby={missing.length ? "activate-missing" : undefined}
        >
          <Power aria-hidden />
          Activate university
        </Button>
      </Step>

      <FormDialog
        open={editing && Boolean(university)}
        onOpenChange={(open) => {
          if (!open) setEditing(false);
        }}
        title="Edit university details"
        description={`Update ${university?.code ?? ""}. The code cannot be changed.`}
        submitLabel="Save changes"
        pending={editUniversity.isPending}
        errors={universityErrors}
        onSubmit={() => {
          const name = draftValue("name", university?.name ?? "").trim();
          const found = name ? [] : ["University name is required."];
          setUniversityErrors(found);
          if (!found.length) editUniversity.mutate();
        }}
      >
        <TextField label="University name" value={draftValue("name", university?.name ?? "")} onChange={setDraft("name")} error={universityError("University name")} />
        <TextField label="Short name" value={draftValue("shortName", university?.shortName ?? "")} onChange={setDraft("shortName")} />
        <TextField label="Address" value={draftValue("address", university?.address ?? "")} onChange={setDraft("address")} />
        <TextField label="Contact email" type="email" value={draftValue("contactEmail", university?.contactEmail ?? "")} onChange={setDraft("contactEmail")} />
        <TextField label="University phone" value={draftValue("phone", university?.phone ?? "")} onChange={setDraft("phone")} />
      </FormDialog>

      <ConfirmAction
        open={activating}
        onOpenChange={setActivating}
        title={`Activate ${university?.code ?? "the university"}?`}
        description={`${university?.name ?? "The university"} becomes active and its ${staffRows.length} Staff account${staffRows.length === 1 ? "" : "s"} can sign in. This request is closed as completed.`}
        confirmLabel="Activate"
        pending={activate.isPending}
        onConfirm={() => activate.mutate()}
      />
    </div>
  );
}
