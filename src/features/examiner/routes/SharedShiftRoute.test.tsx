import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { SharedShiftRoute } from "./SharedShiftRoute";

const exams = vi.hoisted(() => ({
  getSharedExamShift: vi.fn(),
  getShiftPaperSelection: vi.fn(),
  getSealedExamPapers: vi.fn(async () => []),
  getExamSchedule: vi.fn(),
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

const attached = { selectionId: "a", shiftId: "sh", versionId: "v1", operationId: "o", selectedAt: "2026-11-14T01:00:00Z", releasedAt: null, consumedAt: null };

function show() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={["/examiner/schedule/shared/sh"]}>
        <Routes>
          <Route path="/examiner/schedule/shared/:shiftId" element={<SharedShiftRoute />} />
          <Route path="/examiner/schedule/new/candidates" element={<p>People step</p>} />
          <Route path="/examiner/schedule" element={<p>Schedule list</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  exams.getSharedExamShift.mockResolvedValue({ shiftId: "sh", name: "FE morning", startsAt: "2026-11-20T09:00:00Z", endsAt: "2026-11-20T10:30:00Z", status: "Draft", eTag: '"s-1"', scheduleIds: ["s1", "s2"], examSubjectId: "exam-1" });
  exams.getExamSchedule.mockImplementation(async (id: string) => ({ examScheduleId: id, examRoomId: `room-${id}`, roomName: id === "s1" ? "Lab 1" : "Lab 2" }));
  exams.getExamEnrollments.mockImplementation(async (id: string) => (id === "s1" ? [{ status: "Registered" }, { status: "Cancelled" }, { status: "Registered" }] : []));
  exams.getExamInvigilators.mockImplementation(async (id: string) => (id === "s1" ? [{ status: "Active" }] : []));
  exams.getScheduleValidation.mockImplementation(async (id: string) => (id === "s1" ? { isValid: true, errors: [] } : { isValid: false, errors: ["No invigilator is assigned."] }));
});

describe("SharedShiftRoute", () => {
  it("shows confirmed room closures without marking other rooms closed", async () => {
    exams.getShiftPaperSelection.mockResolvedValue(attached);
    exams.getExamSchedule.mockImplementation(async (id: string) => ({ examScheduleId: id, examRoomId: `room-${id}`, roomName: id === "s1" ? "Lab 1" : "Lab 2", status: id === "s1" ? "Closed" : "Open" }));
    show();
    const rooms = await screen.findByRole("region", { name: "Rooms and people" });
    expect(await within(rooms).findByText(/1\/2 rooms closed/)).toBeInTheDocument();
    expect(within(rooms).getAllByText("Closed")).toHaveLength(1);
    expect(within(rooms).queryByText("Ready")).not.toBeInTheDocument();
  });

  it("lists every room with its people and says what is wrong with a room", async () => {
    exams.getShiftPaperSelection.mockResolvedValue(attached);
    show();
    expect(await screen.findByRole("heading", { name: "FE morning" })).toBeInTheDocument();
    const rooms = await screen.findByRole("region", { name: "Rooms and people" });
    expect(await within(rooms).findByText("2 students · 1 invigilators")).toBeInTheDocument();
    expect(within(rooms).getByText("0 students · 0 invigilators")).toBeInTheDocument();
    expect(await within(rooms).findByText("Ready")).toBeInTheDocument();
    expect(await within(rooms).findByText("No invigilator is assigned.")).toBeInTheDocument();
  });

  it("holds the people step back until a package is attached", async () => {
    exams.getShiftPaperSelection.mockResolvedValue(null);
    exams.selectShiftPaper.mockRejectedValue(new Error("No matching package"));
    show();
    const rooms = await screen.findByRole("region", { name: "Rooms and people" });
    await within(rooms).findByText("Lab 1");
    expect(within(rooms).getByRole("button", { name: "Add students and invigilators" })).toBeDisabled();
    expect(within(rooms).getByText(/Attach a package first/)).toBeInTheDocument();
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
    expect(screen.getByRole("button", { name: "Attach a package" })).toBeDisabled();
  });

  it("carries the shift into the people step once a package is attached", async () => {
    const user = userEvent.setup();
    exams.getShiftPaperSelection.mockResolvedValue(attached);
    show();
    const rooms = await screen.findByRole("region", { name: "Rooms and people" });
    await within(rooms).findByText("Lab 2");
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
    const startsAt = new Date(Date.now() - 60_000).toISOString();
    const endsAt = new Date(Date.now() + 60_000).toISOString();
    exams.getSharedExamShift.mockResolvedValue({ shiftId: "sh", name: "FE morning", startsAt, endsAt, status: "Open", eTag: '"s-3"', scheduleIds: ["s1"], examSubjectId: "exam-1", imageUrl: null });
    exams.endSharedExamShiftEarly.mockResolvedValue({ shiftId: "sh", name: "FE morning", startsAt, endsAt, status: "Closed", eTag: '"s-4"', scheduleIds: ["s1"], examSubjectId: "exam-1", imageUrl: null });
    show();
    await user.click(await screen.findByRole("button", { name: "End exam now" }));
    const dialog = screen.getByRole("alertdialog");
    expect(exams.endSharedExamShiftEarly).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "End exam now" }));
    await waitFor(() => expect(exams.endSharedExamShiftEarly).toHaveBeenCalledWith("sh", '"s-3"'));
  });

  it("lets an examiner add an image to an unpublished shift", async () => {
    const user = userEvent.setup();
    exams.getShiftPaperSelection.mockResolvedValue(null);
    exams.uploadSharedExamShiftImage.mockResolvedValue({ shiftId: "sh", name: "FE morning", startsAt: "2026-11-20T09:00:00Z", endsAt: "2026-11-20T10:30:00Z", status: "Draft", eTag: '"s-2"', scheduleIds: ["s1", "s2"], examSubjectId: "exam-1", imageUrl: "/api/v1/exam-shifts/sh/image" });
    exams.removeSharedExamShiftImage.mockResolvedValue({ shiftId: "sh", name: "FE morning", startsAt: "2026-11-20T09:00:00Z", endsAt: "2026-11-20T10:30:00Z", status: "Draft", eTag: '"s-3"', scheduleIds: ["s1", "s2"], examSubjectId: "exam-1", imageUrl: null });
    exams.getSharedExamShiftImage.mockResolvedValue({ blob: new Blob(["image"], { type: "image/png" }), fileName: null });
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:shift-image") });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
    show();
    const panel = await screen.findByRole("region", { name: "Shift image" });
    await user.upload(within(panel).getByLabelText("Choose an image"), new File(["image"], "shift.png", { type: "image/png" }));
    await user.click(within(panel).getByRole("button", { name: "Upload image" }));
    await waitFor(() => expect(exams.uploadSharedExamShiftImage).toHaveBeenCalledWith("sh", expect.objectContaining({ name: "shift.png" }), '"s-1"'));
    expect(await within(panel).findByAltText("FE morning cover")).toHaveAttribute("src", "blob:shift-image");
    await user.click(within(panel).getByRole("button", { name: "Remove image" }));
    await waitFor(() => expect(exams.removeSharedExamShiftImage).toHaveBeenCalledWith("sh", '"s-2"'));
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
    exams.getExamEnrollments.mockResolvedValue([{ status: "Registered" }]);
    exams.getExamInvigilators.mockResolvedValue([{ status: "Active" }]);
    show();
    const progress = await screen.findByRole("list", { name: "Shift progress" });
    await waitFor(() => expect(within(progress).getByText("Add students and invigilators").closest("li")).toHaveClass("bg-success"));
  });
});
