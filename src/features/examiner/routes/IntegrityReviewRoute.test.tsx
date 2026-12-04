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
}));

vi.mock("@/api/examOperations", () => api);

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

  it("keeps the old flagged sessions link working", async () => {
    renderRoute("/examiner/flags?scheduleId=schedule-1");
    await waitFor(() => expect(api.getScheduleIntegrityReviews).toHaveBeenCalledWith(
      "schedule-1",
      expect.objectContaining({ IncidentStatus: "Ongoing" }),
    ));
  });

  it("offers only decisions supported by the BE", async () => {
    renderRoute();
    fireEvent.click(await screen.findByRole("button", { name: /Student One/ }));
    fireEvent.click(await screen.findByRole("combobox", { name: "Integrity decision" }));
    expect(screen.getByRole("option", { name: "Dismiss flag" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Invalidate attempt" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Confirm violation" })).not.toBeInTheDocument();
  });
});
