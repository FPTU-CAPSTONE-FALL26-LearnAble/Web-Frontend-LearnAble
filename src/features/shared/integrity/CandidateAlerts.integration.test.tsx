import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, expect, it, vi } from "vitest";
import { RoomMonitoringRoute } from "@/features/examiner/routes/RoomMonitoringRoute";
import { AttendanceRoute } from "@/features/lecturer/exams/routes/AttendanceRoute";

const api = vi.hoisted(() => ({ monitoring: vi.fn(), reviews: vi.fn(), history: vi.fn(), schedules: vi.fn(), rooms: vi.fn(), seats: vi.fn(), seatMap: vi.fn(), students: vi.fn() }));
vi.mock("@/api/examOperations", async (original) => ({ ...await original<typeof import("@/api/examOperations")>(), getExamMonitoring: api.monitoring, getScheduleIntegrityReviews: api.reviews, getAttemptIntegrity: api.history }));
vi.mock("@/api/exams", async (original) => ({ ...await original<typeof import("@/api/exams")>(), getExamSchedules: api.schedules, getExamRooms: api.rooms, getExamSeatMap: api.seatMap, getExamStudents: api.students }));
vi.mock("@/api/admin", async (original) => ({ ...await original<typeof import("@/api/admin")>(), getRoomSeats: api.seats }));
const names = ["Signal student", "Camera student", "Suspected student", "Violation student", "Waiting student"];
beforeEach(() => {
  vi.clearAllMocks();
  const start = new Date(Date.now() - 60_000).toISOString();
  const end = new Date(Date.now() + 3_600_000).toISOString();
  const students = names.map((studentName, index) => ({ enrollmentId: `e${index}`, studentId: `s${index}`, studentCode: `SE${index}`, studentName, seatCode: `A${index + 1}`, seatId: `seat${index}`, attemptId: index === 4 ? null : `a${index}`, attemptStatus: index === 4 ? null : "Active", connectionStatus: index === 0 ? "Offline" : index === 4 ? "Unknown" : "Online", cameraStatus: index === 1 ? "DeviceUnavailable" : "Recording", answeredQuestionCount: 0, totalQuestionCount: 2, attendanceStatus: "Present", attemptProgress: index === 4 ? "Unknown" : "InProgress", checkedInAt: start }));
  const seats = students.map((student, index) => ({ seatId: `seat${index}`, seatCode: student.seatCode, rowNumber: 1, columnNumber: index + 1, isAvailable: true, hasComputer: true, hasCamera: true, student }));
  api.monitoring.mockResolvedValue({ serverTime: start, students });
  api.reviews.mockImplementation(async (_id, filters) => ({ items: filters.Page === 1 ? [{ attemptId: "a2", studentId: "s2", status: "PendingReview", revision: "rev2" }] : [{ attemptId: "a3", studentId: "s3", status: "PendingReview", revision: "rev3" }], totalPages: 2 }));
  api.history.mockImplementation(async (id) => ({ status: "PendingReview", events: { items: [{ eventType: "Reported", reportKind: id === "a3" ? "Observed" : "Suspected", createdAt: start }], totalPages: 1 } }));
  api.schedules.mockResolvedValue({ items: [{ examScheduleId: "sc", examRoomId: "room", examName: "CSD201", status: "Open", startsAt: start, endsAt: end, entryOpensAt: start }], hasNextPage: false });
  api.rooms.mockResolvedValue({ items: [{ examRoomId: "room", name: "Room 201", capacity: 20 }] });
  api.seats.mockResolvedValue(seats);
  api.seatMap.mockResolvedValue({ roomName: "Room 201", startsAt: start, endsAt: end, scheduleStatus: "Open", seats });
  api.students.mockResolvedValue({ items: students, totalCount: students.length });
});
function mount(lecturer: boolean) {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}><MemoryRouter initialEntries={[lecturer ? "/lecturer/exams/sc/attendance" : "/examiner/monitoring/room"]}><Routes><Route path="/lecturer/exams/:examId/attendance" element={<AttendanceRoute />} /><Route path="/examiner/monitoring/:roomId" element={<RoomMonitoringRoute />} /></Routes></MemoryRouter></QueryClientProvider>);
}
function assertColours() {
  for (const name of names.slice(0, 3)) for (const item of screen.getAllByText(name)) expect(item.closest("tr,article,li")).toHaveClass("bg-warning/40");
  for (const item of screen.getAllByText("Violation student")) expect(item.closest("tr,article,li")).toHaveClass("bg-destructive/10");
  for (const item of screen.getAllByText("Waiting student")) expect(item.closest("tr,article,li")).not.toHaveClass("bg-warning/40");
}
it("uses the same persisted severity for Examiner list and full seating map", async () => {
  mount(false);
  await screen.findByText("Violation reported");
  assertColours();
  expect(screen.getByRole("button", { name: "Report incident for Violation student" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Seating map" }));
  await waitFor(assertColours);
  expect(api.reviews).toHaveBeenCalledWith("sc", { Page: 2, PageSize: 100 });
});
it("shows the same yellow/red incidents and report actions on Lecturer attendance and seats", async () => {
  mount(true);
  await waitFor(() => expect(screen.getAllByText("Violation reported")).toHaveLength(2));
  assertColours();
  expect(screen.getAllByRole("button", { name: "Report incident for Violation student" })).toHaveLength(2);
  expect(screen.queryByRole("button", { name: "Report incident for Waiting student" })).not.toBeInTheDocument();
});
