import { candidateConnection, connectionState } from "./connectionState";

it("does not mark a candidate without an attempt as offline or missing heartbeat", () => {
  expect(candidateConnection({ attemptId: null, connectionStatus: "Unknown" })).toEqual({ kind: "inactive", label: "Not started" });
  expect(candidateConnection({ attemptId: "attempt-1", connectionStatus: "Unknown" }).kind).toBe("unknown");
});

it("does not mistake Disconnected for Connected", () => {
  expect(connectionState("Disconnected").kind).toBe("offline");
  expect(connectionState(" Connected ").kind).toBe("online");
  expect(connectionState("Online").kind).toBe("online");
});
it("keeps an absent heartbeat separate from a known disconnection", () => {
  expect(connectionState("Unknown")).toEqual({ kind: "unknown", label: "No heartbeat" });
  expect(connectionState(null).kind).toBe("unknown");
  expect(connectionState("Stale")).toEqual({ kind: "offline", label: "Heartbeat delayed" });
  expect(connectionState("NotApplicable").kind).toBe("inactive");
});
