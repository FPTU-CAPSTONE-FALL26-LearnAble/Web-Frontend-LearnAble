import { createUniversity, createUser, getUniversities, setUniversityActive } from "@/api/admin";
import { parseRequestMessage, updateContactRequest, type ContactRequest } from "@/api/universityContact";
import { readAdminNote, writeAdminNote } from "./components/UniversityRequestSurfaces";

/**
 * Approving and setting up several university requests in one go, from the
 * request list. Each request already carries what the setup checklist asks
 * for (code, name, address, contact person), so the admin only reviews the
 * values and confirms.
 *
 * For every request, in order: approve it, create the university (kept
 * inactive), link it to the request, and create its first Staff account with
 * a temporary password. Sending the sign-in details and activating the
 * university stay on the request's own setup page.
 *
 * There is no bulk endpoint: the requests are handled one after another, and
 * one that fails does not undo the ones before it.
 */

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const optional = (value: string) => value.trim() || null;
const sameCode = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** What the admin reviews, and may correct, before anything is created. */
export type BulkDraft = {
  requestId: string;
  code: string;
  name: string;
  staffName: string;
  staffEmail: string;
};

/** New or in review, or approved with no university created yet. */
export function canSetUpInBulk(row: ContactRequest): boolean {
  if (row.status === "Closed") return false;
  return row.status !== "Contacted" || !readAdminNote(row.adminNote).universityId;
}

export function draftFor(row: ContactRequest): BulkDraft {
  return {
    requestId: row.requestId,
    code: parseRequestMessage(row.message).universityCode.trim(),
    name: row.universityName.trim(),
    staffName: row.contactName.trim(),
    staffEmail: row.contactEmail.trim(),
  };
}

/** What stops each draft from being created, by request; a request with nothing wrong is left out. */
export function draftErrors(drafts: readonly BulkDraft[]): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  for (const draft of drafts) {
    const found: string[] = [];
    if (!draft.code.trim()) found.push("University code is required.");
    else if (drafts.some((other) => other !== draft && sameCode(other.code, draft.code)))
      found.push(`Another selected request uses the code ${draft.code.trim()}.`);
    if (!draft.name.trim()) found.push("University name is required.");
    if (!draft.staffName.trim()) found.push("Staff full name is required.");
    if (!emailPattern.test(draft.staffEmail.trim())) found.push("Staff email must be a valid address.");
    if (found.length) result[draft.requestId] = found;
  }
  return result;
}

export type BulkSuccess = {
  universityCode: string;
  universityName: string;
  staffName: string;
  staffEmail: string;
  userCode: string;
  password: string;
};

/** How far a request got before it failed, so the admin knows what is left to do by hand. */
export type BulkStage = "nothing" | "approved" | "university";

export class BulkSetupError extends Error {
  constructor(
    message: string,
    readonly stage: BulkStage,
  ) {
    super(message);
  }
}

/** Approves one request, creates its university and its first Staff account. */
export async function setUpRequest(
  row: ContactRequest,
  draft: BulkDraft,
  password: string,
  describe: (error: unknown) => string,
): Promise<BulkSuccess> {
  const code = draft.code.trim();
  const details = parseRequestMessage(row.message);
  const note = readAdminNote(row.adminNote);
  let stage: BulkStage = row.status === "Contacted" ? "approved" : "nothing";
  const findByCode = async () =>
    (await getUniversities({ SearchTerm: code, PageSize: 20 })).items.find((university) => sameCode(university.code, code));
  try {
    // Checked before anything changes: a taken code needs a person to decide.
    if (await findByCode()) {
      throw new BulkSetupError(
        `A university with the code ${code} already exists. Open the request to link it, or change the code.`,
        stage,
      );
    }
    let current = row;
    if (current.status !== "Contacted") {
      current = await updateContactRequest(current, { status: "Contacted", adminNote: writeAdminNote(note) });
      stage = "approved";
    }
    await createUniversity({
      code,
      name: draft.name.trim(),
      shortName: optional(details.universityCode),
      address: optional(details.address),
      contactEmail: optional(row.contactEmail),
    });
    const university = await findByCode();
    if (!university) throw new Error("The university was created but could not be found again.");
    // The Backend creates accounts only for an active university, so it is opened before its Staff account.
    if (university.status !== "Active") await setUniversityActive(university.universityId, true);
    await updateContactRequest(current, {
      status: "Contacted",
      adminNote: writeAdminNote({ ...note, universityId: university.universityId, universityCode: university.code }),
    });
    stage = "university";
    const userCode = `${university.code}-STAFF1`.toUpperCase();
    await createUser({
      universityId: university.universityId,
      fullName: draft.staffName.trim(),
      email: draft.staffEmail.trim(),
      phone: optional(row.contactPhone),
      userCode,
      password,
      role: "Staff",
    });
    return {
      universityCode: university.code,
      universityName: draft.name.trim(),
      staffName: draft.staffName.trim(),
      staffEmail: draft.staffEmail.trim(),
      userCode,
      password,
    };
  } catch (error) {
    if (error instanceof BulkSetupError) throw error;
    throw new BulkSetupError(describe(error), stage);
  }
}

/** What a failed request still needs, in plain words. */
export function stageAdvice(stage: BulkStage): string {
  if (stage === "university") return "Approved and the university was created. Create its Staff account from the request's setup page.";
  if (stage === "approved") return "Approved, but the university was not created. Continue from the request's setup page.";
  return "Nothing was changed for this request.";
}
