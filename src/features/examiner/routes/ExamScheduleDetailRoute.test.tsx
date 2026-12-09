import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ExamScheduleRoomDetail as ExamScheduleDetailRoute } from "../components/ExamScheduleRoomDetail";
import { useRoomPeopleDraft } from "../workflow/roomPeopleDraft";
const roster = vi.hoisted(() => ({ getExamGradebook: vi.fn() }));
vi.mock("@/api/grading", () => roster);

const exams = vi.hoisted(() => ({
  getExamSchedule: vi.fn(), getExamEnrollments: vi.fn(), getExamInvigilators: vi.fn(), getExamSeating: vi.fn(),
  getScheduleValidation: vi.fn(), getExamShifts: vi.fn(), publishExamSchedule: vi.fn(), cancelExamSchedule: vi.fn(),
  getSharedExamShift: vi.fn(async () => ({ shiftId: "shift-1", examSubjectId: "es-1", eTag: null })), getShiftPaperSelection: vi.fn(async () => ({ shiftId: "shift-1", versionId: "v1", releasedAt: null })),
  getExamSubject: vi.fn(async () => ({ examSubjectId: "es-1", subjectId: "csd", semesterId: "fall", examTypeId: "fe" })),
  getSealedExamPaper: vi.fn(async () => ({ versionId: "v1", examSubjectId: "es-1", subjectId: "csd", semesterId: "fall", examTypeId: "fe", versionNumber: 1, name: "CSD FE", durationMinutes: 90, questionCount: 8, totalScore: 8 })),
  getExamTypes: vi.fn(async () => [{ examTypeId: "fe", code: "FE" }]),
  getSealedExamPapers: vi.fn(async () => []), selectShiftPaper: vi.fn(), releaseShiftPaper: vi.fn(),
  deleteExamSchedule: vi.fn(), updateExamSchedule: vi.fn(),
  addExamEnrollments: vi.fn(), updateExamEnrollment: vi.fn(), cancelExamEnrollment: vi.fn(), autoAssignSeats: vi.fn(), setExamInvigilators: vi.fn(), validateInvigilatorImport: vi.fn(),
}));
const admin = vi.hoisted(() => ({ getRoomSeats: vi.fn() }));
const invigilation = vi.hoisted(() => ({ validateStudentImport: vi.fn() }));
vi.mock("@/api/exams", () => exams);
vi.mock("@/api/admin", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/admin")>()), ...admin }));
vi.mock("@/api/invigilation", () => invigilation);

const iso = (date: string, time: string) => new Date(`${date}T${time}`).toISOString();
const schedule = (status: string) => ({
  examScheduleId: "sch-1", examSubjectId: "es-1", examName: "CSD_FE", examShiftId: "shift-1", examRoomId: "room-1", roomName: "Lab Beta 204",
  startsAt: iso("2099-11-14", "07:10"), endsAt: iso("2099-11-14", "08:40"), entryOpensAt: iso("2099-11-14", "07:10"), entryClosesAt: iso("2099-11-14", "07:40"),
  status, examPaperId: null, invigilationSlotId: null, openedAt: null, openedBy: null, closedAt: null,
});

function show() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={["/examiner/schedule/sch-1"]}>
        <Routes><Route path="/examiner/schedule/:scheduleId" element={<ExamScheduleDetailRoute />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  useRoomPeopleDraft.setState({ rooms: {} });
  vi.clearAllMocks();
  roster.getExamGradebook.mockResolvedValue({ results: { items: [{ studentId: "s1", userCode: "SE1234" }, { studentId: "s2", userCode: "SE1235" }], pageNumber: 1, pageSize: 100, totalCount: 2, totalPages: 1, hasNextPage: false, hasPreviousPage: false } });
  exams.getExamEnrollments.mockResolvedValue([
    { enrollmentId: "e1", examScheduleId: "sch-1", studentId: "s1", studentName: "Tran Quoc Toan", extraTimeMinutes: 15, accommodationNotes: null, registeredAt: "2026-11-01", status: "Registered" },
    { enrollmentId: "e2", examScheduleId: "sch-1", studentId: "s2", studentName: "Ronal Do", extraTimeMinutes: 0, accommodationNotes: null, registeredAt: "2026-11-01", status: "Registered" },
  ]);
  exams.getExamInvigilators.mockResolvedValue([
    { assignmentId: "a1", examScheduleId: "sch-1", lecturerId: "l1", lecturerName: "Lecturer One", assignmentRole: "Chief", assignedAt: "2026-11-01", status: "Active" },
  ]);
  exams.getExamSeating.mockResolvedValue([
    { studentExamSheetId: "x1", enrollmentId: "e1", studentId: "s1", seatId: "seat-1", seatCode: "A1", rowNumber: 1, columnNumber: 1, attendanceStatus: "NotCheckedIn" },
    { studentExamSheetId: "x2", enrollmentId: "e2", studentId: "s2", seatId: "seat-2", seatCode: "A2", rowNumber: 1, columnNumber: 2, attendanceStatus: "NotCheckedIn" },
  ]);
  exams.getExamShifts.mockResolvedValue({ items: [] });
  admin.getRoomSeats.mockResolvedValue([
    { seatId: "seat-1", seatCode: "A1", rowNumber: 1, columnNumber: 1, isAvailable: true, hasComputer: true, hasCamera: true },
    { seatId: "seat-2", seatCode: "A2", rowNumber: 1, columnNumber: 2, isAvailable: true, hasComputer: true, hasCamera: true },
    { seatId: "seat-3", seatCode: "A3", rowNumber: 1, columnNumber: 3, isAvailable: true, hasComputer: true, hasCamera: true },
  ]);
});

describe("exam schedule page", () => {
  it("shows only the selected active invigilator after publication, excluding cancelled history", async () => {
    exams.getExamSchedule.mockResolvedValue(schedule("Published"));
    exams.getExamInvigilators.mockResolvedValue([
      { assignmentId: "a1", lecturerId: "l1", lecturerName: "Lecturer One", assignmentRole: "Chief", status: "Assigned" },
      ...[2, 3, 4, 5].map(number => ({ assignmentId: `a${number}`, lecturerId: `l${number}`, lecturerName: `Excluded Lecturer ${number}`, assignmentRole: "Assistant", status: "Cancelled" })),
    ]);
    show();
    await screen.findByText("Lecturer One", { selector: "span" });
    expect(screen.queryByText(/Excluded Lecturer/)).not.toBeInTheDocument();
    const heading = screen.getByRole("heading", { name: "Invigilators" });
    expect(heading.closest("header")).toHaveTextContent("1 in total");
    expect(screen.queryByRole("checkbox", { name: "Include Lecturer One" })).not.toBeInTheDocument();
  });

  it("keeps a renewed assignment local until Publish is clicked", async () => {
    exams.getExamSchedule.mockResolvedValue(schedule("Draft"));
    exams.getScheduleValidation.mockResolvedValue({ isValid: false, errors: ["Assign a Chief"] });
    exams.getExamInvigilators.mockResolvedValue([{ assignmentId: "a1", lecturerId: "l1", lecturerName: "Lecturer One", assignmentRole: "Chief", status: "Cancelled" }]);
    exams.setExamInvigilators.mockResolvedValue([]);
    show();
    const lecturer = await screen.findByRole("checkbox", { name: "Include Lecturer One" });
    expect(lecturer).not.toBeChecked();
    fireEvent.click(lecturer);
    expect(exams.setExamInvigilators).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Publish schedule" }));
    await waitFor(() => expect(exams.setExamInvigilators).toHaveBeenCalledWith("sch-1", [{ lecturerId: "l1", assignmentRole: "Chief" }]));
    await waitFor(() => expect(exams.getScheduleValidation.mock.calls.length).toBeGreaterThan(1));
  });
  it("selects imported people by default and saves excluded students and invigilators", async () => {
    exams.getExamSchedule.mockResolvedValue(schedule("Draft"));
    exams.getScheduleValidation.mockResolvedValue({ isValid: false, errors: [] });
    show();
    const student = await screen.findByRole("checkbox", { name: "Include Tran Quoc Toan" });
    const lecturer = screen.getByRole("checkbox", { name: "Include Lecturer One" });
    expect(student).toBeChecked();
    expect(lecturer).toBeChecked();
    fireEvent.click(student);
    expect(exams.cancelExamEnrollment).not.toHaveBeenCalled();
    await waitFor(() => expect(lecturer).not.toBeDisabled());
    fireEvent.click(lecturer);
    expect(exams.setExamInvigilators).not.toHaveBeenCalled();
    expect(student).not.toBeChecked();
    expect(lecturer).not.toBeChecked();
    expect(screen.queryByRole("button", { name: "Save selection" })).not.toBeInTheDocument();
  });
  it("offers both templates and blocks invalid students with row details before enrollment", async () => {
    exams.getExamSchedule.mockResolvedValue(schedule("Draft"));
    exams.getScheduleValidation.mockResolvedValue({ isValid: false, errors: [] });
    invigilation.validateStudentImport.mockResolvedValue({ canContinue: false, invalidRows: 1, errors: [], rows: [
      { rowNumber: 2, studentCode: "SE9999", isValid: false, errors: [{ rowNumber: 2, column: "Student Code", code: "STUDENT_NOT_FOUND", message: "Not found" }] },
    ] });
    show();
    const input = await screen.findByLabelText("Choose student import file");
    expect(screen.getByRole("button", { name: "Student template" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Lecturer template" })).toBeEnabled();
    fireEvent.change(input, { target: { files: [new File(["data"], "students.csv")] } });
    expect(await screen.findByRole("alert")).toHaveTextContent(".xlsx");
    expect(invigilation.validateStudentImport).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { files: [new File(["data"], "students.xlsx")] } });
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Row 2 · SE9999 · Student Code"));
    expect(exams.addExamEnrollments).not.toHaveBeenCalled();
    expect(exams.autoAssignSeats).not.toHaveBeenCalled();
  });
  it("shows a published schedule as ready, not as an error", async () => {
    exams.getExamSchedule.mockResolvedValue(schedule("Published"));
    exams.getScheduleValidation.mockResolvedValue({ isValid: false, errors: ["Schedule is not Draft."] });
    show();
    expect(await screen.findByRole("heading", { name: "CSD_FE" })).toBeInTheDocument();
    expect(screen.getByText("Published", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText("07:10 – 08:40")).toBeInTheDocument();
    expect(screen.getByText("90 minutes in the room")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Entry window: 07:10–07:40"));
    expect(screen.getByRole("img", { name: /Students may enter from 07:10 to 07:40, leaving 60 minutes/ })).toBeInTheDocument();
    // The only "problem" the Backend names is that the schedule is no longer a draft, which is no problem.
    expect(screen.queryByText("Schedule is not Draft.")).not.toBeInTheDocument();
    expect(screen.queryByText("Action required")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Publish schedule" })).not.toBeInTheDocument();
  });

  it("lists the students with their seats and extra time, and the invigilators with their roles", async () => {
    exams.getExamSchedule.mockResolvedValue(schedule("Published"));
    exams.getScheduleValidation.mockResolvedValue({ isValid: true, errors: [] });
    show();
    const table = await screen.findByRole("table", { name: /Students of this schedule/ });
    expect(within(table).getByText("Tran Quoc Toan")).toBeInTheDocument();
    expect(within(table).getByText("+15 min")).toBeInTheDocument();
    expect(within(table).getAllByRole("row")).toHaveLength(3);
    expect(within(table).getByText("Tran Quoc Toan").closest("tr")).toHaveTextContent("A1Registered");
    // The chief is named in the summary tile and again in the list, where the role is shown.
    expect(screen.getAllByText("Lecturer One").length).toBeGreaterThan(0);
    expect(screen.getByText("Chief")).toBeInTheDocument();
    expect(screen.getByText("1 with extra time")).toBeInTheDocument();
  });

  it("draws the seating plan of the room with the free seats", async () => {
    exams.getExamSchedule.mockResolvedValue(schedule("Published"));
    exams.getScheduleValidation.mockResolvedValue({ isValid: true, errors: [] });
    show();
    const plan = await screen.findByRole("region", { name: "Seating plan" });
    expect(await within(plan).findByLabelText("Seat A3, free")).toBeInTheDocument();
    expect(within(plan).getByLabelText("Seat A1, Tran Quoc Toan")).toBeInTheDocument();
    expect(screen.getByText("of 3 in the room")).toBeInTheDocument();
  });

  it("says what to fix on a draft, and keeps Publish switched off until it is ready", async () => {
    exams.getExamSchedule.mockResolvedValue(schedule("Draft"));
    exams.getScheduleValidation.mockResolvedValue({ isValid: false, errors: ["Selected rooms do not have enough suitable seats."] });
    show();
    expect(await screen.findByText("A few things to fix before publishing")).toBeInTheDocument();
    expect(screen.getByText("Selected rooms do not have enough suitable seats.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Publish schedule" })).toBeDisabled();
  });

  it("lets a ready draft be published", async () => {
    exams.getExamSchedule.mockResolvedValue(schedule("Draft"));
    exams.getScheduleValidation.mockResolvedValue({ isValid: true, errors: [] });
    show();
    expect(await screen.findByText("Ready to publish")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Publish schedule" })).toBeEnabled();
  });

  it("imports students, assigns seats, and imports invigilators from the draft schedule", async () => {
    exams.getExamSchedule.mockResolvedValue(schedule("Draft"));
    exams.getScheduleValidation.mockResolvedValue({ isValid: false, errors: [] });
    invigilation.validateStudentImport.mockResolvedValue({ canContinue: true, invalidRows: 0, rows: [{ isValid: true, studentId: "s3", extraTimeMinutes: 10, accommodationNotes: null }] });
    exams.validateInvigilatorImport.mockResolvedValue({ canContinue: true, invalidRows: 0, rows: [{ isValid: true, lecturerId: "l2" }, { isValid: true, lecturerId: "l3" }] });
    exams.addExamEnrollments.mockResolvedValue([]);
    exams.autoAssignSeats.mockResolvedValue([]);
    exams.setExamInvigilators.mockResolvedValue([]);
    show();
    const studentInput = await screen.findByLabelText("Choose student import file");
    fireEvent.change(studentInput, { target: { files: [new File(["students"], "students.xlsx")] } });
    await waitFor(() => expect(exams.addExamEnrollments).toHaveBeenCalledWith("sch-1", [{ studentId: "s3", extraTimeMinutes: 10, accommodationNotes: null }]));
    await waitFor(() => expect(exams.autoAssignSeats).toHaveBeenCalledWith("sch-1"));
    const lecturerInput = screen.getByLabelText("Choose lecturer import file");
    fireEvent.change(lecturerInput, { target: { files: [new File(["lecturers"], "lecturers.xlsx")] } });
    await waitFor(() => expect(exams.setExamInvigilators).toHaveBeenCalledWith("sch-1", [
      { lecturerId: "l2", assignmentRole: "Chief" },
      { lecturerId: "l3", assignmentRole: "Assistant" },
    ]));
  });
});

it("reimports the latest file by updating retained students, adding new ones and cancelling removed ones", async () => {
  exams.getExamSchedule.mockResolvedValue(schedule("Draft"));
  exams.getScheduleValidation.mockResolvedValue({ isValid: false, errors: [] });
  invigilation.validateStudentImport.mockResolvedValue({ canContinue: true, invalidRows: 0, rows: [
    { isValid: true, studentId: "s1", extraTimeMinutes: 30, accommodationNotes: "Screen reader" },
    { isValid: true, studentId: "s3", extraTimeMinutes: 0, accommodationNotes: null },
  ] });
  show();
  fireEvent.change(await screen.findByLabelText("Choose student import file"), { target: { files: [new File(["new list"], "students.xlsx")] } });
  await waitFor(() => expect(exams.autoAssignSeats).toHaveBeenCalledWith("sch-1"));
  expect(exams.updateExamEnrollment).toHaveBeenCalledWith("sch-1", "e1", { extraTimeMinutes: 30, accommodationNotes: "Screen reader" });
  expect(exams.addExamEnrollments).toHaveBeenCalledWith("sch-1", [{ studentId: "s3", extraTimeMinutes: 0, accommodationNotes: null }]);
  expect(exams.cancelExamEnrollment).toHaveBeenCalledWith("sch-1", "e2");
});

it("keeps the current roster when an import contains no valid students", async () => {
  exams.getExamSchedule.mockResolvedValue(schedule("Draft"));
  exams.getScheduleValidation.mockResolvedValue({ isValid: false, errors: [] });
  invigilation.validateStudentImport.mockResolvedValue({ canContinue: true, invalidRows: 0, rows: [] });
  show();
  fireEvent.change(await screen.findByLabelText("Choose student import file"), { target: { files: [new File(["empty"], "empty.xlsx")] } });
  expect(await screen.findByRole("alert")).toHaveTextContent("current list has not been changed");
  expect(exams.cancelExamEnrollment).not.toHaveBeenCalled();
  expect(exams.addExamEnrollments).not.toHaveBeenCalled();
});

it("reports a failed replacement without claiming the new file was saved", async () => {
  exams.getExamSchedule.mockResolvedValue(schedule("Draft"));
  exams.getScheduleValidation.mockResolvedValue({ isValid: false, errors: [] });
  invigilation.validateStudentImport.mockResolvedValue({ canContinue: true, invalidRows: 0, rows: [{ isValid: true, studentId: "s3", extraTimeMinutes: 0, accommodationNotes: null }] });
  exams.addExamEnrollments.mockRejectedValueOnce(new Error("Room capacity exceeded"));
  show();
  fireEvent.change(await screen.findByLabelText("Choose student import file"), { target: { files: [new File(["new list"], "students.xlsx")] } });
  expect(await screen.findByRole("alert")).toHaveTextContent("Room capacity exceeded");
  expect(exams.cancelExamEnrollment).toHaveBeenCalledWith("sch-1", "e1");
  expect(screen.queryByText("Student list saved from students.xlsx.")).not.toBeInTheDocument();
  expect(exams.autoAssignSeats).not.toHaveBeenCalled();
});

it("groups timing, room summary and package in one panel without draft warnings on an open room", async () => {
  exams.getExamSchedule.mockResolvedValue(schedule("Open"));
  exams.getScheduleValidation.mockResolvedValue({ isValid: false, errors: ["Shift has already started."] });
  show();
  const panel = await screen.findByRole("region", { name: "Exam package" });
  expect(within(panel).getByRole("region", { name: "When" })).toBeInTheDocument();
  expect(within(panel).getByLabelText("Summary")).toBeInTheDocument();
  expect(within(panel).getByText("Shift overview")).toBeInTheDocument();
  expect(within(panel).getByText(/The assigned Chief closes this room/)).toBeInTheDocument();
  expect(screen.queryByText("Shift has already started.")).not.toBeInTheDocument();
});

it("shows a recoverable error when the room seat map cannot be loaded", async () => {
  exams.getExamSchedule.mockResolvedValue(schedule("Open"));
  admin.getRoomSeats.mockRejectedValueOnce(new Error("Seats unavailable"));
  show();
  fireEvent.click(await screen.findByRole("button", { name: "Retry room details" }));
  expect(await screen.findByLabelText("Seat A3, free")).toBeInTheDocument();
});

it("shows student codes when enrollments omit them, matched by student ID", async () => {
  roster.getExamGradebook.mockResolvedValue({ results: { items: [{ studentId: "s2", userCode: "SE1235" }, { studentId: "s1", userCode: "SE1234" }], pageNumber: 1, pageSize: 100, totalCount: 2, totalPages: 1, hasNextPage: false, hasPreviousPage: false } });
  exams.getExamSchedule.mockResolvedValue(schedule("Published"));
  show();
  const code = await screen.findByText("SE1234");
  expect(code.closest("tr")).toHaveTextContent("Tran Quoc Toan");
  expect(screen.getByText("SE1235").closest("tr")).toHaveTextContent("Ronal Do");
});

it("reads later code pages and keeps the enrollment code when supplied", async () => {
  exams.getExamEnrollments.mockResolvedValue([
    { enrollmentId: "e1", studentId: "s1", studentName: "Student One", studentCode: "SE-DIRECT", status: "Registered", extraTimeMinutes: 0 },
    { enrollmentId: "e2", studentId: "s2", studentName: "Student Two", status: "Registered", extraTimeMinutes: 0 },
  ]);
  roster.getExamGradebook.mockImplementation(async (_schedule, page) => ({ results: { items: page === 1 ? [{ studentId: "s1", userCode: "SE-OTHER" }] : [{ studentId: "s2", userCode: "SE-PAGE2" }], pageNumber: page, pageSize: 100, totalCount: 101, totalPages: 2, hasNextPage: page === 1, hasPreviousPage: page > 1 } }));
  exams.getExamSchedule.mockResolvedValue(schedule("Published"));
  show();
  expect(await screen.findByText("SE-PAGE2")).toBeInTheDocument();
  expect(screen.getByText("SE-DIRECT")).toBeInTheDocument();
  expect(screen.queryByText("SE-OTHER")).not.toBeInTheDocument();
  expect(roster.getExamGradebook).toHaveBeenCalledWith("sch-1", 2, 100);
});
it("does not fetch gradebook data when all enrollment codes are present", async () => {
  exams.getExamEnrollments.mockResolvedValue([{ enrollmentId: "e1", studentId: "s1", studentName: "Student One", studentCode: "SE-DIRECT", status: "Registered", extraTimeMinutes: 0 }]);
  exams.getExamSchedule.mockResolvedValue(schedule("Published"));
  show();
  expect(await screen.findByText("SE-DIRECT")).toBeInTheDocument();
  expect(roster.getExamGradebook).not.toHaveBeenCalled();
});
it("keeps the roster visible when code lookup fails and offers retry", async () => {
  roster.getExamGradebook.mockRejectedValueOnce(new Error("offline"));
  exams.getExamSchedule.mockResolvedValue(schedule("Published"));
  show();
  const retry = await screen.findByRole("button", { name: "Retry student codes" });
  expect(screen.getByText("Tran Quoc Toan")).toBeVisible();
  expect(screen.queryByText("s1")).not.toBeInTheDocument();
  fireEvent.click(retry);
  expect(await screen.findByText("SE1234")).toBeInTheDocument();
});
