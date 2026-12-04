import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AttemptActivityPanel } from "./AttemptActivityPanel";
import {
  getAttemptActivitySummary,
  getFilteredAttemptActivities,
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
  vi.mocked(getFilteredAttemptActivities).mockResolvedValue({
    asOfReceivedAt: stamp,
    events: {
      items: [],
      totalCount: 21,
      totalPages: 2,
      pageNumber: 1,
      pageSize: 20,
      hasPreviousPage: false,
      hasNextPage: true,
    },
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
    expect(getFilteredAttemptActivities).toHaveBeenLastCalledWith(
      "a",
      expect.objectContaining({ Page: 2, AsOfReceivedAt: stamp }),
    ),
  );
  await user.selectOptions(screen.getByLabelText("Event type"), "AnswerSaved");
  await waitFor(() =>
    expect(getFilteredAttemptActivities).toHaveBeenLastCalledWith(
      "a",
      expect.objectContaining({ Page: 1, EventType: "AnswerSaved" }),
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
      .mocked(getFilteredAttemptActivities)
      .mock.calls.some(
        ([, filters]) =>
          filters.FromOffsetMs === 20000 && filters.ToOffsetMs === 10000,
      ),
  ).toBe(false);
});
