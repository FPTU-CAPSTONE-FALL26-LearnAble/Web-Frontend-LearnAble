import { z } from "zod";
import { envelopeFailure, request } from "@/api/client";
import { pageSchema, queryString, type Page } from "@/api/catalog";

/**
 * University contact requests (FR-62, FR-63, FR-64), as deployed:
 *   POST  /university-contact-requests              anonymous, rate limited
 *   GET   /admin/university-contact-requests        Admin, paged
 *   GET   /admin/university-contact-requests/{id}   Admin
 *   PATCH /admin/university-contact-requests/{id}   Admin, needs If-Match
 *
 * The server stores only university name, contact name, email, phone and one
 * free-text message, and its statuses are New, InProgress, Contacted and
 * Closed. Everything else the registration form asks for travels inside
 * `message` as labelled lines (see `composeRequestMessage`), so the admin
 * still reads it and the setup checklist can prefill from it.
 */

export const contactStatuses = ["New", "InProgress", "Contacted", "Closed"] as const;
export type ContactStatus = (typeof contactStatuses)[number];

function envelope<T extends z.ZodTypeAny>(data: T) {
  return z.object({
    success: z.boolean(),
    message: z.string().nullable().optional(),
    data: data.nullable(),
    errors: z.array(z.string()).nullable().optional(),
  });
}

function unwrap<T>(response: { success: boolean; message?: string | null; errors?: string[] | null; data?: T | null }): T {
  if (!response.success || response.data === null || response.data === undefined) throw envelopeFailure(response);
  return response.data;
}

/* ----------------------------------------------------------------- public */

export type ContactRequestBody = {
  universityName: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  /** Required by the server, at most 4000 characters. */
  message: string;
};

export const contactReceiptSchema = z.object({
  requestId: z.string(),
  status: z.enum(contactStatuses),
  createdAt: z.string(),
});
export type ContactReceipt = z.infer<typeof contactReceiptSchema>;

/** POST /university-contact-requests — anyone may send it; the server limits how often. */
export async function submitContactRequest(body: ContactRequestBody): Promise<ContactReceipt> {
  const response = await request("/university-contact-requests", envelope(contactReceiptSchema), {
    method: "POST",
    json: body,
  });
  return unwrap(response);
}

/* ------------------------------------------------------------------ admin */

export const contactRequestSchema = z.object({
  requestId: z.string(),
  universityName: z.string(),
  contactName: z.string(),
  contactEmail: z.string(),
  contactPhone: z.string(),
  message: z.string(),
  status: z.enum(contactStatuses),
  adminNote: z.string().nullish(),
  createdAt: z.string(),
  updatedAt: z.string(),
  updatedBy: z.string().nullish(),
  /** Concurrency token; the PATCH sends it back as `If-Match`. */
  revision: z.string(),
});
export type ContactRequest = z.infer<typeof contactRequestSchema>;

export type ContactRequestFilters = {
  Search?: string;
  Status?: ContactStatus;
  PageNumber?: number;
  PageSize?: number;
};

const adminPath = "/admin/university-contact-requests";

/** GET /admin/university-contact-requests — newest first, at most 100 per page. */
export async function getContactRequests(filters: ContactRequestFilters = {}): Promise<Page<ContactRequest>> {
  const response = await request(
    `${adminPath}${queryString({ PageNumber: 1, PageSize: 10, ...filters })}`,
    envelope(pageSchema(contactRequestSchema)),
  );
  return unwrap(response) as Page<ContactRequest>;
}

export async function getContactRequest(id: string): Promise<ContactRequest> {
  return unwrap(await request(`${adminPath}/${id}`, envelope(contactRequestSchema)));
}

/** The server's ETag, `"{id:N}-{revision:N}"`, rebuilt from the row it sent. */
export const contactRequestETag = (row: Pick<ContactRequest, "requestId" | "revision">) =>
  `"${row.requestId.replaceAll("-", "")}-${row.revision.replaceAll("-", "")}"`;

export type ContactRequestUpdate = { status: ContactStatus; adminNote: string | null };

/**
 * PATCH /admin/university-contact-requests/{id}. The server replaces both the
 * status and the note, and answers 412 if someone changed the row since `row`
 * was read.
 */
export async function updateContactRequest(row: ContactRequest, body: ContactRequestUpdate): Promise<ContactRequest> {
  const response = await request(`${adminPath}/${row.requestId}`, envelope(contactRequestSchema), {
    method: "PATCH",
    headers: { "If-Match": contactRequestETag(row) },
    json: body,
  });
  return unwrap(response);
}

/* -------------------------------------------------- message with details */

/**
 * Registration details the server has no column for. The labels are fixed
 * English keys, whatever language the visitor used, so the admin screens can
 * read them back.
 */
export type RegistrationDetails = {
  universityCode: string;
  address: string;
  website: string;
  contactPosition: string;
  expectedStudents: string;
  subjects: string;
  consent: boolean;
  notes: string;
};

const detailLabels = {
  universityCode: "University code",
  address: "Address",
  website: "Website",
  contactPosition: "Contact position",
  expectedStudents: "Expected visually impaired students",
  subjects: "Subjects",
} as const satisfies Partial<Record<keyof RegistrationDetails, string>>;
const consentLabel = "Consent to be contacted";
const notesHeading = "Notes:";

export function composeRequestMessage(details: RegistrationDetails): string {
  const lines = (Object.keys(detailLabels) as (keyof typeof detailLabels)[])
    .filter((key) => details[key].trim())
    .map((key) => `${detailLabels[key]}: ${details[key].trim().replace(/\s+/g, " ")}`);
  lines.push(`${consentLabel}: ${details.consent ? "Yes" : "No"}`);
  const notes = details.notes.trim();
  return notes ? `${lines.join("\n")}\n\n${notesHeading}\n${notes}` : lines.join("\n");
}

/**
 * Reads back what `composeRequestMessage` wrote. A message sent some other way
 * has no labelled lines, so all of it comes back as `notes`.
 */
export function parseRequestMessage(message: string): RegistrationDetails {
  const details: RegistrationDetails = {
    universityCode: "",
    address: "",
    website: "",
    contactPosition: "",
    expectedStudents: "",
    subjects: "",
    consent: false,
    notes: "",
  };
  const byLabel = new Map<string, keyof typeof detailLabels>(
    (Object.entries(detailLabels) as [keyof typeof detailLabels, string][]).map(([key, label]) => [label, key]),
  );
  const lines = message.replace(/\r\n/g, "\n").split("\n");
  const rest: string[] = [];
  let inNotes = false;
  for (const line of lines) {
    if (inNotes) {
      rest.push(line);
      continue;
    }
    if (line.trim() === notesHeading) {
      inNotes = true;
      continue;
    }
    const match = /^([^:]+):\s?(.*)$/.exec(line);
    const key = match ? byLabel.get(match[1].trim()) : undefined;
    if (match && key) details[key] = match[2].trim();
    else if (match && match[1].trim() === consentLabel) details.consent = /^yes$/i.test(match[2].trim());
    else if (line.trim() || rest.length) rest.push(line);
  }
  details.notes = rest.join("\n").trim();
  return details;
}
