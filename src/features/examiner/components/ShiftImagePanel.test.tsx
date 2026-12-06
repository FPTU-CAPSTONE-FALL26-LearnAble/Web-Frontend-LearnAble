import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ShiftImagePanel } from "./ShiftImagePanel";
import type { SharedExamShift } from "@/api/exams";
const api = vi.hoisted(() => ({ getSharedExamShiftImage: vi.fn(), uploadSharedExamShiftImage: vi.fn(), removeSharedExamShiftImage: vi.fn() }));
vi.mock("@/api/exams", () => api);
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
it("keeps published shifts viewable without offering image mutations", () => {
  show({ ...shift, status: "Published" });
  expect(screen.getByRole("button", { name: "View image" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Replace image" })).not.toBeInTheDocument();
});
