import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { ShiftPackagePanel } from "./ShiftPackagePanel";
const api = vi.hoisted(() => ({ getSharedExamShift: vi.fn(), getShiftPaperSelection: vi.fn(), getExamSubject: vi.fn(), getSealedExamPaper: vi.fn(), getExamTypes: vi.fn(), getScheduleValidation: vi.fn(), selectShiftPaper: vi.fn(), publishSharedExamShift: vi.fn(), openSharedExamShift: vi.fn() }));
vi.mock("@/api/exams", () => api);
vi.mock("../workflow/roomPeopleDraft", () => ({ saveRoomPeopleDraft: vi.fn(), useRoomPeopleDraft: (select: (s: { rooms: object }) => unknown) => select({ rooms: {} }) }));
const configuration = { examSubjectId: "config", subjectId: "csd", semesterId: "fall", examTypeId: "fe", name: "CSD201 FE 60 minutes" };
const paper = { ...configuration, versionId: "v1", versionNumber: 2, name: "Actual selected paper", questionCount: 8, totalScore: 8, durationMinutes: 60, status: "Reserved" };
beforeEach(() => {
  vi.resetAllMocks();
  api.getSharedExamShift.mockResolvedValue({ shiftId: "shift", examSubjectId: "config", status: "Draft", scheduleIds: ["room"], eTag: "fresh" });
  api.getShiftPaperSelection.mockResolvedValue({ shiftId: "shift", versionId: "v1", releasedAt: null });
  api.getExamSubject.mockResolvedValue(configuration);
  api.getSealedExamPaper.mockResolvedValue(paper);
  api.getExamTypes.mockResolvedValue([{ examTypeId: "fe", code: "FE" }, { examTypeId: "pe", code: "PE" }]);
  api.getScheduleValidation.mockResolvedValue({ isValid: true, errors: [] });
});
function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter><ShiftPackagePanel shiftId="shift" scheduleStatus="Draft" compact /></MemoryRouter></QueryClientProvider>);
  return client;
}
it("shows the actual selected name and version, including reserved packages", async () => {
  show();
  expect(await screen.findByText("Actual selected paper")).toBeInTheDocument();
  expect(screen.getByText("Version 2")).toBeInTheDocument();
  expect(api.getSealedExamPaper).toHaveBeenCalledWith("v1");
  expect(await screen.findByText("Matches exam configuration")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Publish shift" })).toBeEnabled();
});
it.each(["examTypeId", "examSubjectId", "semesterId", "subjectId"])("blocks Publish for a mismatched %s", async (field) => {
  api.getSealedExamPaper.mockResolvedValue({ ...paper, [field]: "other" });
  show();
  expect(await screen.findByRole("alert")).toHaveTextContent(/does not match/);
  expect(screen.getByRole("button", { name: "Publish shift" })).toBeDisabled();
  expect(api.publishSharedExamShift).not.toHaveBeenCalled();
});
it("blocks Open and allows retry after metadata fails", async () => {
  api.getSharedExamShift.mockResolvedValue({ shiftId: "shift", examSubjectId: "config", status: "Published", scheduleIds: ["room"], eTag: "fresh" });
  api.getSealedExamPaper.mockRejectedValueOnce(new Error("Offline"));
  show();
  expect(await screen.findByRole("alert")).toHaveTextContent(/could not be verified/);
  expect(screen.getByRole("button", { name: "Open exam for every room" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Reload package check" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Open exam for every room" })).toBeEnabled());
});
it("rechecks the selection at click time and refuses a version changed after display", async () => {
  show();
  await screen.findByText("Matches exam configuration");
  api.getShiftPaperSelection.mockResolvedValue({ shiftId: "shift", versionId: "v2", releasedAt: null });
  fireEvent.click(screen.getByRole("button", { name: "Publish shift" }));
  await waitFor(() => expect(api.getShiftPaperSelection.mock.calls.length).toBeGreaterThanOrEqual(2));
  await screen.findByText(/selected package.*changed/);
  expect(api.publishSharedExamShift).not.toHaveBeenCalled();
});
it("rechecks Open against fresh metadata, refusing a PE package after an FE display", async () => {
  api.getSharedExamShift.mockResolvedValue({ shiftId: "shift", examSubjectId: "config", status: "Published", scheduleIds: ["room"], eTag: "fresh" });
  show();
  await screen.findByText("Matches exam configuration");
  api.getSealedExamPaper.mockResolvedValue({ ...paper, examTypeId: "pe" });
  fireEvent.click(screen.getByRole("button", { name: "Open exam for every room" }));
  await waitFor(() => expect(api.getSealedExamPaper.mock.calls.length).toBeGreaterThanOrEqual(2));
  await screen.findByText(/does not match this shift's exam type/);
  expect(api.openSharedExamShift).not.toHaveBeenCalled();
});
