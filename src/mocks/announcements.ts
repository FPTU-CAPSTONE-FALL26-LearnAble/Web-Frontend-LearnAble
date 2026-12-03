import { HttpResponse, delay, http } from "msw";
import type { ManagedNotification } from "@/api/notifications";

/**
 * In-memory stand-in for the managed notification API (`/notifications`),
 * enough for the admin's System announcements screen: drafts, publish,
 * withdraw (archive), delete and recipient candidates.
 */

const ok = <T,>(data: T) => HttpResponse.json({ success: true, message: null, data, errors: null });
const fail = (status: number, message: string) =>
  HttpResponse.json({ success: false, message, data: null, errors: [message] }, { status });
const page = <T,>(items: T[]) => ({
  items,
  pageNumber: 1,
  pageSize: items.length || 1,
  totalCount: items.length,
  totalPages: 1,
  hasPreviousPage: false,
  hasNextPage: false,
});
const compact = (value: string) => value.replaceAll("-", "");
const tagOf = (row: ManagedNotification) => `"${compact(row.notificationId)}-${compact(row.revision)}"`;

const now = () => new Date().toISOString();
let rows: ManagedNotification[] = [
  {
    notificationId: "a0000000-0000-4000-8000-000000000001",
    universityId: null,
    createdBy: "00000000-0000-0000-0000-0000000000a1",
    title: "Planned maintenance on Saturday night",
    content: "LearnAble will be unavailable from 23:00 to 01:00 while we upgrade the servers.",
    notificationType: "SystemMaintenance",
    actionUrl: null,
    relatedEntityType: null,
    relatedEntityId: null,
    audience: { type: "System", userIds: [], roles: [] },
    status: "Published",
    publishedAt: "2026-12-01T08:00:00Z",
    expiresAt: null,
    createdAt: "2026-12-01T07:30:00Z",
    updatedAt: "2026-12-01T08:00:00Z",
    revision: crypto.randomUUID(),
  },
];

const candidates = [
  { userId: "u-student-1", userCode: "SE170001", name: "Dinh Van Noi", email: "noi@fpt.edu.vn", role: "Student", receivedAt: null, readAt: null },
  { userId: "u-staff-1", userCode: "FPTU-STAFF1", name: "Tran Thi Lan", email: "lan@fpt.edu.vn", role: "Staff", receivedAt: null, readAt: null },
];

type Write = Pick<ManagedNotification, "title" | "content" | "notificationType" | "actionUrl" | "expiresAt" | "audience">;

function guarded(request: Request, id: unknown) {
  const row = rows.find((item) => item.notificationId === id);
  if (!row) return { error: fail(404, "Notification not found.") };
  if (request.headers.get("If-Match") !== tagOf(row)) return { error: fail(412, "Notification changed. Reload and retry.") };
  return { row };
}

export const announcementHandlers = [
  http.get("*/api/v1/notifications/recipient-candidates", async ({ request }) => {
    await delay(150);
    const search = (new URL(request.url).searchParams.get("Search") ?? "").toLowerCase();
    return ok(page(candidates.filter((c) => `${c.name} ${c.email}`.toLowerCase().includes(search))));
  }),
  http.get("*/api/v1/notifications", async () => {
    await delay(200);
    return ok(page(rows));
  }),
  http.post("*/api/v1/notifications", async ({ request }) => {
    await delay(250);
    const body = (await request.json()) as Write;
    const row: ManagedNotification = {
      ...body,
      notificationId: crypto.randomUUID(),
      universityId: null,
      createdBy: "00000000-0000-0000-0000-0000000000a1",
      relatedEntityType: null,
      relatedEntityId: null,
      status: "Draft",
      publishedAt: null,
      createdAt: now(),
      updatedAt: now(),
      revision: crypto.randomUUID(),
    };
    rows = [row, ...rows];
    return ok(row);
  }),
  http.put("*/api/v1/notifications/:id", async ({ params, request }) => {
    const { row, error } = guarded(request, params.id);
    if (error) return error;
    Object.assign(row, (await request.json()) as Write, { updatedAt: now(), revision: crypto.randomUUID() });
    return ok(row);
  }),
  http.post("*/api/v1/notifications/:id/publish", async ({ params, request }) => {
    const { row, error } = guarded(request, params.id);
    if (error) return error;
    Object.assign(row, { status: "Published", publishedAt: now(), updatedAt: now(), revision: crypto.randomUUID() });
    return ok({ notification: row, recipientCount: row.audience.type === "System" ? 1240 : row.audience.userIds.length });
  }),
  http.patch("*/api/v1/notifications/:id/archive", async ({ params, request }) => {
    const { row, error } = guarded(request, params.id);
    if (error) return error;
    Object.assign(row, { status: "Archived", updatedAt: now(), revision: crypto.randomUUID() });
    return ok(row);
  }),
  http.delete("*/api/v1/notifications/:id", async ({ params, request }) => {
    const { row, error } = guarded(request, params.id);
    if (error) return error;
    rows = rows.filter((item) => item !== row);
    return ok(null);
  }),
];
