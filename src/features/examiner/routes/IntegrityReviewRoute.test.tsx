import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getIntegrityReviews: vi.fn(),
  getScheduleIntegrityReviews: vi.fn(),
  getAttemptIntegrity: vi.fn(),
  getAttemptActivities: vi.fn(),
  resolveAttemptIntegrity: vi.fn(),
  reportAttemptIntegrity: vi.fn(),
  getAttemptRecordings: vi.fn(),
  getProctoringPlayback: vi.fn(),
}));

vi.mock("@/api/examOperations", () => api);
vi.mock("@/api/proctoring", () => ({ ...api, downloadProctoringSegmentContent: vi.fn() }));

import { ApiFailure } from "@/api/client";
import { FlaggedSessionsRoute, IntegrityReviewRoute } from "./ExaminerWorkflowRoutes";

const review = {
  attemptId: "attempt-1",
  studentId: "student-1",
  userCode: "SE1234",
  studentName: "Student One",
  status: "PendingReview",
  reportCount: 1,
  latestReason: "Signal lost",
};

function renderRoute(path = "/examiner/reviews") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/examiner/reviews" element={<IntegrityReviewRoute />} />
          <Route path="/examiner/flags" element={<FlaggedSessionsRoute />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("Integrity review", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getAttemptRecordings.mockResolvedValue({ items: [] });
    Element.prototype.scrollIntoView = vi.fn();
    api.getIntegrityReviews.mockResolvedValue({
      items: [review],
      totalCount: 1,
      totalPages: 1,
      pageNumber: 1,
      pageSize: 20,
      hasPreviousPage: false,
      hasNextPage: false,
    });
    api.getScheduleIntegrityReviews.mockImplementation(api.getIntegrityReviews);
    api.getAttemptIntegrity.mockResolvedValue({
      attemptId: "attempt-1",
      status: "PendingReview",
      revision: "revision-1",
      events: { items: [], totalCount: 0 },
      signalIncidents: [],
    });
    api.getAttemptActivities.mockResolvedValue({ events: { items: [], totalCount: 0 } });
  });

  it("uses BE-supported sorting and filters ongoing incidents in the same workspace", async () => {
    renderRoute();
    await screen.findByText("Student One");
    expect(api.getIntegrityReviews).toHaveBeenCalledWith(expect.objectContaining({
      Sort: "FlaggedDesc",
      PageSize: 20,
      IncidentStatus: undefined,
    }));

    fireEvent.click(screen.getByRole("button", { name: "Ongoing signal incidents" }));
    await waitFor(() => expect(api.getIntegrityReviews).toHaveBeenCalledWith(expect.objectContaining({
      IncidentStatus: "Ongoing",
      Sort: "FlaggedDesc",
    })));
  });

  it("opens Flagged Sessions on every review still pending, not only ongoing signal incidents", async () => {
    renderRoute("/examiner/flags?scheduleId=schedule-1");
    await waitFor(() => expect(api.getScheduleIntegrityReviews).toHaveBeenCalledWith(
      "schedule-1",
      expect.objectContaining({ Status: "PendingReview", IncidentStatus: undefined }),
    ));
    expect(screen.getByRole("combobox", { name: "Review status" })).toHaveTextContent("Pending review");
  });

  it("offers only decisions supported by the BE", async () => {
    renderRoute();
    fireEvent.click(await screen.findByRole("button", { name: /Student One/ }));
    fireEvent.click(await screen.findByRole("combobox", { name: "Integrity decision" }));
    expect(screen.getByRole("option", { name: "Dismiss flag" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Invalidate attempt" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Confirm violation" })).not.toBeInTheDocument();
  });
  it("loads recordings for the selected candidate and offers segment playback", async () => {
    api.getAttemptRecordings.mockResolvedValue({ items: [{ recordingId: "recording-1", startedAt: "2026-12-06T02:00:00Z", status: "Completed", missingSequenceNumbers: [], segments: { items: [{ sequenceNumber: 1, status: "Ready" }] } }] });
    api.getProctoringPlayback.mockResolvedValue({ url: "https://example.com/recording.webm", requiresAuthentication: false });
    const { container } = renderRoute();
    expect(api.getAttemptRecordings).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: /Student One/ }));
    expect(await screen.findByRole("heading", { name: "Proctoring recordings" })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Play segment 1" }));
    await waitFor(() => expect(container.querySelector("video")).toHaveAttribute("src", "https://example.com/recording.webm"));
    expect(api.getAttemptRecordings).toHaveBeenCalledWith("attempt-1");
    expect(api.getProctoringPlayback).toHaveBeenCalledWith("recording-1", 1);
  });

  it("shows readable event labels and filters the evidence timeline", async () => {
    api.getAttemptIntegrity.mockResolvedValue({ attemptId: "attempt-1", status: "PendingReview", revision: "revision-1", events: { totalCount: 1, items: [{ eventId: "event-1", createdAt: "2026-12-06T02:00:00Z", eventType: "SIGNAL_LOST", reason: "Connection interrupted" }] }, signalIncidents: [] });
    api.getAttemptActivities.mockResolvedValue({ events: { totalCount: 1, items: [{ activityId: "activity-1", occurredAt: "2026-12-06T02:01:00Z", eventType: "APP_SESSION_ENDED", sequenceNumber: 5 }] } });
    renderRoute();
    fireEvent.click(await screen.findByRole("button", { name: /Student One/ }));
    expect(await screen.findByText("App session ended")).toBeInTheDocument();
    expect(screen.getByText("Signal lost", { selector: "strong" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("combobox", { name: "Evidence type" }));
    fireEvent.click(screen.getByRole("option", { name: "Reports only" }));
    expect(screen.queryByText("App session ended")).not.toBeInTheDocument();
    expect(screen.getByText("Connection interrupted")).toBeInTheDocument();
  });

  it("shows the saved decision in the detail and refreshes the review queue", async () => {
    const resolved = { attemptId: "attempt-1", status: "Dismissed", revision: "revision-2", decisionReason: "Reviewed the recording", events: { items: [], totalCount: 0 }, signalIncidents: [] };
    api.resolveAttemptIntegrity.mockImplementationOnce(async () => {
      api.getIntegrityReviews.mockResolvedValue({ items: [{ ...review, status: "Dismissed" }], totalCount: 1, totalPages: 1 });
      return resolved;
    });
    renderRoute();
    fireEvent.click(await screen.findByRole("button", { name: /Student One/ }));
    fireEvent.change(await screen.findByLabelText("Decision reason"), { target: { value: "  Reviewed the recording  " } });
    fireEvent.click(screen.getByRole("button", { name: "Save decision" }));
    await waitFor(() => expect(screen.getAllByText("Dismissed")).toHaveLength(2));
    expect(screen.queryByRole("combobox", { name: "Integrity decision" })).not.toBeInTheDocument();
    expect(screen.getByText("Reviewed the recording")).toBeInTheDocument();
    expect(api.resolveAttemptIntegrity).toHaveBeenCalledWith("attempt-1", "revision-1", { decision: "Dismissed", reason: "Reviewed the recording" });
  });

  it("keeps the reason after a conflict and uses the refreshed revision on retry", async () => {
    api.resolveAttemptIntegrity.mockRejectedValue(new ApiFailure({ kind: "server", status: 412 }, "The review revision is out of date."));
    renderRoute();
    fireEvent.click(await screen.findByRole("button", { name: /Student One/ }));
    fireEvent.change(await screen.findByLabelText("Decision reason"), { target: { value: "Recording checked" } });
    fireEvent.click(screen.getByRole("button", { name: "Save decision" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The review revision is out of date.");
    expect(screen.getByLabelText("Decision reason")).toHaveValue("Recording checked");
    api.getAttemptIntegrity.mockResolvedValue({ attemptId: "attempt-1", status: "PendingReview", revision: "revision-2", events: { items: [], totalCount: 0 }, signalIncidents: [] });
    fireEvent.click(screen.getByRole("button", { name: "Refresh review" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Refresh review" })).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Save decision" }));
    await waitFor(() => expect(api.resolveAttemptIntegrity).toHaveBeenLastCalledWith("attempt-1", "revision-2", { decision: "Dismissed", reason: "Recording checked" }));
  });

  it("restores a saved mark on the exact activity after reload", async () => {
    api.getAttemptIntegrity.mockResolvedValue({ attemptId: "attempt-1", status: "PendingReview", revision: "r", events: { totalCount: 1, items: [{ eventId: "mark", eventType: "Reported", reportKind: "Observed", reason: "[Activity id=activity-1 sequence=5]\nPhone visible", createdAt: "2026-12-06T02:02:00Z" }] }, signalIncidents: [] });
    api.getAttemptActivities.mockResolvedValue({ events: { totalCount: 1, items: [{ activityId: "activity-1", occurredAt: "2026-12-06T02:01:00Z", eventType: "ANSWER_CHANGED", sequenceNumber: 5 }] } });
    renderRoute();
    fireEvent.click(await screen.findByRole("button", { name: /Student One/ }));
    const activity = (await screen.findByText("Answer changed", { selector: "strong" })).closest("li")!;
    expect(activity).toHaveTextContent("Violation reported");
    expect(screen.getByRole("button", { name: "Report incident for activity 5" })).toBeInTheDocument();
  });

});
