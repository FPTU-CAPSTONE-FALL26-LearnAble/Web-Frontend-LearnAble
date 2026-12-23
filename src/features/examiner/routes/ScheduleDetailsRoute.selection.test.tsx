import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Routes, Route } from "react-router";
import { ScheduleDetailsRoute } from "./ScheduleDetailsRoute";
const api = vi.hoisted(() => ({ getExamSchedules: vi.fn(), getShiftPaperSelection: vi.fn(), createSharedExamShift: vi.fn(), getExamRooms: vi.fn(), getExamSchedule: vi.fn(), getExamSubject: vi.fn(), getExamSubjects: vi.fn(), getExamTypes: vi.fn(), getSealedExamPapers: vi.fn(), getSealedExamPaper: vi.fn(), getSharedExamShift: vi.fn(), previewSharedExamShift: vi.fn(), selectShiftPaper: vi.fn(), updateSharedExamShift: vi.fn() }));
const catalog = vi.hoisted(() => ({ getSemesters: vi.fn(), getSubjects: vi.fn() }));
vi.mock("@/api/exams", () => api);
vi.mock("@/api/catalog", () => catalog);
vi.mock("@/api/admin", () => ({ getRoomSeats: vi.fn(async () => []) }));
const configuration = { examSubjectId: "config-fe", subjectId: "csd", semesterId: "fall", examTypeId: "fe", name: "CSD configuration", status: "Ready", durationMinutes: 60, passScore: 5 };
const paper = { ...configuration, paperId: "paper-fe", versionId: "v-fe", versionNumber: 2, name: "Actual FE paper", status: "Available", publishedToPoolAt: "2026-11-01" };
const page = <T,>(items: T[], totalPages = 1) => ({ items, pageNumber: 1, pageSize: 100, totalCount: items.length, totalPages, hasNextPage: totalPages > 1, hasPreviousPage: false });
beforeEach(() => {
  vi.resetAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.setPointerCapture = vi.fn();
  Element.prototype.releasePointerCapture = vi.fn();
  sessionStorage.clear();
  api.getExamSubjects.mockResolvedValue(page([configuration]));
  api.getExamSchedules.mockResolvedValue(page([]));
  api.getShiftPaperSelection.mockResolvedValue(null);
  api.getSharedExamShift.mockResolvedValue({ shiftId: "shift", examSubjectId: "config-fe", eTag: "after-draw" });
  api.getExamSubject.mockResolvedValue(configuration);
  api.getSealedExamPapers.mockResolvedValue([paper]);
  api.getSealedExamPaper.mockResolvedValue(paper);
  api.getExamTypes.mockResolvedValue([{ examTypeId: "fe", code: "FE", name: "Final Exam" }, { examTypeId: "pe", code: "PE", name: "Practical Exam" }]);
  api.getExamRooms.mockResolvedValue(page([{ examRoomId: "room", roomCode: "201", name: "Lab", isActive: true }]));
  api.previewSharedExamShift.mockResolvedValue([]);
  api.createSharedExamShift.mockResolvedValue({ shiftId: "shift", examSubjectId: "config-fe", eTag: "revision" });
  api.selectShiftPaper.mockResolvedValue({ shiftId: "shift", versionId: "v-fe", releasedAt: null });
  catalog.getSubjects.mockResolvedValue(page([{ subjectId: "csd", subjectCode: "CSD201", subjectNameEn: "Data Structures" }]));
  catalog.getSemesters.mockResolvedValue(page([{ semesterId: "fall", semesterName: "Fall 2026", academicYear: "2026", startDate: "2026-09-01", endDate: "2026-12-31" }]));
});
function show(restore = true) {
  if (restore) sessionStorage.setItem("learnable:examiner:schedule-preparation-v3", JSON.stringify({ examSubjectId: "config-fe", examRoomIds: ["room"], shiftName: "Morning shift", startsAt: "2026-12-10T09:00", endsAt: "2026-12-10T11:00", entryOpensAt: "2026-12-10T09:00", entryClosesAt: "2026-12-10T09:30" }));
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={["/examiner/schedule/new/details"]}><Routes><Route path="/examiner/schedule/new/details" element={<ScheduleDetailsRoute />} /><Route path="/examiner/schedule/shared/:shiftId" element={<p>Verified shift details</p>} /></Routes></MemoryRouter></QueryClientProvider>);
}
async function ready() {
  await waitFor(() => expect(screen.getByRole("combobox", { name: "Exam rules" })).toHaveTextContent("60 min"));
}
it("keeps preparation compact without explanations or paper names before selection", async () => {
  show(); await ready();
  expect(screen.queryByText("Automatic paper draw")).not.toBeInTheDocument();
  expect(screen.queryByText("Actual FE paper")).not.toBeInTheDocument();
  expect(screen.queryByText("CSD configuration")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Create shift & draw paper" })).toBeEnabled();
});
it("accepts BE randomly choosing a compatible paper from a different configuration and refetches shift identity", async () => {
  const chosen = { ...paper, examSubjectId: "config-b", paperId: "paper-b", versionId: "v-b", name: "Random paper B" };
  api.getSealedExamPapers.mockResolvedValue([paper, chosen]);
  api.getExamSubject.mockImplementation(async (id: string) => ({ ...configuration, examSubjectId: id }));
  api.selectShiftPaper.mockResolvedValue({ shiftId: "shift", versionId: "v-b", releasedAt: null });
  api.getSharedExamShift.mockResolvedValue({ shiftId: "shift", examSubjectId: "config-b", eTag: "after-draw" });
  api.getSealedExamPaper.mockResolvedValue(chosen);
  show(); await ready();
  fireEvent.click(screen.getByRole("button", { name: "Create shift & draw paper" }));
  expect(await screen.findByText("Verified shift details")).toBeInTheDocument();
  expect(api.createSharedExamShift).toHaveBeenCalledWith(expect.objectContaining({ examSubjectId: "config-fe" }));
  expect(api.getSharedExamShift).toHaveBeenCalledWith("shift");
  expect(api.getSealedExamPaper).toHaveBeenCalledWith("v-b");
  expect(api.selectShiftPaper).toHaveBeenCalledTimes(1);
});
it("preserves the draft when BE returns a package outside the requested exam type", async () => {
  api.getSealedExamPaper.mockResolvedValue({ ...paper, examTypeId: "pe" });
  show(); await ready();
  fireEvent.click(screen.getByRole("button", { name: "Create shift & draw paper" }));
  expect(await screen.findByText(/selected package does not match this shift's exam type/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Open this shift" })).toHaveAttribute("href", "/examiner/schedule/shared/shift");
  expect(api.selectShiftPaper).toHaveBeenCalledTimes(1);
});
it("excludes Sealed, Reserved and Consumed packages instead of guessing from history", async () => {
  api.getSealedExamPapers.mockResolvedValue([paper, ...["Sealed", "Reserved", "Consumed"].map((status) => ({ ...paper, versionId: status, status }))]);
  show(); await ready();
  expect(screen.getByRole("button", { name: "Create shift & draw paper" })).toBeEnabled();
  expect(api.getExamSchedules).not.toHaveBeenCalled();
  expect(api.getShiftPaperSelection).not.toHaveBeenCalled();
});
it("rechecks Available status before creating the shift", async () => {
  show(); await ready();
  api.getSealedExamPapers.mockResolvedValue([{ ...paper, status: "Reserved" }]);
  fireEvent.click(screen.getByRole("button", { name: "Create shift & draw paper" }));
  await waitFor(() => expect(api.getSealedExamPapers).toHaveBeenCalledTimes(2));
  expect(api.createSharedExamShift).not.toHaveBeenCalled();
});
it("uses frozen rules when the editable configuration is absent", async () => {
  api.getExamSubjects.mockResolvedValue(page([]));
  show(); await ready();
  expect(api.getExamSubject).not.toHaveBeenCalled();
  expect(screen.queryByText("Actual FE paper")).not.toBeInTheDocument();
});
it("groups equivalent references into one rule choice, keeping the server responsible for the draw", async () => {
  api.getSealedExamPapers.mockResolvedValue([paper, { ...paper, examSubjectId: "config-b", versionId: "v-b" }]);
  show(); await ready();
  fireEvent.click(screen.getByRole("combobox", { name: "Exam rules" }));
  expect(await screen.findAllByRole("option")).toHaveLength(1);
});
it("automatically chooses the reference rules after subject, semester and type are selected", async () => {
  show(false);
  await waitFor(() => expect(screen.getByRole("combobox", { name: "Subject" })).toBeEnabled());
  fireEvent.click(screen.getByRole("combobox", { name: "Subject" }));
  fireEvent.click(await screen.findByRole("option", { name: /CSD201/ }));
  fireEvent.click(screen.getByRole("combobox", { name: "Semester" }));
  fireEvent.click(await screen.findByRole("option", { name: /Fall 2026/ }));
  fireEvent.click(screen.getByRole("combobox", { name: "Exam type" }));
  fireEvent.click(await screen.findByRole("option", { name: /Final Exam/ }));
  await ready();
  expect(api.selectShiftPaper).not.toHaveBeenCalled();
});


const scheduleFor = (shiftId: string) => ({
  examScheduleId: `${shiftId}-room`, examShiftId: shiftId, examSubjectId: "config-fe", examRoomId: "room", status: "Draft",
  startsAt: new Date("2026-12-10T09:00").toISOString(), endsAt: new Date("2026-12-10T11:00").toISOString(),
  entryOpensAt: new Date("2026-12-10T09:00").toISOString(), entryClosesAt: new Date("2026-12-10T09:30").toISOString(),
});
function mockShiftDetails() {
  api.getSharedExamShift.mockImplementation(async (id: string) => ({
    shiftId: id, examSubjectId: "config-fe", status: "Draft", name: "Morning shift", scheduleIds: [`${id}-room`],
    startsAt: scheduleFor(id).startsAt, endsAt: scheduleFor(id).endsAt,
  }));
  api.getExamSchedule.mockImplementation(async (id: string) => scheduleFor(id.replace(/-room$/, "")));
}
it("offers a newly matching shift for explicit review after the create response is lost, without another write", async () => {
  api.getExamSchedules.mockResolvedValueOnce(page([])).mockResolvedValue(page([scheduleFor("new")]));
  api.createSharedExamShift.mockRejectedValueOnce(new Error("connection lost after commit"));
  mockShiftDetails();
  show(); await ready();
  fireEvent.click(screen.getByRole("button", { name: "Create shift & draw paper" }));
  expect(await screen.findByRole("link", { name: "Review possible matching shift" })).toHaveAttribute("href", "/examiner/schedule/shared/new");
  expect(screen.getByRole("button", { name: "Confirm previous creation first" })).toBeDisabled();
  expect(api.createSharedExamShift).toHaveBeenCalledTimes(1);
  expect(api.selectShiftPaper).not.toHaveBeenCalled();
});
it("keeps an unknown outcome locked even after a list shows no match and the examiner checks again", async () => {
  api.createSharedExamShift.mockRejectedValueOnce(new Error("offline"));
  show(); await ready();
  fireEvent.click(screen.getByRole("button", { name: "Create shift & draw paper" }));
  expect(await screen.findByText(/No new matching shift is visible yet/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Check for the existing shift" }));
  await waitFor(() => expect(api.getExamSchedules).toHaveBeenCalledTimes(3));
  expect(screen.getByRole("button", { name: "Confirm previous creation first" })).toBeDisabled();
  expect(api.createSharedExamShift).toHaveBeenCalledTimes(1);
  expect(api.selectShiftPaper).not.toHaveBeenCalled();
});
it("never offers a preexisting match or chooses between multiple new matches", async () => {
  api.getExamSchedules.mockResolvedValueOnce(page([scheduleFor("old")])).mockResolvedValue(page([scheduleFor("old"), scheduleFor("new-1"), scheduleFor("new-2")]));
  api.createSharedExamShift.mockRejectedValueOnce(new Error("lost response"));
  mockShiftDetails();
  show(); await ready();
  fireEvent.click(screen.getByRole("button", { name: "Create shift & draw paper" }));
  expect(await screen.findByText(/More than one possible matching shift/)).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Review possible matching shift" })).not.toBeInTheDocument();
  expect(api.getSharedExamShift).not.toHaveBeenCalledWith("old");
  expect(api.selectShiftPaper).not.toHaveBeenCalled();
});

it("restores the unknown outcome after a reload instead of allowing the same POST again", async () => {
  api.createSharedExamShift.mockRejectedValueOnce(new Error("lost after commit"));
  const previous = show(); await ready();
  fireEvent.click(screen.getByRole("button", { name: "Create shift & draw paper" }));
  expect(await screen.findByText(/No new matching shift is visible yet/)).toBeInTheDocument();
  previous.unmount();
  show(false); await ready();
  expect(screen.getByRole("button", { name: "Confirm previous creation first" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Check for the existing shift" }));
  expect(await screen.findByText(/No new matching shift is visible yet/)).toBeInTheDocument();
  expect(api.createSharedExamShift).toHaveBeenCalledTimes(1);
});

it("does not create another shift if the recovery record is unreadable", async () => {
  sessionStorage.setItem("learnable:examiner:pending-shift-create-v1:", "not valid JSON");
  show(); await ready();
  expect(screen.getByText(/previous creation record cannot be read/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Confirm previous creation first" })).toBeDisabled();
  expect(api.createSharedExamShift).not.toHaveBeenCalled();
});
