import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ShiftGraderAssignmentPanel } from "./ShiftGraderAssignmentPanel";
import { applyShiftAssignment, loadShiftGrading, type ShiftGradingContext } from "../workflow/shiftGrading";
vi.mock("../workflow/shiftGrading", async (original) => ({ ...await original<typeof import("../workflow/shiftGrading")>(), loadShiftGrading: vi.fn(), applyShiftAssignment: vi.fn() }));
const context: ShiftGradingContext = {
  shiftId: "shift", name: "CSD201 shared shift", rooms: ["r1", "r2"].map((id, index) => ({
    id, name: `Room ${index + 1}`, released: false, cancelled: false,
    rows: [0, 1].map((position) => ({ enrollmentId: `${id}-${position}`, attemptId: `${id}-${position}`, fullName: `Student ${id}-${position}`, userCode: "SE1", requiresMarkingConfirmation: true, attemptStatus: "Submitted", lecturerId: null })) as ShiftGradingContext["rooms"][number]["rows"],
    assignments: [], candidates: [{ lecturerId: "l1", fullName: "Lecturer One", userCode: "L1", departmentId: null }, { lecturerId: "l2", fullName: "Lecturer Two", userCode: "L2", departmentId: null }],
  })),
};
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(loadShiftGrading).mockResolvedValue(structuredClone(context));
  vi.mocked(applyShiftAssignment).mockResolvedValue({ assigned: 4, failed: [] });
});
function show() {
  const onChanged = vi.fn();
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ShiftGraderAssignmentPanel scheduleId="r1" onChanged={onChanged} /></QueryClientProvider>);
  return onChanged;
}

it("hides lecturer assignment for a shift that does not require lecturer marking", async () => {
  const automatic = structuredClone(context);
  automatic.rooms.forEach((room) => { room.rows.forEach((row) => { row.requiresMarkingConfirmation = false; }); });
  vi.mocked(loadShiftGrading).mockResolvedValue(automatic);
  show();
  await waitFor(() => expect(screen.queryByText("Loading rooms and grading assignments…")).not.toBeInTheDocument());
  expect(screen.queryByRole("region", { name: "Shift grader assignment" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Preview assignment" })).not.toBeInTheDocument();
});
async function chooseBoth() {
  await userEvent.click(await screen.findByRole("checkbox", { name: "Select Lecturer One" }));
  await userEvent.click(screen.getByRole("checkbox", { name: "Select Lecturer Two" }));
}
it("previews a balanced whole-shift assignment before any write", async () => {
  const changed = show(); await chooseBoth();
  expect(screen.getByLabelText("Assignment scope")).toHaveValue("shift");
  await userEvent.click(screen.getByRole("button", { name: "Preview assignment" }));
  const preview = screen.getByRole("region", { name: "Assignment preview" });
  expect(within(preview).getByText("4 papers to assign")).toBeInTheDocument();
  expect(applyShiftAssignment).not.toHaveBeenCalled();
  await userEvent.click(within(preview).getByRole("button", { name: "Confirm assignment" }));
  await waitFor(() => expect(applyShiftAssignment).toHaveBeenCalledTimes(1));
  const plan = vi.mocked(applyShiftAssignment).mock.calls[0][0];
  expect(plan.distribution.map((item) => item.total)).toEqual([2, 2]);
  await waitFor(() => expect(changed).toHaveBeenCalled());
  expect(await screen.findByText("4 assigned · 0 failed")).toBeInTheDocument();
});
it("limits the plan to the current room when that scope is chosen", async () => {
  show(); await screen.findByLabelText("Assignment scope");
  await userEvent.selectOptions(screen.getByLabelText("Assignment scope"), "room");
  await userEvent.click(screen.getByRole("checkbox", { name: "Select Lecturer One" }));
  await userEvent.click(screen.getByRole("button", { name: "Preview assignment" }));
  expect(screen.getByText("2 papers to assign")).toBeInTheDocument();
});
it("invalidates a preview when the lecturer selection changes", async () => {
  show(); await chooseBoth();
  await userEvent.click(screen.getByRole("button", { name: "Preview assignment" }));
  await userEvent.click(screen.getByRole("checkbox", { name: "Select Lecturer Two" }));
  expect(screen.queryByRole("region", { name: "Assignment preview" })).not.toBeInTheDocument();
});
it("requires a reassignment reason before confirming", async () => {
  const assigned = structuredClone(context);
  assigned.rooms[0].rows[0].lecturerId = "l2";
  assigned.rooms[0].assignments = [{ attemptId: "r1-0", lecturerId: "l2", revision: "old" }] as ShiftGradingContext["rooms"][number]["assignments"];
  vi.mocked(loadShiftGrading).mockResolvedValue(assigned);
  show(); await userEvent.click(await screen.findByRole("checkbox", { name: "Select Lecturer One" }));
  await userEvent.click(screen.getByRole("checkbox", { name: "Reassign existing papers" }));
  await userEvent.click(screen.getByRole("button", { name: "Preview assignment" }));
  expect(screen.getByRole("button", { name: "Confirm assignment" })).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Reason for changing graders"), { target: { value: "Balance workload" } });
  expect(screen.getByRole("button", { name: "Confirm assignment" })).toBeEnabled();
});
it("rechecks data and refuses to overwrite a changed assignment plan", async () => {
  show(); await chooseBoth(); await userEvent.click(screen.getByRole("button", { name: "Preview assignment" }));
  const updated = structuredClone(context); updated.rooms[1].rows[0].markingCompletedAt = "now";
  vi.mocked(loadShiftGrading).mockResolvedValue(updated);
  await userEvent.click(screen.getByRole("button", { name: "Confirm assignment" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Assignment data changed");
  expect(applyShiftAssignment).not.toHaveBeenCalled();
});
it("reports partial success without automatically retrying saved attempts", async () => {
  show(); await chooseBoth(); await userEvent.click(screen.getByRole("button", { name: "Preview assignment" }));
  vi.mocked(applyShiftAssignment).mockImplementation(async (plan) => ({ assigned: 3, failed: [{ assignment: plan.changes[0], message: "Revision changed" }] }));
  await userEvent.click(screen.getByRole("button", { name: "Confirm assignment" }));
  expect(await screen.findByText("3 assigned · 1 failed")).toBeInTheDocument();
  expect(screen.getByText(/Student r1-0/)).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole("button", { name: "Refresh and preview remaining" })).toBeEnabled());
  const reads = vi.mocked(loadShiftGrading).mock.calls.length;
  await userEvent.click(screen.getByRole("button", { name: "Refresh and preview remaining" }));
  await waitFor(() => expect(loadShiftGrading).toHaveBeenCalledTimes(reads + 1));
  expect(applyShiftAssignment).toHaveBeenCalledTimes(1);
});
it("blocks assignment when the complete shift cannot be read", async () => {
  vi.mocked(loadShiftGrading).mockRejectedValue(new Error("Offline"));
  show(); expect(await screen.findByRole("alert")).toHaveTextContent("entire shift could not be loaded");
  expect(screen.queryByRole("button", { name: "Confirm assignment" })).not.toBeInTheDocument();
});

it("keeps an unchanged preview to a single notice without a confirmation button", async () => {
  const assigned = structuredClone(context);
  assigned.rooms.forEach((room) => { room.rows.forEach((row) => { row.lecturerId = "l1"; }); room.assignments = room.rows.map((row) => ({ attemptId: row.attemptId!, lecturerId: "l1", revision: "old" })) as typeof room.assignments; });
  vi.mocked(loadShiftGrading).mockResolvedValue(assigned);
  show();
  await userEvent.click(await screen.findByRole("checkbox", { name: "Select Lecturer One" }));
  await userEvent.click(screen.getByRole("button", { name: "Preview assignment" }));
  const preview = screen.getByRole("region", { name: "Assignment preview" });
  expect(within(preview).getByRole("status")).toHaveTextContent("No assignment changes are needed.");
  expect(within(preview).queryByRole("button", { name: "Confirm assignment" })).not.toBeInTheDocument();
  expect(within(preview).queryByRole("table")).not.toBeInTheDocument();
});
