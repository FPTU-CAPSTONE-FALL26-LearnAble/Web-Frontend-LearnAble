import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { vi } from "vitest";
import { ExamScheduleDashboardRoute } from "./ExamScheduleDashboardRoute";

const api = vi.hoisted(() => ({
  getExamSchedules: vi.fn(),
  getExamRooms: vi.fn(),
  getExamInvigilators: vi.fn(),
}));
vi.mock("@/api/exams", () => ({
  getExamSchedules: api.getExamSchedules,
  getExamRooms: api.getExamRooms,
  getExamInvigilators: api.getExamInvigilators,
  cancelExamSchedule: vi.fn(),
  deleteExamSchedule: vi.fn(),
}));
vi.mock("@/features/auth/hooks/useExpiredSession", () => ({ useExpiredSession: vi.fn() }));
vi.mock("@/shared/a11y/useRouteAnnouncer", () => ({ useRouteAnnouncer: vi.fn() }));

const page = <T,>(items: T[]) => ({
  items, pageNumber: 1, pageSize: 100, totalCount: items.length, totalPages: 1,
  hasPreviousPage: false, hasNextPage: false,
});
const schedule = (index: number, status: string) => ({
  examScheduleId: `schedule-${index}`, examShiftId: `shift-${index}`,
  examSubjectId: "exam-subject-1", examRoomId: `room-${index}`,
  examName: `CSD201 Shift ${index}`, roomName: `Lab ${index}`,
  startsAt: "2026-12-10T08:00:00Z", endsAt: "2026-12-10T09:30:00Z",
  entryOpensAt: "2026-12-10T07:45:00Z", entryClosesAt: "2026-12-10T08:15:00Z",
  status,
});

it("separates active shifts from draft history and paginates filtered rooms", async () => {
  api.getExamSchedules.mockResolvedValue(page([
    ...Array.from({ length: 7 }, (_, index) => schedule(index + 1, "Open")),
    ...Array.from({ length: 6 }, (_, index) => schedule(index + 8, "Draft")),
  ]));
  api.getExamRooms.mockResolvedValue(page(Array.from({ length: 8 }, (_, index) => ({
    examRoomId: `room-${index + 1}`, roomCode: `R${index + 1}`,
    name: `Lab ${index + 1}`, building: "Main", capacity: 20, isActive: true,
  }))));
  api.getExamInvigilators.mockResolvedValue([]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter><ExamScheduleDashboardRoute /></MemoryRouter></QueryClientProvider>);

  const active = await screen.findByRole("region", { name: "Published and operational shifts" });
  await waitFor(() => expect(within(active).getAllByRole("article")).toHaveLength(5));
  const history = screen.getByRole("region", { name: "Draft & history" });
  expect(within(history).getAllByRole("article")).toHaveLength(5);
  expect(within(active).queryByText("CSD201 Shift 8")).not.toBeInTheDocument();

  fireEvent.click(within(screen.getByRole("navigation", { name: "Published shift pages" })).getByRole("button", { name: "Next" }));
  expect(within(active).getByText("CSD201 Shift 6")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Search shifts"), { target: { value: "Shift 2" } });
  expect(within(active).getAllByRole("article")).toHaveLength(1);
  expect(within(active).getByText("CSD201 Shift 2")).toBeInTheDocument();

  const rooms = screen.getByRole("region", { name: "Rooms in active shifts" });
  expect(active.parentElement).toContainElement(rooms);
  expect(history.closest("aside")).toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "Staffing coverage" })).not.toBeInTheDocument();
  expect(api.getExamInvigilators).not.toHaveBeenCalled();
  expect(within(rooms).getAllByRole("listitem")).toHaveLength(5);
  fireEvent.change(screen.getByLabelText("Search rooms"), { target: { value: "Lab 7" } });
  expect(within(rooms).getAllByRole("listitem")).toHaveLength(1);
  expect(within(rooms).getByText("Lab 7")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Search rooms"), { target: { value: "Lab 8" } });
  expect(within(rooms).queryByText("Lab 8")).not.toBeInTheDocument();
  expect(within(rooms).getByText("No rooms match these filters.")).toBeInTheDocument();
});
