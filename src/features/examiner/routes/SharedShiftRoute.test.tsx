import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router";
import { SharedShiftRoute } from "./SharedShiftRoute";

const exams = vi.hoisted(() => ({
  getSharedExamShift: vi.fn(),
  getShiftPaperSelection: vi.fn(),
  getSealedExamPapers: vi.fn(async () => []),
  getExamSubject: vi.fn(),
  getSealedExamPaper: vi.fn(),
  getExamTypes: vi.fn(async () => [{ examTypeId: "fe", code: "FE" }]),
  getExamSchedule: vi.fn(),
  getExamSeating: vi.fn(async () => []),
  getExamShifts: vi.fn(async () => ({ items: [] })),
  getExamEnrollments: vi.fn(),
  getExamInvigilators: vi.fn(),
  getScheduleValidation: vi.fn(),
  selectShiftPaper: vi.fn(),
  releaseShiftPaper: vi.fn(),
  publishSharedExamShift: vi.fn(),
  openSharedExamShift: vi.fn(),
  cancelSharedExamShift: vi.fn(async () => ({})),
  endSharedExamShiftEarly: vi.fn(),
  getSharedExamShiftImage: vi.fn(),
  uploadSharedExamShiftImage: vi.fn(),
  removeSharedExamShiftImage: vi.fn(),
}));
vi.mock("@/api/exams", () => exams);
vi.mock("@/api/admin", () => ({ getRoomSeats: vi.fn(async () => []) }));

const attached = { selectionId: "a", shiftId: "sh", versionId: "v1", operationId: "o", selectedAt: "2026-11-14T01:00:00Z", releasedAt: null, consumedAt: null };

function LocationProbe() {
  const location = useLocation(); const navigate = useNavigate();
  return <><output aria-label="Current URL">{location.pathname}{location.search}</output><button onClick={() => navigate(-1)}>Go back</button><button onClick={() => navigate(1)}>Go forward</button></>;
}
function show(initial = "/examiner/schedule/shared/sh") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const rendered = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initial]}>
        <LocationProbe /><Routes>
          <Route path="/examiner/schedule/shared/:shiftId" element={<SharedShiftRoute />} />
          <Route path="/examiner/schedule/new/candidates" element={<p>People step</p>} />
          <Route path="/examiner/schedule" element={<p>Schedule list</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...rendered, client };
}

const roomSchedule = (id: string, status = "Draft") => ({ examScheduleId: id, examRoomId: `room-${id}`, examShiftId: "sh", examSubjectId: "exam-1", examName: "FE morning", roomName: id === "s1" ? "Lab 1" : "Lab 2", status, startsAt: "2026-11-20T09:00:00Z", endsAt: "2026-11-20T10:30:00Z", entryOpensAt: "2026-11-20T09:00:00Z", entryClosesAt: "2026-11-20T09:15:00Z" });
beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  exams.getSharedExamShift.mockResolvedValue({ shiftId: "sh", name: "FE morning", startsAt: "2026-11-20T09:00:00Z", endsAt: "2026-11-20T10:30:00Z", status: "Draft", eTag: '"s-1"', scheduleIds: ["s1", "s2"], examSubjectId: "exam-1" });
  exams.getExamSubject.mockResolvedValue({ examSubjectId: "exam-1", subjectId: "subject", semesterId: "semester", examTypeId: "fe" });
  exams.getSealedExamPaper.mockResolvedValue({ versionId: "v1", examSubjectId: "exam-1", subjectId: "subject", semesterId: "semester", examTypeId: "fe", versionNumber: 1, name: "Selected FE package", durationMinutes: 90, questionCount: 10, totalScore: 10 });
  exams.getExamSchedule.mockImplementation(async (id: string) => roomSchedule(id));
  exams.getExamEnrollments.mockImplementation(async (id: string) => (id === "s1" ? [{ enrollmentId: "e1", studentId: "st1", studentName: "Student One", status: "Registered", extraTimeMinutes: 0 }, { enrollmentId: "e2", studentId: "st2", status: "Cancelled", extraTimeMinutes: 0 }, { enrollmentId: "e3", studentId: "st3", studentName: "Student Three", status: "Registered", extraTimeMinutes: 0 }] : []));
  exams.getExamInvigilators.mockImplementation(async (id: string) => (id === "s1" ? [{ assignmentId: "i1", lecturerId: "l1", lecturerName: "Lecturer One", status: "Active", assignmentRole: "Chief" }] : []));
  exams.getScheduleValidation.mockImplementation(async (id: string) => (id === "s1" ? { isValid: true, errors: [] } : { isValid: false, errors: ["No invigilator is assigned."] }));
});

describe("SharedShiftRoute", () => {
  it("shows confirmed room closures without marking other rooms closed", async () => {
    exams.getShiftPaperSelection.mockResolvedValue(attached);
    exams.getExamSchedule.mockImplementation(async (id: string) => roomSchedule(id, id === "s1" ? "Closed" : "Open"));
    show();
    const rooms = await screen.findByRole("region", { name: "Rooms and people" });
    expect(await screen.findByText(/1\/2 rooms closed/)).toBeInTheDocument();
    expect(within(rooms).getAllByText("Closed")).toHaveLength(1);
    expect(within(rooms).queryByText("Ready")).not.toBeInTheDocument();
  });

  it("lists every room with its people and says what is wrong with a room", async () => {
    exams.getShiftPaperSelection.mockResolvedValue(attached);
    show();
    expect(await screen.findByRole("heading", { name: "FE morning" })).toBeInTheDocument();
    const rooms = await screen.findByRole("region", { name: "Rooms and people" });
    await userEvent.click(within(rooms).getByRole("button", { name: "Change room" }));
    const chooser = screen.getByRole("dialog");
    expect(await within(chooser).findByRole("button", { name: "View room Lab 1" })).toBeInTheDocument();
    expect(within(chooser).getByRole("button", { name: "View room Lab 2" })).toBeInTheDocument();
    expect(await screen.findByText("No invigilator is assigned.")).toBeInTheDocument();
  });

  it("holds the people step back until a package is attached", async () => {
    exams.getShiftPaperSelection.mockResolvedValue(null);
    exams.selectShiftPaper.mockRejectedValue(new Error("No matching package"));
    show();
    const rooms = await screen.findByRole("region", { name: "Rooms and people" });
    await within(rooms).findByText("Lab 1");
    expect(within(rooms).getByRole("button", { name: "Add students and invigilators" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Draw compatible paper" })).toBeEnabled();
  });

  it("does not offer Publish until every room has students and invigilators", async () => {
    exams.getShiftPaperSelection.mockResolvedValue(attached);
    show();
    expect(await screen.findByRole("button", { name: "Complete people setup first" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Publish shift" })).not.toBeInTheDocument();
    expect(screen.getAllByText("No invigilator is assigned.").length).toBeGreaterThan(0);
  });

  it("offers Publish once every room passes Backend validation", async () => {
    const user = userEvent.setup();
    exams.getShiftPaperSelection.mockResolvedValue(attached);
    exams.getScheduleValidation.mockResolvedValue({ isValid: true, errors: [] });
    exams.publishSharedExamShift.mockResolvedValue({});
    show();
    const publish = await screen.findByRole("button", { name: "Publish shift" });
    expect(publish).toBeEnabled();
    await user.click(publish);
    await waitFor(() => expect(exams.publishSharedExamShift).toHaveBeenCalledWith("sh", '"s-1"'));
    expect(await screen.findByText("Schedule list")).toBeInTheDocument();
  });

  it("does not attach a package while its current status cannot be loaded", async () => {
    exams.getShiftPaperSelection.mockRejectedValue(new Error("Selection not created yet"));
    show();
    expect(await screen.findByText("Status unknown")).toBeInTheDocument();
    expect(exams.selectShiftPaper).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Draw compatible paper" })).toBeDisabled();
  });

  it("carries the shift into the people step once a package is attached", async () => {
    const user = userEvent.setup();
    exams.getShiftPaperSelection.mockResolvedValue(attached);
    show();
    const rooms = await screen.findByRole("region", { name: "Rooms and people" });
    await within(rooms).findByRole("button", { name: "Change room" });
    const add = within(rooms).getByRole("button", { name: "Add students and invigilators" });
    await waitFor(() => expect(add).toBeEnabled());
    await user.click(add);
    expect(await screen.findByText("People step")).toBeInTheDocument();
    const draft = JSON.parse(sessionStorage.getItem("learnable:examiner:schedule-preparation-v3") ?? "{}");
    expect(draft).toMatchObject({ sharedShiftId: "sh", examSubjectId: "exam-1", examRoomIds: ["room-s1", "room-s2"] });
  });

  it("offers to change the rooms and times only while the shift is a draft", async () => {
    exams.getShiftPaperSelection.mockResolvedValue(null);
    show();
    expect(await screen.findByRole("link", { name: "Edit rooms and times" })).toHaveAttribute("href", "/examiner/schedule/new/details?edit=sh");
  });

  it("cancels the shift after the examiner confirms", async () => {
    const user = userEvent.setup();
    exams.getShiftPaperSelection.mockResolvedValue(attached);
    exams.releaseShiftPaper.mockResolvedValue({ eTag: '"s-2"' });
    show();
    await user.click(await screen.findByRole("button", { name: "Cancel the shift" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(exams.cancelSharedExamShift).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Cancel the shift" }));
    await waitFor(() => expect(exams.releaseShiftPaper).toHaveBeenCalledWith("sh", '"s-1"'));
    expect(exams.cancelSharedExamShift).toHaveBeenCalledWith("sh", '"s-2"');
    expect(await screen.findByText("Schedule list")).toBeInTheDocument();
  });

  it("ends an open exam only after confirmation", async () => {
    const user = userEvent.setup();
    exams.getShiftPaperSelection.mockResolvedValue(attached);
    exams.getExamSchedule.mockImplementation(async (id: string) => roomSchedule(id, "Open"));
    const startsAt = new Date(Date.now() - 60_000).toISOString();
    const endsAt = new Date(Date.now() + 60_000).toISOString();
    exams.getSharedExamShift.mockResolvedValue({ shiftId: "sh", name: "FE morning", startsAt, endsAt, status: "Open", eTag: '"s-3"', scheduleIds: ["s1"], examSubjectId: "exam-1", imageUrl: null });
    exams.endSharedExamShiftEarly.mockResolvedValue({ shiftId: "sh", name: "FE morning", startsAt, endsAt, status: "Closed", eTag: '"s-4"', scheduleIds: ["s1"], examSubjectId: "exam-1", imageUrl: null });
    show();
    await user.click(await screen.findByRole("button", { name: "End entire shift now" }));
    const dialog = screen.getByRole("alertdialog");
    expect(exams.endSharedExamShiftEarly).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "End entire shift now" }));
    await waitFor(() => expect(exams.endSharedExamShiftEarly).toHaveBeenCalledWith("sh", '"s-3"'));
  });

  it("keeps the shift image panel hidden", async () => {
    exams.getShiftPaperSelection.mockResolvedValue(null);
    show();
    expect(await screen.findByRole("heading", { name: "FE morning" })).toHaveClass("text-foreground");
    expect(screen.queryByLabelText("Shift image", { selector: "details" })).not.toBeInTheDocument();
    expect(exams.getSharedExamShiftImage).not.toHaveBeenCalled();
  });

  it("shows how far the shift has come", async () => {
    exams.getShiftPaperSelection.mockResolvedValue(attached);
    exams.getSharedExamShift.mockResolvedValue({ shiftId: "sh", name: "FE morning", startsAt: "2026-11-20T09:00:00Z", endsAt: "2026-11-20T10:30:00Z", status: "Published", eTag: '"s-2"', scheduleIds: ["s1"], examSubjectId: "exam-1" });
    show();
    const progress = await screen.findByRole("list", { name: "Shift progress" });
    await waitFor(() => expect(within(progress).getByText("Attach a package").closest("li")).toHaveClass("bg-success"));
    expect(within(progress).getByText("Add students and invigilators").closest("li")).toHaveClass("bg-success");
    expect(within(progress).getByText("Publish the shift").closest("li")).toHaveClass("bg-success");
    expect(within(progress).getByText("Open the exam").closest("li")).not.toHaveClass("bg-success");
  });

  it("marks people as complete in a draft once every room has students and invigilators", async () => {
    exams.getShiftPaperSelection.mockResolvedValue(attached);
    exams.getExamEnrollments.mockResolvedValue([{ enrollmentId: "e1", studentId: "st1", studentName: "Student One", status: "Registered", extraTimeMinutes: 0 }]);
    exams.getExamInvigilators.mockResolvedValue([{ assignmentId: "i1", lecturerId: "l1", lecturerName: "Lecturer One", status: "Active", assignmentRole: "Chief" }]);
    show();
    const progress = await screen.findByRole("list", { name: "Shift progress" });
    await waitFor(() => expect(within(progress).getByText("Add students and invigilators").closest("li")).toHaveClass("bg-success"));
  });
});

describe("multi-room shift details", () => {
  it("selects a room in the URL and only loads seats for that room", async () => {
    exams.getShiftPaperSelection.mockResolvedValue(null);
    show();
    await screen.findByRole("region", { name: "Selected room details" });
    expect(within(screen.getByRole("region", { name: "Rooms and people" })).getByRole("heading", { name: "Lab 1" })).toBeInTheDocument();
    await waitFor(() => expect(exams.getExamSeating).toHaveBeenCalledWith("s1"));
    expect(exams.getExamSeating).not.toHaveBeenCalledWith("s2");
    await waitFor(() => expect(screen.getByLabelText("Current URL")).toHaveTextContent("?room=s1"));
    await userEvent.click(screen.getByRole("button", { name: "Change room" }));
    await userEvent.click(screen.getByRole("button", { name: "View room Lab 2" }));
    const second = await screen.findByRole("region", { name: "Selected room details" });
    expect(within(screen.getByRole("region", { name: "Rooms and people" })).getByRole("heading", { name: "Lab 2" })).toBeInTheDocument();
    expect(within(second).queryByText("Student One")).not.toBeInTheDocument();
    await waitFor(() => expect(exams.getExamSeating).toHaveBeenCalledWith("s2"));
    await waitFor(() => expect(screen.getByLabelText("Current URL")).toHaveTextContent("?room=s2"));
    await userEvent.click(screen.getByRole("button", { name: "Go back" }));
    expect(await within(screen.getByRole("region", { name: "Rooms and people" })).findByRole("heading", { name: "Lab 1" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Go forward" }));
    expect(await within(screen.getByRole("region", { name: "Rooms and people" })).findByRole("heading", { name: "Lab 2" })).toBeInTheDocument();
  });
  it("restores a bookmarked room and rejects a room outside the shift", async () => {
    exams.getShiftPaperSelection.mockResolvedValue(null);
    const rendered = show("/examiner/schedule/shared/sh?room=s2");
    expect(await within(await screen.findByRole("region", { name: "Rooms and people" })).findByRole("heading", { name: "Lab 2" })).toBeInTheDocument();
    rendered.unmount();
    show("/examiner/schedule/shared/sh?room=outside");
    expect(await within(await screen.findByRole("region", { name: "Rooms and people" })).findByRole("heading", { name: "Lab 1" })).toBeInTheDocument();
    expect(exams.getExamSchedule).not.toHaveBeenCalledWith("outside");
    expect(exams.getExamSeating).not.toHaveBeenCalledWith("outside");
  });
  it("counts unique active students and invigilators across rooms", async () => {
    exams.getExamEnrollments.mockResolvedValue([{ studentId: "same", status: "Registered", extraTimeMinutes: 0, enrollmentId: "e1" }, { studentId: "cancelled", status: "Cancelled", extraTimeMinutes: 0, enrollmentId: "e2" }]);
    exams.getExamInvigilators.mockResolvedValue([{ assignmentId: "i1", lecturerId: "same", status: "Active", assignmentRole: "Chief" }]);
    show();
    const totals = await screen.findByLabelText("Shift totals");
    await waitFor(() => expect(within(totals).getByText("Students").nextElementSibling).toHaveTextContent("1"));
    expect(within(totals).getByText("Invigilators").nextElementSibling).toHaveTextContent("1");
  });
  it("keeps other rooms usable and never reports a failed total as zero", async () => {
    exams.getExamEnrollments.mockImplementation(async (id: string) => { if (id === "s2") throw new Error("Unavailable"); return []; });
    show();
    await userEvent.click(await screen.findByRole("button", { name: "Change room" }));
    expect(await screen.findByRole("button", { name: "Retry room Lab 2" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    const totals = screen.getByLabelText("Shift totals");
    expect(within(totals).getByText("Students").nextElementSibling).toHaveTextContent("Not available");
    expect(within(await screen.findByRole("region", { name: "Rooms and people" })).getByRole("heading", { name: "Lab 1" })).toBeInTheDocument();
  });
  it.each([1, 3, 20])("lists every room in a %s-room shift and only renders one room detail", async (count) => {
    exams.getSharedExamShift.mockResolvedValue({ shiftId: "sh", name: "Multi room", startsAt: "2026-11-20T09:00:00Z", endsAt: "2026-11-20T10:30:00Z", status: "Open", eTag: "v1", scheduleIds: Array.from({ length: count }, (_, i) => `s${i + 1}`) });
    exams.getExamSchedule.mockImplementation(async (id: string) => ({ ...roomSchedule(id, "Open"), roomName: `Lab ${id.slice(1)}` }));
    show();
    expect(screen.queryByRole("button", { name: /View room Lab/ })).not.toBeInTheDocument();
    if (count > 1) {
      await userEvent.click(await screen.findByRole("button", { name: "Change room" }));
      const choices = screen.getByRole("list", { name: "Matching exam rooms" });
      await waitFor(() => expect(within(choices).getAllByRole("button", { name: /View room Lab/ })).toHaveLength(count));
      await userEvent.click(screen.getByRole("button", { name: "Close" }));
    }
    expect(await screen.findAllByRole("region", { name: "Selected room details" })).toHaveLength(1);
    expect(exams.getExamSeating).not.toHaveBeenCalledWith("s2");
  });
  it("handles a shift without rooms", async () => {
    exams.getSharedExamShift.mockResolvedValue({ shiftId: "sh", name: "Empty", startsAt: "2026-11-20T09:00:00Z", endsAt: "2026-11-20T10:30:00Z", status: "Draft", scheduleIds: [] });
    show(); expect(await screen.findByText("No rooms assigned to this shift.")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Selected room details" })).not.toBeInTheDocument();
  });
});

it("refreshes room status independently and keeps the selected room", async () => {
  exams.getExamSchedule.mockImplementation(async (id: string) => roomSchedule(id, "Open"));
  const { client } = show("/examiner/schedule/shared/sh?room=s2");
  await userEvent.click(await screen.findByRole("button", { name: "Change room" }));
  const table = screen.getByRole("list", { name: "Matching exam rooms" });
  await waitFor(() => expect(within(table).getAllByText("Open")).toHaveLength(2));
  exams.getExamSchedule.mockImplementation(async (id: string) => roomSchedule(id, id === "s1" ? "Closed" : "Open"));
  await act(async () => { await client.invalidateQueries({ queryKey: ["examiner", "shared-room"] }); });
  await waitFor(() => expect(within(table).getAllByText("Closed")).toHaveLength(1));
  expect(within(table).getAllByText("Open")).toHaveLength(1);
  expect(screen.getByLabelText("Current URL")).toHaveTextContent("?room=s2");
});

it("preserves the saved shift name and groups its totals with the exam package", async () => {
  exams.getSharedExamShift.mockResolvedValue({ shiftId: "sh", name: "demo", startsAt: "2026-12-01T00:00:00Z", endsAt: "2026-12-01T01:30:00Z", status: "Open", scheduleIds: ["s1"], examSubjectId: "exam-1" });
  exams.getExamSchedule.mockImplementation(async (id: string) => roomSchedule(id, "Open"));
  exams.getShiftPaperSelection.mockResolvedValue(attached);
  show();
  const packagePanel = await screen.findByRole("region", { name: "Exam package" });
  expect(await within(packagePanel).findByRole("heading", { level: 1, name: "demo" })).toBeInTheDocument();
  expect(within(packagePanel).getByText("Shift name")).toBeInTheDocument();
  expect(within(packagePanel).getByLabelText("Shift totals")).toBeInTheDocument();
  expect(screen.getAllByRole("region", { name: "Exam package" })).toHaveLength(1);
});

it("uses the edit route and places the primary publishing action after room setup", async () => {
  exams.getShiftPaperSelection.mockResolvedValue(attached);
  exams.getScheduleValidation.mockResolvedValue({ isValid: true, errors: [] });
  show();
  const publish = await screen.findByRole("button", { name: "Publish shift" });
  const footer = screen.getByRole("region", { name: "Publish shift" });
  expect(footer).toContainElement(publish);
  expect(screen.queryByRole("heading", { name: "Edit draft schedule" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Save draft changes" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Release package" })).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Edit rooms and times" })).toHaveAttribute("href", "/examiner/schedule/new/details?edit=sh");
  const packagePanel = screen.getByRole("region", { name: "Exam package" });
  expect(packagePanel.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it("groups shift actions with the overview and removes the redundant attached label", async () => {
  exams.getShiftPaperSelection.mockResolvedValue(attached);
  show();
  const panel = await screen.findByRole("region", { name: "Exam package" });
  expect(await within(panel).findByRole("button", { name: "Cancel the shift" })).toBeInTheDocument();
  expect(within(panel).queryByText("Attached", { exact: true })).not.toBeInTheDocument();
  expect(within(panel).getByText("Shift: Draft")).toBeInTheDocument();
  const back = screen.getByRole("link", { name: "Back to schedules" });
  expect(back).toHaveAttribute("href", "/examiner/schedule");
});
