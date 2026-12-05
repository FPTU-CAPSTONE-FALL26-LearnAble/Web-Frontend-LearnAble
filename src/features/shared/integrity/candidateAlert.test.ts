import { expect, it } from "vitest";
import { candidateAlert } from "./candidateAlert";

const active = {
  attemptId: "attempt-1",
  attemptStatus: "Active",
  connectionStatus: "Online",
  cameraStatus: "Recording",
};
const event = (reportKind: string, createdAt = "2026-12-05T01:00:00Z") => ({
  eventType: "Reported",
  reportKind,
  createdAt,
});
it("marks signal loss and an unavailable camera yellow, never red", () => {
  for (const connectionStatus of ["Offline", "Disconnected", "Stale"])
    expect(candidateAlert({ ...active, connectionStatus }).tone).toBe(
      "warning",
    );
  for (const cameraStatus of [
    "PermissionDenied",
    "DeviceUnavailable",
    "Stopped",
  ]) {
    expect(candidateAlert({ ...active, cameraStatus })).toMatchObject({
      tone: "warning",
      labels: ["Camera unavailable"],
    });
  }
  expect(candidateAlert(active).tone).toBe("neutral");
});
it("makes suspicion yellow and an observed violation red, with red taking priority", () => {
  const pending = { status: "PendingReview" };
  expect(
    candidateAlert(active, pending, { events: { items: [event("Suspected")] } })
      .tone,
  ).toBe("warning");
  expect(
    candidateAlert({ ...active, connectionStatus: "Offline" }, pending, {
      events: { items: [event("Observed")] },
    }),
  ).toMatchObject({
    tone: "danger",
    labels: ["Violation reported", "Signal lost or delayed"],
  });
  expect(candidateAlert(active, { status: "Invalidated" }).tone).toBe("danger");
});
it("clears dismissed violations without erasing a current connection warning", () => {
  const events = {
    items: [
      event("Observed"),
      { eventType: "Dismissed", createdAt: "2026-12-05T02:00:00Z" },
      event("Suspected", "2026-12-05T03:00:00Z"),
    ],
  };
  expect(candidateAlert(active, { status: "Dismissed" }, { events }).tone).toBe(
    "neutral",
  );
  expect(
    candidateAlert(active, { status: "PendingReview" }, { events }).tone,
  ).toBe("warning");
  expect(
    candidateAlert(
      { ...active, connectionStatus: "Offline" },
      { status: "Dismissed" },
    ).tone,
  ).toBe("warning");
});
it("does not mark students who have not started or have submitted as disconnected", () => {
  expect(
    candidateAlert({
      attemptId: null,
      connectionStatus: "Unknown",
      cameraStatus: "Stopped",
    }).tone,
  ).toBe("neutral");
  expect(
    candidateAlert({
      ...active,
      attemptStatus: "Submitted",
      connectionStatus: "Offline",
      cameraStatus: "Stopped",
    }).tone,
  ).toBe("neutral");
});
