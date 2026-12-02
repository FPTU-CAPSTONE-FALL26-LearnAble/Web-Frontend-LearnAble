import { HttpResponse, delay, http } from "msw";
import { contactRequestETag, type ContactRequest, type ContactStatus } from "@/api/universityContact";

/**
 * University registration (FR-62 – FR-64), mirroring the deployed
 * `/university-contact-requests` API, plus the slice of `/Universities` and
 * `/Users` the setup checklist calls. State lives in memory for the session.
 * `*` matches any API host.
 */

const ok = <T,>(data: T, init?: ResponseInit) =>
  HttpResponse.json({ success: true, message: null, data, errors: null }, init);
const fail = (status: number, message: string) =>
  HttpResponse.json({ success: false, message, data: null, errors: [message] }, { status });

const paged = <T,>(rows: T[], url: URL) => {
  const pageNumber = Math.max(1, Number(url.searchParams.get("PageNumber") ?? 1));
  const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get("PageSize") ?? 10)));
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  return {
    items: rows.slice((pageNumber - 1) * pageSize, pageNumber * pageSize),
    pageNumber,
    pageSize,
    totalCount: rows.length,
    totalPages,
    hasPreviousPage: pageNumber > 1,
    hasNextPage: pageNumber < totalPages,
  };
};

const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

const seed = (
  id: string,
  universityName: string,
  code: string,
  status: ContactStatus,
  days: number,
  adminNote: string | null = null,
): ContactRequest => ({
  requestId: id,
  universityName,
  contactName: "Nguyễn Thị Lan",
  contactEmail: `lan.nguyen@${code.toLowerCase()}.edu.vn`,
  contactPhone: "0912345678",
  message: [
    `University code: ${code}`,
    "Address: 1 Võ Văn Ngân, Thủ Đức, TP. Hồ Chí Minh",
    `Website: https://${code.toLowerCase()}.edu.vn`,
    "Contact position: Phòng Công tác sinh viên",
    "Expected visually impaired students: 12",
    "Subjects: Programming Fundamentals, English 1",
    "Consent to be contacted: Yes",
    "",
    "Notes:",
    "Chúng tôi muốn dùng thử trong học kỳ tới.",
  ].join("\n"),
  status,
  adminNote,
  createdAt: ago(days),
  updatedAt: ago(status === "New" ? days : days - 1),
  updatedBy: status === "New" ? null : "00000000-0000-0000-0000-0000000000a1",
  revision: crypto.randomUUID(),
});

let requests: ContactRequest[] = [
  seed("6b1f0c52-4d1e-4a55-9a6f-1c2b3d4e5f60", "Trường Đại học Sư phạm Kỹ thuật", "HCMUTE", "New", 1),
  seed("7c2a1d63-5e2f-4b66-8b70-2d3c4e5f6071", "Trường Đại học Cần Thơ", "CTU", "InProgress", 3),
  seed("8d3b2e74-6f30-4c77-9c81-3e4d5f607182", "Trường Đại học Đà Lạt", "DLU", "Contacted", 6),
  seed("9e4c3f85-7041-4d88-8d92-4f5e60718293", "Spam University", "SPAM", "Closed", 9, "Rejected: Contact details could not be verified."),
];

type MockUniversity = {
  universityId: string;
  code: string;
  name: string;
  shortName: string | null;
  nameEn: string | null;
  address: string | null;
  phone: string | null;
  contactEmail: string | null;
  subdomain: string | null;
  emailDomain: string | null;
  logoUrl: string | null;
  status: "Active" | "Inactive";
  createdAt: string;
  updatedAt: string;
};
const universities: MockUniversity[] = [
  {
    universityId: "00000000-0000-0000-0000-00000000f001",
    code: "FPTU",
    name: "FPT University",
    shortName: "FPTU",
    nameEn: "FPT University",
    address: "Lô E2a-7, Đường D1, Khu Công nghệ cao, TP. Thủ Đức",
    phone: null,
    contactEmail: "contact@fpt.edu.vn",
    subdomain: "fptu",
    emailDomain: "fpt.edu.vn",
    logoUrl: null,
    status: "Active",
    createdAt: ago(200),
    updatedAt: ago(30),
  },
];

type MockUser = {
  userId: string;
  universityId: string;
  userCode: string;
  email: string;
  fullName: string;
  phone: string | null;
  dateOfBirth: null;
  gender: null;
  role: string;
  status: "Active" | "Inactive";
  revision: string;
  createdAt: string;
  updatedAt: string;
};
const users: MockUser[] = [];

const matches = (value: string | null | undefined, term: string) => (value ?? "").toLowerCase().includes(term);

export const universityContactHandlers = [
  http.post("*/university-contact-requests", async ({ request }) => {
    await delay(400);
    const body = (await request.json()) as Partial<ContactRequest>;
    if (body.contactEmail === "too-many@example.com") return fail(429, "Too many requests.");
    if (!body.universityName || !body.contactName || !body.contactEmail || !body.contactPhone || !body.message) {
      return fail(400, "Invalid contact request.");
    }
    const now = new Date().toISOString();
    const row: ContactRequest = {
      requestId: crypto.randomUUID(),
      universityName: body.universityName,
      contactName: body.contactName,
      contactEmail: body.contactEmail,
      contactPhone: body.contactPhone,
      message: body.message,
      status: "New",
      adminNote: null,
      createdAt: now,
      updatedAt: now,
      updatedBy: null,
      revision: crypto.randomUUID(),
    };
    requests = [row, ...requests];
    return ok({ requestId: row.requestId, status: row.status, createdAt: row.createdAt });
  }),

  http.get("*/admin/university-contact-requests", async ({ request }) => {
    await delay(250);
    const url = new URL(request.url);
    const term = (url.searchParams.get("Search") ?? "").trim().toLowerCase();
    const status = url.searchParams.get("Status");
    const rows = requests
      .filter((row) => !status || row.status === status)
      .filter((row) => !term || matches(row.universityName, term) || matches(row.contactEmail, term))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return ok(paged(rows, url));
  }),

  http.get("*/admin/university-contact-requests/:id", async ({ params }) => {
    await delay(200);
    const row = requests.find((item) => item.requestId === params.id);
    return row ? ok(row, { headers: { ETag: contactRequestETag(row) } }) : fail(404, "Contact request not found.");
  }),

  http.patch("*/admin/university-contact-requests/:id", async ({ params, request }) => {
    await delay(300);
    const row = requests.find((item) => item.requestId === params.id);
    if (!row) return fail(404, "Contact request not found.");
    const ifMatch = request.headers.get("If-Match");
    if (!ifMatch) return fail(428, "Supply the ETag from the contact request detail.");
    if (ifMatch !== contactRequestETag(row)) return fail(412, "Request changed. Reload and retry.");
    const body = (await request.json()) as { status: ContactStatus; adminNote: string | null };
    Object.assign(row, {
      status: body.status,
      adminNote: body.adminNote?.trim() || null,
      updatedAt: new Date().toISOString(),
      updatedBy: "00000000-0000-0000-0000-0000000000a1",
      revision: crypto.randomUUID(),
    });
    return ok(row, { headers: { ETag: contactRequestETag(row) } });
  }),

  /* The parts of /Universities and /Users that the setup checklist uses. */
  http.get("*/Universities", async ({ request }) => {
    await delay(200);
    const url = new URL(request.url);
    const term = (url.searchParams.get("SearchTerm") ?? "").trim().toLowerCase();
    const status = url.searchParams.get("Status");
    const rows = universities
      .filter((row) => !status || row.status === status)
      .filter((row) => !term || matches(row.code, term) || matches(row.name, term));
    return ok(paged(rows, url));
  }),
  http.post("*/Universities", async ({ request }) => {
    await delay(300);
    const body = (await request.json()) as Partial<MockUniversity>;
    if (!body.code || !body.name) return fail(400, "Code and name are required.");
    if (universities.some((row) => row.code.toLowerCase() === body.code!.toLowerCase())) {
      return fail(409, "A university with this code already exists.");
    }
    const now = new Date().toISOString();
    universities.push({
      universityId: crypto.randomUUID(),
      code: body.code,
      name: body.name,
      shortName: body.shortName ?? null,
      nameEn: body.nameEn ?? null,
      address: body.address ?? null,
      phone: body.phone ?? null,
      contactEmail: body.contactEmail ?? null,
      subdomain: body.subdomain ?? null,
      emailDomain: body.emailDomain ?? null,
      logoUrl: body.logoUrl ?? null,
      // The deployed API creates universities active; setup turns it off.
      status: "Active",
      createdAt: now,
      updatedAt: now,
    });
    return HttpResponse.json({ success: true, message: null, data: null, errors: null });
  }),
  http.put("*/Universities/:id", async ({ params, request }) => {
    await delay(250);
    const row = universities.find((item) => item.universityId === params.id);
    if (!row) return fail(404, "University not found.");
    Object.assign(row, (await request.json()) as Partial<MockUniversity>, { updatedAt: new Date().toISOString() });
    return HttpResponse.json({ success: true, message: null, data: null, errors: null });
  }),
  http.patch("*/Universities/:id/:action", async ({ params }) => {
    await delay(250);
    const row = universities.find((item) => item.universityId === params.id);
    if (!row) return fail(404, "University not found.");
    row.status = params.action === "activate" ? "Active" : "Inactive";
    row.updatedAt = new Date().toISOString();
    return HttpResponse.json({ success: true, message: null, data: null, errors: null });
  }),

  http.get("*/Users", async ({ request }) => {
    await delay(200);
    const url = new URL(request.url);
    const role = url.searchParams.get("Role");
    const universityId = url.searchParams.get("UniversityId");
    const rows = users
      .filter((row) => !role || row.role === role)
      .filter((row) => !universityId || row.universityId === universityId);
    return ok(paged(rows, url));
  }),
  http.post("*/Users", async ({ request }) => {
    await delay(300);
    const body = (await request.json()) as Partial<MockUser> & { password?: string };
    if (!body.universityId || !body.fullName || !body.email || !body.userCode || !body.password || !body.role) {
      return fail(400, "Invalid user.");
    }
    if (users.some((row) => row.email.toLowerCase() === body.email!.toLowerCase())) {
      return fail(409, "This email is already used by another account.");
    }
    const now = new Date().toISOString();
    const row: MockUser = {
      userId: crypto.randomUUID(),
      universityId: body.universityId,
      userCode: body.userCode,
      email: body.email,
      fullName: body.fullName,
      phone: body.phone ?? null,
      dateOfBirth: null,
      gender: null,
      role: body.role,
      status: "Active",
      revision: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    };
    users.push(row);
    return ok(row);
  }),
];
