import { afterEach, expect, it, vi } from "vitest";
import { reportAttemptIntegrity } from "./examOperations";
afterEach(() => vi.unstubAllGlobals());
it("posts the supported report kind and operation ID without changing the result", async () => {
  const input = { operationId: "00000000-0000-4000-8000-000000000001", reportKind: "Observed" as const, reason: "Unauthorised phone use" };
  const fetcher = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ success: true, data: { attemptId: "a", scheduleId: "s", status: "PendingReview", revision: "r", signalIncidents: [], events: { items: [], pageNumber: 1, pageSize: 20, totalCount: 0, totalPages: 0, hasPreviousPage: false, hasNextPage: false } } })));
  vi.stubGlobal("fetch", fetcher);
  expect(await reportAttemptIntegrity("a", input)).toMatchObject({ status: "PendingReview" });
  expect(String(fetcher.mock.calls[0][0])).toMatch(/\/exam-attempts\/a\/integrity\/reports$/);
  expect(fetcher.mock.calls[0][1]?.method).toBe("POST");
  expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toEqual(input);
  expect(fetcher).toHaveBeenCalledTimes(1);
});
