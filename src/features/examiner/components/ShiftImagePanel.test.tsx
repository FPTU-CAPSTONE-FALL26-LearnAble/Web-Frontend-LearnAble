import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ShiftImagePanel } from "./ShiftImagePanel";
import type { SharedExamShift } from "@/api/exams";
const api = vi.hoisted(() => ({ getSharedExamShiftImage: vi.fn(), uploadSharedExamShiftImage: vi.fn(), removeSharedExamShiftImage: vi.fn() }));
vi.mock("@/api/exams", () => api);
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => "blob:preview"), revokeObjectURL: vi.fn() })); api.getSharedExamShiftImage.mockResolvedValue({blob:new Blob(["image"],{type:"image/png"})}); });
const shift = { shiftId: "shift-1", status: "Draft", eTag: "revision-1", imageUrl: "https://image" } as SharedExamShift;
function show(value = shift) { return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ShiftImagePanel shift={value} /></QueryClientProvider>); }
it("sends the current revision when replacing or confirming deletion of an image", async () => {
  const user = userEvent.setup(); api.uploadSharedExamShiftImage.mockResolvedValue(shift); api.removeSharedExamShiftImage.mockResolvedValue({ ...shift, imageUrl: null });
  api.getSharedExamShiftImage.mockRejectedValue(new Error("Preview unavailable"));
  show();
  const file = new File(["image"], "shift.png", { type: "image/png" });
  await user.upload(screen.getByLabelText("Choose shift image"), file);
  await waitFor(() => expect(api.uploadSharedExamShiftImage).toHaveBeenCalledWith("shift-1", file, "revision-1"));
  await user.click(screen.getByRole("button", { name: "Delete image" }));
  expect(api.removeSharedExamShiftImage).not.toHaveBeenCalled();
  await user.click(screen.getAllByRole("button", { name: "Delete image" }).at(-1)!);
  await waitFor(() => expect(api.removeSharedExamShiftImage).toHaveBeenCalledWith("shift-1", "revision-1"));
});
it("keeps published shifts viewable without offering image mutations", async () => {
  show({ ...shift, status: "Published" });
  expect(await screen.findByRole("img", { name: "Exam shift illustration" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "View full image" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Replace image" })).not.toBeInTheDocument();
});

it("loads the existing image automatically and opens the full-size preview", async () => {
  show();
  expect(await screen.findByRole("img", { name: "Exam shift illustration" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", {name:"View full image"}));
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(screen.getByRole("img", {name:"Full exam shift illustration"})).toBeInTheDocument();
});
it("retries an unavailable preview without uploading again", async () => {
  api.getSharedExamShiftImage.mockRejectedValueOnce(new Error("Offline"));
  show();
  await userEvent.click(await screen.findByRole("button", {name:"Retry preview"}));
  expect(await screen.findByRole("img", {name:"Exam shift illustration"})).toBeInTheDocument();
  expect(api.uploadSharedExamShiftImage).not.toHaveBeenCalled();
});
it("allows upload from the empty state and does not fetch a missing image", async () => {
  show({...shift,imageUrl:null});
  expect(screen.getByText("No image attached")).toBeInTheDocument();
  expect(screen.getByRole("button", {name:"Upload image"})).toBeInTheDocument();
  expect(api.getSharedExamShiftImage).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", {name:"Delete image"})).not.toBeInTheDocument();
});
it("rejects unsupported files without calling the server", async () => {
  show({...shift,imageUrl:null});
  const user=userEvent.setup({applyAccept:false});
  await user.upload(screen.getByLabelText("Choose shift image"),new File(["pdf"],"file.pdf",{type:"application/pdf"}));
  expect(screen.getByRole("alert")).toHaveTextContent("Choose a JPEG, PNG or WebP image.");
  expect(api.uploadSharedExamShiftImage).not.toHaveBeenCalled();
});
