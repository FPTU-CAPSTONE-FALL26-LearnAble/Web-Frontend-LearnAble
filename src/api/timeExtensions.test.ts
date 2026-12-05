import { describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/api/client", async (original) => ({ ...await original<typeof import("@/api/client")>(), request: mock.request }));
import { extendAttemptTime } from "./timeExtensions";
describe("time extension concurrency header", () => {
  it.each([
    ["ab-cd", '"attempt1-abcd"'],
    ['"server-etag"', '"server-etag"'],
  ])("sends a valid If-Match for %s", async (revision, expected) => {
    mock.request.mockRejectedValueOnce(new Error("test response"));
    await expect(extendAttemptTime("attempt-1", revision, { operationId: "op", additionalMinutes: 10, reason: "Approved" })).rejects.toThrow("test response");
    expect(mock.request).toHaveBeenLastCalledWith("/exam-attempts/attempt-1/time-extensions", expect.anything(), expect.objectContaining({ headers: { "If-Match": expected } }));
  });
});
