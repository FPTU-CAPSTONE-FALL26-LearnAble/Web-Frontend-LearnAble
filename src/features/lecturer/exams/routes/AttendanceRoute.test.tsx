import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router";
import { AttendanceRoute } from "./AttendanceRoute";
import { getAccountPhoto } from "@/api/accountPhotos";

vi.mock("@/api/accountPhotos", () => ({ getAccountPhoto: vi.fn(async () => null) }));

const exams = vi.hoisted(() => ({
  getExamSeatMap: vi.fn(),
  getExamStudents: vi.fn(),
  getExamSchedule: vi.fn(),
  getExamPapers: vi.fn(async () => []),
  getShiftPaperSelection: vi.fn(),
  getSharedExamShift: vi.fn(),
  checkInStudent: vi.fn(async () => ({})),
  undoCheckInStudent: vi.fn(async () => ({})),
  checkOutStudent: vi.fn(async () => ({})),
  markStudentAbsent: vi.fn(async () => ({})),
  undoStudentAbsence: vi.fn(async () => ({})),
  openExamSchedule: vi.fn(async () => ({})),
  closeExamSchedule: vi.fn(async () => ({ examScheduleId: "sc", status: "Closed", closedAt: new Date().toISOString() })),
}));
vi.mock("@/api/exams", () => exams);

const student = (id: string, name: string, overrides: Record<string, unknown> = {}) => ({
  enrollmentId: id, studentId: `s-${id}`, studentCode: `SE-${id}`, studentName: name, seatId: `seat-${id}`, seatCode: `A${id}`,
  attendanceStatus: "NotCheckedIn", checkedInAt: null, checkedInBy: null, checkedOutAt: null, checkedOutBy: null,
  attemptProgress: "Unknown", attemptId: null, absentAt: null, absentBy: null, absenceRecordedAutomatically: false, eTag: `"rev-${id}"`, ...overrides,
});

function load(status: "Published" | "Open", people: ReturnType<typeof student>[], shiftEnded = false) {
  const startsAt = new Date(Date.now() - (shiftEnded ? 120 : 30) * 60_000).toISOString();
  const endsAt = new Date(Date.now() + (shiftEnded ? -10 : 60) * 60_000).toISOString();
  exams.getExamSeatMap.mockResolvedValue({ examScheduleId: "sc", examShiftId: "sh", examRoomId: "r", roomName: "Lab 204", scheduleStatus: status, startsAt, endsAt, seats: people.map((p) => ({ seatId: p.seatId, seatCode: p.seatCode, rowNumber: 1, columnNumber: 1, isAvailable: true, hasComputer: true, hasCamera: true, student: p })) });
  exams.getExamStudents.mockResolvedValue({ items: people, totalCount: people.length, totalPages: 1, pageNumber: 1, pageSize: 50 });
  const router = createMemoryRouter([{ path: "/lecturer/exams/:examId/attendance", element: <AttendanceRoute /> }], { initialEntries: ["/lecturer/exams/sc/attendance"] });
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><RouterProvider router={router} /></QueryClientProvider>);
}

beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = () => false;
  HTMLElement.prototype.scrollIntoView = () => {};
});
beforeEach(() => vi.clearAllMocks());

describe("Lecturer attendance", () => {
  it("keeps the same portrait images and signed URL when a student checks in", async () => {
    const user = userEvent.setup();
    vi.mocked(getAccountPhoto).mockResolvedValueOnce({ url: "https://photos.example/student.jpg", expiresAt: new Date(Date.now() + 300_000).toISOString() });
    const candidate = student("1", "An");
    load("Published", [candidate]);
    await waitFor(() => expect(screen.getAllByRole("img", { name: "An" })).toHaveLength(2));
    const portraits = screen.getAllByRole("img", { name: "An" });
    const room = await exams.getExamSeatMap();
    exams.checkInStudent.mockImplementationOnce(async () => {
      const updated = { ...candidate, attendanceStatus: "Present" };
      exams.getExamStudents.mockResolvedValue({ items: [updated], totalCount: 1 });
      exams.getExamSeatMap.mockResolvedValue({ ...room, seats: room.seats.map((seat: object) => ({ ...seat, student: updated })) });
      return {};
    });
    const list = screen.getByRole("region", { name: "Live student list" });
    await user.click(within(list).getByRole("button", { name: "Check in" }));
    await within(list).findByRole("button", { name: "Undo check-in" });
    expect(screen.getAllByRole("img", { name: "An" })).toEqual(portraits);
    portraits.forEach((portrait) => expect(portrait).toHaveAttribute("src", "https://photos.example/student.jpg"));
    expect(getAccountPhoto).toHaveBeenCalledTimes(1);
  });

  it("checks a student in before the exam opens", async () => {
    const user = userEvent.setup();
    load("Published", [student("1", "An")]);
    const list = await screen.findByRole("region", { name: "Live student list" });
    await user.click(within(list).getByRole("button", { name: "Check in" }));
    await waitFor(() => expect(exams.checkInStudent).toHaveBeenCalledWith("sc", "1"));
  });

  it("frames the report flag in both seating and attendance views", async () => {
    load("Open", [student("1", "An", { attendanceStatus: "Present", attemptId: "attempt-1" })]);
    const flags = await screen.findAllByRole("button", { name: "Report incident for An" });
    expect(flags).toHaveLength(2);
    for (const flag of flags) {
      expect(flag).toHaveAttribute("data-variant", "outline");
    }
    expect(flags[0]).toHaveAttribute("data-size", "exam-compact");
    expect(flags[1]).toHaveAttribute("data-size", "icon-exam");
  });

  it("marks a student absent during pre-exam attendance", async () => {
    const user = userEvent.setup();
    load("Published", [student("1", "An")]);
    const list = await screen.findByRole("region", { name: "Live student list" });
    await user.click(within(list).getByRole("button", { name: "Mark absent" }));
    await waitFor(() => expect(exams.markStudentAbsent).toHaveBeenCalledWith("sc", "1", '"rev-1"'));
  });

  it("locks check-in once the exam is open and offers to mark the missing student absent", async () => {
    const user = userEvent.setup();
    load("Open", [student("1", "An"), student("2", "Binh", { attendanceStatus: "Present" })]);
    expect(await screen.findByText(/Check-in is locked because the exam is open/)).toBeInTheDocument();
    const list = screen.getByRole("region", { name: "Live student list" });
    expect(within(list).queryByRole("button", { name: "Check in" })).not.toBeInTheDocument();
    await user.click(within(list).getByRole("button", { name: "Mark absent" }));
    await waitFor(() => expect(exams.markStudentAbsent).toHaveBeenCalledWith("sc", "1", '"rev-1"'));
  });

  it("undoes an absence with the student's ETag and says who recorded it", async () => {
    const user = userEvent.setup();
    load("Open", [student("1", "An", { attendanceStatus: "Absent", absenceRecordedAutomatically: false, absentAt: new Date().toISOString() })]);
    expect(await screen.findByText(/Marked absent by the lecturer/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Undo absence" }));
    await waitFor(() => expect(exams.undoStudentAbsence).toHaveBeenCalledWith("sc", "1", '"rev-1"'));
  });

  it("checks a student out only after they submitted", async () => {
    const user = userEvent.setup();
    load("Open", [student("1", "An", { attendanceStatus: "Present", attemptProgress: "Submitted" }), student("2", "Binh", { attendanceStatus: "Present", attemptProgress: "InProgress" })]);
    const list = await screen.findByRole("region", { name: "Live student list" });
    expect(within(list).getAllByRole("button", { name: "Check out" })).toHaveLength(1);
    await user.click(within(list).getByRole("button", { name: "Check out" }));
    await waitFor(() => expect(exams.checkOutStudent).toHaveBeenCalledWith("sc", "1"));
  });

  it("waits for the examiner to open a published exam", async () => {
    load("Published", [student("1", "An", { attendanceStatus: "Present" })]);
    expect(await screen.findByText(/Continue attendance until the examiner opens/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Open exam|End exam & close room/ })).not.toBeInTheDocument();
    expect(exams.getExamSchedule).not.toHaveBeenCalled();
    expect(exams.getSharedExamShift).not.toHaveBeenCalled();
    expect(exams.getShiftPaperSelection).not.toHaveBeenCalled();
    expect(exams.getExamPapers).not.toHaveBeenCalled();
    expect(exams.openExamSchedule).not.toHaveBeenCalled();
    expect(exams.closeExamSchedule).not.toHaveBeenCalled();
  });

  it("ends the room after the shift ended and the lecturer confirms", async () => {
    const user = userEvent.setup();
    load("Open", [student("1", "An", { attendanceStatus: "Present", attemptProgress: "Submitted" })], true);
    const room = await exams.getExamSeatMap();
    exams.closeExamSchedule.mockImplementationOnce(async () => {
      exams.getExamSeatMap.mockResolvedValue({ ...room, scheduleStatus: "Closed" });
      return { examScheduleId: "sc", status: "Closed", closedAt: new Date().toISOString() };
    });
    await user.click(await screen.findByRole("button", { name: "End exam & close room" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(exams.closeExamSchedule).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "End exam & close room" }));
    await waitFor(() => expect(exams.closeExamSchedule).toHaveBeenCalledWith("sc"));
    expect(await screen.findByText("This exam room is closed.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "End exam & close room" })).not.toBeInTheDocument();
  });

  it("does not allow closing before the scheduled end even if everyone submitted", async () => {
    load("Open", [student("1", "An", { attemptProgress: "Submitted" })]);
    expect(await screen.findByRole("button", { name: "End exam & close room" })).toBeDisabled();
    expect(exams.closeExamSchedule).not.toHaveBeenCalled();
  });

  it("closes early only after every student has checked out or is absent", async () => {
    load("Open", [student("1", "An", { attendanceStatus: "CheckedOut", attemptProgress: "Submitted" }), student("2", "Binh", { attendanceStatus: "Absent" })]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "End exam & close room" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "End exam & close room" }));
    await waitFor(() => expect(exams.closeExamSchedule).toHaveBeenCalledWith("sc"));
  });

  it("does not close an empty room early", async () => {
    load("Open", []);
    expect(await screen.findByRole("button", { name: "End exam & close room" })).toBeDisabled();
  });

  it("rechecks checkout before closing early", async () => {
    load("Open", [student("1", "An", { attendanceStatus: "CheckedOut", attemptProgress: "Submitted" })]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "End exam & close room" }));
    exams.getExamStudents.mockResolvedValueOnce({ items: [student("1", "An", { attendanceStatus: "Present", attemptProgress: "Submitted" })] });
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "End exam & close room" }));
    await waitFor(() => expect(exams.getExamStudents.mock.calls.length).toBeGreaterThanOrEqual(2));
    expect(exams.closeExamSchedule).not.toHaveBeenCalled();
  });

  it("keeps attendance visible and enables closing when the scheduled end is reached", async () => {
    load("Open", [student("1", "An", { attendanceStatus: "Present", attemptProgress: "Submitted" })]);
    const button = await screen.findByRole("button", { name: "End exam & close room" });
    expect(button).toBeDisabled();
    const room = exams.getExamSeatMap.mock.results[0].value;
    const { endsAt } = await room;
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date(endsAt));
      await waitFor(() => expect(button).toBeEnabled(), { timeout: 2500 });
      expect(screen.getByRole("region", { name: "Live student list" })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("blocks closing after the end time if a student is still taking the exam", async () => {
    load("Open", [student("1", "An", { attemptProgress: "InProgress" })], true);
    expect(await screen.findByRole("button", { name: "End exam & close room" })).toBeDisabled();
    expect(screen.getByText(/Wait until every student has submitted/)).toBeInTheDocument();
  });

  it("rechecks attempts when confirming so stale data cannot close the room", async () => {
    const user = userEvent.setup();
    load("Open", [student("1", "An", { attemptProgress: "Submitted" })], true);
    await user.click(await screen.findByRole("button", { name: "End exam & close room" }));
    exams.getExamStudents.mockResolvedValue({ items: [student("2", "Binh", { attemptProgress: "InProgress" })], totalCount: 1, totalPages: 1 });
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "End exam & close room" }));
    await waitFor(() => expect(exams.getExamStudents).toHaveBeenCalledTimes(3));
    expect(exams.closeExamSchedule).not.toHaveBeenCalled();
  });

  it("keeps the room open when the server refuses to close it", async () => {
    const user = userEvent.setup();
    exams.closeExamSchedule.mockRejectedValueOnce(new Error("Only the chief invigilator may close this room."));
    load("Open", [student("1", "An", { attemptProgress: "Submitted" })], true);
    await user.click(await screen.findByRole("button", { name: "End exam & close room" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "End exam & close room" }));
    await waitFor(() => expect(exams.closeExamSchedule).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(within(screen.getByRole("alertdialog")).getByRole("button", { name: "End exam & close room" })).toBeEnabled());
    expect(screen.queryByText("This exam room is closed.")).not.toBeInTheDocument();
  });

  it("counts students waiting for the exam", async () => {
    load("Published", [student("1", "An", { attendanceStatus: "Present" }), student("2", "Binh")]);
    const summary = await screen.findByRole("list", { name: "Seats" }).then(() => screen.getByLabelText("Attendance summary"));
    expect(within(summary).getByText("Waiting").nextElementSibling).toHaveTextContent("1");
    expect(within(summary).getByText("Not checked in").nextElementSibling).toHaveTextContent("1");
  });
});
