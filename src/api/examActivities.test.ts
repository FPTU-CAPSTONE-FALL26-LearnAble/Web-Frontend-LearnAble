import { beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/api/client", async (original) => ({
  ...(await original<typeof import("@/api/client")>()),
  request: mock.request,
}));
import {
  getAllAttemptActivities,
  getAttemptActivitySummary,
  getFilteredAttemptActivities,
} from "./examOperations";
const stamp = "2026-12-04T06:00:00Z";
const event = (id: string) => ({
  activityId: id,
  sessionId: "session",
  clientEventId: id,
  sequenceNumber: 1,
  eventType: "AnswerSaved",
  occurredAt: stamp,
  receivedAt: stamp,
  clientElapsedMs: 1000,
  metadata: { questionId: "q1" },
});
const reply = (id: string, page: number) => ({
  success: true,
  data: {
    asOfReceivedAt: stamp,
    events: {
      items: [event(id)],
      totalCount: 2,
      totalPages: 2,
      pageNumber: page,
      pageSize: 100,
      hasPreviousPage: page > 1,
      hasNextPage: page < 2,
    },
  },
});
describe("exam activity API", () => {
  beforeEach(() => mock.request.mockReset());
  it("sends all supported log filters", async () => {
    mock.request.mockResolvedValue(reply("a", 1));
    await getFilteredAttemptActivities("attempt", {
      EventType: "AnswerSaved",
      SessionId: "session",
      FromOffsetMs: 1000,
      ToOffsetMs: 5000,
      Page: 2,
      PageSize: 20,
    });
    expect(mock.request.mock.calls[0][0]).toBe(
      "/exam-attempts/attempt/activities?EventType=AnswerSaved&SessionId=session&FromOffsetMs=1000&ToOffsetMs=5000&Page=2&PageSize=20",
    );
  });
  it("exports every page pinned to the first server snapshot", async () => {
    mock.request
      .mockResolvedValueOnce(reply("a", 1))
      .mockResolvedValueOnce(reply("b", 2));
    const data = await getAllAttemptActivities("attempt", {
      EventType: "AnswerSaved",
      Page: 9,
    });
    expect(data.events.map((item) => item.activityId)).toEqual(["a", "b"]);
    const second = new URL(mock.request.mock.calls[1][0], "https://test.local");
    expect(second.searchParams.get("AsOfReceivedAt")).toBe(stamp);
    expect(second.searchParams.get("Page")).toBe("2");
    expect(second.searchParams.get("EventType")).toBe("AnswerSaved");
  });
  it("does not return a partial export when a later page fails", async () => {
    mock.request
      .mockResolvedValueOnce(reply("a", 1))
      .mockRejectedValueOnce(new Error("network"));
    await expect(getAllAttemptActivities("attempt", {})).rejects.toThrow(
      "network",
    );
  });
  it("reads disabled logging and nullable session summaries honestly", async () => {
    mock.request.mockResolvedValue({
      success: true,
      data: {
        attemptId: "attempt",
        enabled: false,
        totalCount: 0,
        asOfReceivedAt: stamp,
        countsByEventType: null,
        sessions: null,
        missingTailDetectable: false,
      },
    });
    expect(await getAttemptActivitySummary("attempt")).toMatchObject({
      enabled: false,
      totalCount: 0,
    });
  });
});
