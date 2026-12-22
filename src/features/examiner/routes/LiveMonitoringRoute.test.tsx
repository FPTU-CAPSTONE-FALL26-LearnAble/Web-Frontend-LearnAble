import { render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, expect, it, vi } from "vitest";
import { LiveMonitoringRoute } from "./LiveMonitoringRoute";
import { RoomMonitoringRoute } from "./RoomMonitoringRoute";
import userEvent from "@testing-library/user-event";

const api = vi.hoisted(() => ({ getExamSchedules: vi.fn(), getExamRooms: vi.fn(), getRoomSeats: vi.fn(), getExamMonitoring: vi.fn() }));
vi.mock("@/api/exams", () => ({ getExamSchedules: api.getExamSchedules, getExamRooms: api.getExamRooms }));
vi.mock("@/api/admin", () => ({ getRoomSeats: api.getRoomSeats }));
vi.mock("@/api/examOperations", async (original) => ({ ...await original<typeof import("@/api/examOperations")>(), getExamMonitoring: api.getExamMonitoring }));
vi.mock("@/shared/a11y/useRouteAnnouncer", () => ({ useRouteAnnouncer: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
  const now = Date.now();
  const schedule = { examScheduleId: "schedule-1", examRoomId: "room-1", examName: "CSD201", status: "Published", startsAt: new Date(now + 30 * 60_000).toISOString(), endsAt: new Date(now + 90 * 60_000).toISOString(), entryOpensAt: new Date(now - 10 * 60_000).toISOString() };
  // The eligible room is beyond the first page of historical schedules.
  api.getExamSchedules.mockResolvedValueOnce({ items: [], hasNextPage: true }).mockResolvedValue({ items: [schedule], hasNextPage: false });
  api.getExamRooms.mockResolvedValue({ items: [{ examRoomId: "room-1", name: "Room 201", capacity: 20 }] });
  api.getRoomSeats.mockResolvedValue([]);
  api.getExamMonitoring.mockResolvedValue({ students: [{ enrollmentId: "enrollment-1", studentId: "student-1", studentName: "Checked-in student", seatCode: "A1", attendanceStatus: "CheckedIn", attemptId: null, attemptStatus: null, connectionStatus: "Unknown", cameraStatus: "Stopped", answeredQuestionCount: 0, totalQuestionCount: 2, lastSeenAt: null }] });
});

function mount(room = false) {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[room ? "/monitoring/room-1" : "/monitoring"]}>
      <Routes><Route path="/monitoring" element={<LiveMonitoringRoute />} /><Route path="/monitoring/:roomId" element={<RoomMonitoringRoute />} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>);
}

it("lists published rooms during check-in, including later API pages", async () => {
  mount();
  expect(await screen.findByText("Waiting for exam to open")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Monitor room/ })).toHaveAttribute("href", "/examiner/monitoring/room-1");
  expect(api.getExamSchedules).toHaveBeenCalledWith({ Page: 2, PageSize: 100 });
});

it("shows checked-in candidates before an attempt starts without connection warnings", async () => {
  mount(true);
  const candidate = await screen.findByText("Checked-in student");
  const row = candidate.closest("tr")!;
  expect(within(row).getByText("Not started")).toBeInTheDocument();
  expect(within(row).queryByText("Offline")).not.toBeInTheDocument();
  expect(within(row).queryByText("No heartbeat")).not.toBeInTheDocument();
  expect(row).not.toHaveClass("bg-warning/30");
  expect(screen.getByText("Waiting for exam to open")).toBeInTheDocument();
});

it("searches live rooms with a persistent label and recovers from no matches", async () => {
  const user = userEvent.setup();
  mount();
  const search = await screen.findByRole("searchbox", { name: "Search live rooms" });
  await user.type(search, "missing-room");
  expect(screen.getByText("No live rooms match your search.")).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /Monitor room/ })).not.toBeInTheDocument();
  await user.clear(search);
  await user.type(search, "201");
  expect(screen.getByRole("link", { name: /Monitor room/ })).toBeInTheDocument();
});

it("filters the candidate list without changing room totals", async () => {
  const user = userEvent.setup();
  mount(true);
  await screen.findByText("Checked-in student");
  const search = screen.getByRole("searchbox", { name: "Search candidates" });
  await user.type(search, "A1");
  expect(screen.getByText("Checked-in student")).toBeInTheDocument();
  await user.selectOptions(screen.getByRole("combobox", { name: "Connection" }), "online");
  expect(screen.getByText("No candidates match these filters.")).toBeInTheDocument();
  expect(screen.queryByText("Checked-in student")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Clear candidate filters" }));
  expect(screen.getByText("Checked-in student")).toBeInTheDocument();
});
