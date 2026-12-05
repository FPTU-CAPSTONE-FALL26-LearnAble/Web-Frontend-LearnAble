import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { getAttemptActivities } from "@/api/examOperations";
import { AttemptActivityLog } from "./AttemptActivityLog";

vi.mock("@/api/examOperations", () => ({ getAttemptActivities: vi.fn() }));

beforeEach(() => vi.mocked(getAttemptActivities).mockReset());

it("loads a finished attempt's activity only when opened and pages through its events", async () => {
  vi.mocked(getAttemptActivities).mockImplementation(async (_attemptId, page = 1) => ({
    asOfReceivedAt: "2026-12-05T10:30:00Z",
    events: {
      items: [{
        activityId: `activity-${page}`,
        sessionId: "session-1",
        clientEventId: `client-${page}`,
        sequenceNumber: page,
        eventType: page === 1 ? "ExamStarted" : "AnswerSaved",
        occurredAt: "2026-12-05T10:00:00Z",
        receivedAt: "2026-12-05T10:00:02Z",
        clientElapsedMs: 1000,
        metadata: { question: page },
      }],
      pageNumber: page,
      pageSize: 20,
      totalCount: 21,
      totalPages: 2,
      hasPreviousPage: page > 1,
      hasNextPage: page < 2,
    },
  }));
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient()}><AttemptActivityLog attemptId="attempt-1" /></QueryClientProvider>);

  expect(getAttemptActivities).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "View log" }));
  expect(await screen.findByText("Exam Started")).toBeInTheDocument();
  expect(getAttemptActivities).toHaveBeenCalledWith("attempt-1", 1, 20);
  expect(screen.getByText("21 recorded events")).toBeInTheDocument();
  const log = screen.getByRole("list", { name: "Recorded activity" });
  await user.click(within(log).getByText("Event details"));
  expect(within(log).getByText(/"question": 1/)).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Next" }));
  expect(await screen.findByText("Answer Saved")).toBeInTheDocument();
  expect(getAttemptActivities).toHaveBeenCalledWith("attempt-1", 2, 20);
  expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Hide log" }));
  await waitFor(() => expect(screen.queryByRole("list", { name: "Recorded activity" })).not.toBeInTheDocument());
});
