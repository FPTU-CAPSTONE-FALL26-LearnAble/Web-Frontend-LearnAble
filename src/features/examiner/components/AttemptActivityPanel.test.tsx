import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AttemptActivityPanel } from "./AttemptActivityPanel";
import {
  getAttemptActivitySummary,
  getAllAttemptActivities,
} from "@/api/examOperations";
vi.mock("@/api/examOperations", () => ({
  getAttemptActivitySummary: vi.fn(),
  getFilteredAttemptActivities: vi.fn(),
  getAllAttemptActivities: vi.fn(),
}));
const stamp = "2026-12-04T06:00:00Z";
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getAttemptActivitySummary).mockResolvedValue({
    attemptId: "a",
    enabled: true,
    totalCount: 21,
    asOfReceivedAt: stamp,
    countsByEventType: { AnswerSaved: 21 },
    sessions: [],
    missingTailDetectable: false,
  });
  vi.mocked(getAllAttemptActivities).mockResolvedValue({
    attemptId: "a", filters: {},
    asOfReceivedAt: stamp,
    events: Array.from({ length: 21 }, (_, i) => ({ activityId: `a${i}`, sessionId: "s", clientEventId: `e${i}`, sequenceNumber: i, eventType: `Action ${i}`, occurredAt: new Date(Date.parse(stamp) + i * 1000).toISOString(), receivedAt: stamp, clientElapsedMs: i * 1000 })),
  });
});
function show() {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <AttemptActivityPanel attemptId="a" />
    </QueryClientProvider>,
  );
}
it("loads log pages with the snapshot and resets to page one when filtering", async () => {
  const user = userEvent.setup();
  show();
  await user.click(
    await screen.findByRole("button", { name: "Next log page" }),
  );
  await waitFor(() =>
    expect(screen.getByText("21 events · Page 2 of 2")).toBeInTheDocument(),
  );
  await user.selectOptions(screen.getByLabelText("Event type"), "AnswerSaved");
  await waitFor(() =>
    expect(getAllAttemptActivities).toHaveBeenLastCalledWith(
      "a",
      expect.objectContaining({ EventType: "AnswerSaved", AsOfReceivedAt: stamp }),
    ),
  );
});
it("rejects a reversed elapsed-time range without sending that query", async () => {
  const user = userEvent.setup();
  show();
  await screen.findByText("Activity collection enabled");
  await user.type(screen.getByLabelText("From elapsed seconds"), "20");
  await user.type(screen.getByLabelText("To elapsed seconds"), "10");
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Enter a valid elapsed-time range",
  );
  expect(screen.getByRole("button", { name: "CSV" })).toBeDisabled();
  expect(
    vi
      .mocked(getAllAttemptActivities)
      .mock.calls.some(
        ([, filters]) =>
          filters.FromOffsetMs === 20000 && filters.ToOffsetMs === 10000,
      ),
  ).toBe(false);
});

it("puts the latest event first across all pages and polls without clearing the table", async () => {
  vi.useFakeTimers();
  const mounted = show();
  await act(async () => { await vi.advanceTimersByTimeAsync(100); });
  const rows = within(screen.getByRole("table")).getAllByRole("row");
  expect(rows[1]).toHaveTextContent("Action 20");
  expect(screen.queryByText("Action 0")).not.toBeInTheDocument();
  try {
    const previous = vi.mocked(getAttemptActivitySummary).mock.calls.length;
    await act(async () => { await vi.advanceTimersByTimeAsync(10_100); });
    expect(vi.mocked(getAttemptActivitySummary).mock.calls.length).toBeGreaterThan(previous);
    expect(screen.getByText("Action 20")).toBeInTheDocument();
    expect(screen.queryByText("Loading activity log…")).not.toBeInTheDocument();
  } finally { mounted.unmount(); vi.useRealTimers(); }
});
