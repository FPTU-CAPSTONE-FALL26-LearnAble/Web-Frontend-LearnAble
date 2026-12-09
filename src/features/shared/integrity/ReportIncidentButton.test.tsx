import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { reportAttemptIntegrity } from "@/api/examOperations";
import { ReportIncidentButton } from "./ReportIncidentButton";

vi.mock("@/api/examOperations", () => ({ reportAttemptIntegrity: vi.fn() }));
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(reportAttemptIntegrity).mockResolvedValue({
    status: "PendingReview",
  } as Awaited<ReturnType<typeof reportAttemptIntegrity>>);
});
function mount(evidence?: import("./evidenceReference").EvidenceReference) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const invalidate = vi.spyOn(client, "invalidateQueries");
  render(
    <QueryClientProvider client={client}>
      <ReportIncidentButton attemptId="attempt-1" studentName="Student One" evidence={evidence} />
    </QueryClientProvider>,
  );
  return invalidate;
}
it("requires a reason and sends a persisted suspicion report, then refreshes both views", async () => {
  const invalidate = mount();
  const user = userEvent.setup();
  await user.click(
    screen.getByRole("button", { name: "Report incident for Student One" }),
  );
  expect(screen.getByRole("button", { name: "Submit report" })).toBeDisabled();
  await user.type(
    screen.getByLabelText("Reason"),
    "  Suspicious communication  ",
  );
  await user.click(screen.getByRole("button", { name: "Submit report" }));
  expect(reportAttemptIntegrity).toHaveBeenCalledWith("attempt-1", {
    operationId: expect.any(String),
    reportKind: "Suspected",
    reason: "Suspicious communication",
  });
  await waitFor(() =>
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["candidate-alerts"] }),
  );
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
it("keeps the report and operation ID for safe retry after a failed observed report", async () => {
  vi.mocked(reportAttemptIntegrity).mockRejectedValueOnce(
    new Error("Network unavailable"),
  );
  mount();
  const user = userEvent.setup();
  await user.click(
    screen.getByRole("button", { name: "Report incident for Student One" }),
  );
  await user.click(screen.getByRole("radio", { name: /Observed violation/ }));
  await user.type(screen.getByLabelText("Reason"), "Unauthorised phone use");
  await user.click(screen.getByRole("button", { name: "Submit report" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Your report has not been confirmed",
  );
  expect(screen.getByLabelText("Reason")).toHaveValue("Unauthorised phone use");
  await user.click(screen.getByRole("button", { name: "Submit report" }));
  await waitFor(() => expect(reportAttemptIntegrity).toHaveBeenCalledTimes(2));
  expect(vi.mocked(reportAttemptIntegrity).mock.calls[0][1]).toEqual(
    vi.mocked(reportAttemptIntegrity).mock.calls[1][1],
  );
  expect(vi.mocked(reportAttemptIntegrity).mock.calls[1][1].reportKind).toBe(
    "Observed",
  );
});

it("persists an activity reference and its BE attempt offset", async () => {
 mount({ type: "activity", id: "activity-7", sequence: 7, attemptOffsetMs: 45000 });
 const user = userEvent.setup();
 await user.click(screen.getByRole("button", { name: "Report incident for Student One" }));
 await user.type(screen.getByLabelText("Reason"), "Observed phone use");
 await user.click(screen.getByRole("button", { name: "Submit report" }));
 expect(reportAttemptIntegrity).toHaveBeenCalledWith("attempt-1", expect.objectContaining({ attemptOffsetMs: 45000, reason: "[Activity id=activity-7 sequence=7]\nObserved phone use" }));
});

it("stores a video mark with exact segment time, without an invented attempt offset", async () => {
 mount({ type: "video", id: "recording-1", sequence: 2, offsetMs: 12500 });
 const user = userEvent.setup();
 await user.click(screen.getByRole("button", { name: "Report incident for Student One" }));
 await user.click(screen.getByRole("radio", { name: /Observed violation/ }));
 await user.type(screen.getByLabelText("Reason"), "Phone visible");
 await user.click(screen.getByRole("button", { name: "Submit report" }));
 const payload = vi.mocked(reportAttemptIntegrity).mock.calls[0][1];
 expect(payload.reason).toBe("[Video recordingId=recording-1 segment=2 atMs=12500]\nPhone visible");
 expect(payload.reportKind).toBe("Observed");
 expect(payload).not.toHaveProperty("attemptOffsetMs");
});
