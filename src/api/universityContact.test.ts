import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  composeRequestMessage,
  contactRequestETag,
  getContactRequest,
  getContactRequests,
  parseRequestMessage,
  submitContactRequest,
  updateContactRequest,
  type ContactRequest,
  type RegistrationDetails,
} from "./universityContact";

const client = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/client")>();
  return { ...actual, request: client.request };
});

const envelope = (data: unknown) => ({ success: true, message: null, errors: null, data });

const details: RegistrationDetails = {
  universityCode: "TDHTN",
  address: "12 Nguyễn Văn Bảo,\n Gò Vấp",
  website: "https://tdhtn.edu.vn",
  contactPosition: "Phòng Đào tạo",
  expectedStudents: "8",
  subjects: "",
  consent: true,
  notes: "Line one: with a colon.\nLine two.",
};

const row: ContactRequest = {
  requestId: "6b1f0c52-4d1e-4a55-9a6f-1c2b3d4e5f60",
  universityName: "Trường Đại học Thử nghiệm",
  contactName: "Trần Văn Minh",
  contactEmail: "minh@tdhtn.edu.vn",
  contactPhone: "0987654321",
  message: composeRequestMessage(details),
  status: "New",
  adminNote: null,
  createdAt: "2026-12-02T10:00:00Z",
  updatedAt: "2026-12-02T10:00:00Z",
  updatedBy: null,
  revision: "11111111-2222-3333-4444-555555555555",
};

describe("registration message", () => {
  it("keeps the details the server has no column for as labelled lines, and reads them back", () => {
    const message = composeRequestMessage(details);
    expect(message).toContain("University code: TDHTN");
    expect(message).toContain("Address: 12 Nguyễn Văn Bảo, Gò Vấp");
    expect(message).not.toContain("Subjects:");
    expect(message).toContain("Consent to be contacted: Yes");
    expect(parseRequestMessage(message)).toEqual({ ...details, address: "12 Nguyễn Văn Bảo, Gò Vấp" });
  });

  it("treats a message sent some other way as notes", () => {
    expect(parseRequestMessage("Please call me back.\nThanks")).toMatchObject({
      universityCode: "",
      consent: false,
      notes: "Please call me back.\nThanks",
    });
  });
});

describe("contact request API", () => {
  beforeEach(() => client.request.mockReset());

  it("sends the registration anonymously and returns the receipt", async () => {
    client.request.mockResolvedValueOnce(envelope({ requestId: row.requestId, status: "New", createdAt: row.createdAt }));
    const body = { universityName: "U", contactName: "C", contactEmail: "c@u.vn", contactPhone: "0987654321", message: "m" };
    await expect(submitContactRequest(body)).resolves.toMatchObject({ requestId: row.requestId, status: "New" });
    expect(client.request).toHaveBeenCalledWith("/university-contact-requests", expect.anything(), { method: "POST", json: body });
  });

  it("lists with filters, reads one, and updates with the server's ETag", async () => {
    client.request
      .mockResolvedValueOnce(envelope({ items: [row], pageNumber: 1, pageSize: 10, totalCount: 1, totalPages: 1, hasPreviousPage: false, hasNextPage: false }))
      .mockResolvedValueOnce(envelope(row))
      .mockResolvedValueOnce(envelope({ ...row, status: "InProgress" }));

    await getContactRequests({ Status: "New", Search: "minh" });
    await getContactRequest(row.requestId);
    await updateContactRequest(row, { status: "InProgress", adminNote: null });

    expect(client.request.mock.calls[0][0]).toBe(
      "/admin/university-contact-requests?PageNumber=1&PageSize=10&Status=New&Search=minh",
    );
    expect(client.request.mock.calls[1][0]).toBe(`/admin/university-contact-requests/${row.requestId}`);
    expect(contactRequestETag(row)).toBe('"6b1f0c524d1e4a559a6f1c2b3d4e5f60-11111111222233334444555555555555"');
    expect(client.request.mock.calls[2]).toEqual([
      `/admin/university-contact-requests/${row.requestId}`,
      expect.anything(),
      { method: "PATCH", headers: { "If-Match": contactRequestETag(row) }, json: { status: "InProgress", adminNote: null } },
    ]);
  });
});
