import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
const getRoom = vi.hoisted(() => vi.fn());
vi.mock("@/api/exams", () => ({ getExamSchedule: getRoom }));
import { ExamScheduleDetailRoute } from "./ExamScheduleDetailRoute";
function Destination() { const location = useLocation(); return <p>{location.pathname}{location.search}</p>; }
it("redirects an old room URL to the whole shift with the correct room selected", async () => {
  getRoom.mockResolvedValue({ examShiftId: "shift-1" });
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={["/examiner/schedule/room-2"]}><Routes><Route path="/examiner/schedule/:scheduleId" element={<ExamScheduleDetailRoute />} /><Route path="/examiner/schedule/shared/:shiftId" element={<Destination />} /></Routes></MemoryRouter></QueryClientProvider>);
  expect(await screen.findByText("/examiner/schedule/shared/shift-1?room=room-2")).toBeInTheDocument();
  expect(getRoom).toHaveBeenCalledWith("room-2");
});
