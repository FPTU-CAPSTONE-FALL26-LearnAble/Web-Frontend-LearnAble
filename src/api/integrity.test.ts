import { beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/api/client", async (original) => ({ ...await original<typeof import("@/api/client")>(), request: mock.request }));
import { resolveAttemptIntegrity } from "./examOperations";
const attemptId = "1c38c0c9-fb87-43cc-a761-75670e912f40";
const revision = "11111111-2222-3333-4444-555555555555";
const page = { items: [], pageNumber: 1, pageSize: 100, totalCount: 0, totalPages: 0, hasPreviousPage: false, hasNextPage: false };
describe("integrity decision concurrency", () => {
  beforeEach(() => mock.request.mockReset());
  it.each([
    [revision, '"1c38c0c9fb8743cca76175670e912f40-11111111222233334444555555555555"'],
    ['"server-etag"', '"server-etag"'],
    ['W/"server-etag"', 'W/"server-etag"'],
  ])("sends the concurrency tag for %s", async (value, expected) => {
    const data = { attemptId, scheduleId: "schedule", revision, status: "Dismissed", events: page, signalIncidents: [] };
    mock.request.mockResolvedValueOnce({ success: true, data });
    await expect(resolveAttemptIntegrity(attemptId, value, { decision: "Dismissed", reason: "Reviewed recording" })).resolves.toMatchObject({ status: "Dismissed" });
    expect(mock.request).toHaveBeenCalledWith(`/exam-attempts/${attemptId}/integrity/resolve`, expect.anything(), {
      method: "POST", headers: { "If-Match": expected },
      json: { operationId: expect.any(String), decision: "Dismissed", reason: "Reviewed recording" },
    });
  });
});
