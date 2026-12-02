import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getSemesters } from "@/api/catalog";
import { getExamSchedules } from "@/api/exams";
import { getExamGradebook } from "@/api/grading";
import { GradingScheduleQueue } from "./GradingScheduleQueue";
vi.mock("@/api/catalog", () => ({ getSemesters: vi.fn() }));
vi.mock("@/api/exams", () => ({ getExamSchedules: vi.fn() }));
vi.mock("@/api/grading", () => ({ getExamGradebook: vi.fn() }));
const items = Array.from({ length: 12 }, (_, index) => ({ examScheduleId: `s${index}`, examShiftId: `shift${index}`, examSubjectId: "csd", examName: `CSD201 exam ${index + 1}`, roomName: index === 3 ? "Phòng học 204" : `Lab ${index + 1}`, startsAt: "2026-01-10T08:00:00Z", endsAt: "2026-01-10T09:00:00Z", status: "Closed" }));
beforeEach(() => {
  vi.mocked(getSemesters).mockResolvedValue({ items: [{ semesterId: "term", semesterName: "Fall 2026", academicYear: "2026-2027", startDate: "2026-01-01", endDate: "2026-12-31", status: "Active" }] } as Awaited<ReturnType<typeof getSemesters>>);
  vi.mocked(getExamSchedules).mockResolvedValue({ items } as Awaited<ReturnType<typeof getExamSchedules>>);
  vi.mocked(getExamGradebook).mockImplementation(async (id) => ({ submitted: 5, ungraded: 1, needsManual: id === "s0" ? 1 : 0, canRelease: id === "s1", releasedAt: null }) as Awaited<ReturnType<typeof getExamGradebook>>);
});
function view() {
  const onSelect = vi.fn();
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><GradingScheduleQueue selectedId="" onSelect={onSelect} /></QueryClientProvider>);
  return onSelect;
}
it("paginates room gradebooks and opens the intended exam", async () => {
  const select = view();
  await screen.findByText("12 exam shifts · 12 rooms awaiting results");
  expect(screen.getAllByRole("article")).toHaveLength(5);
  expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Next page" }));
  expect(screen.getAllByRole("article")).toHaveLength(5);
  expect(screen.getByRole("button", { name: "Page 2" })).toHaveAttribute("aria-current", "page");
  fireEvent.click(screen.getByRole("button", { name: "Page 3" }));
  expect(screen.getAllByRole("article")).toHaveLength(2);
  expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Open gradebook for CSD201 exam 12, Lab 12" }));
  expect(select).toHaveBeenCalledWith("s11");
});
it("searches accented room names and resets pagination", async () => {
  view(); await screen.findByRole("button", { name: "Next page" });
  fireEvent.click(screen.getByRole("button", { name: "Next page" }));
  await userEvent.type(screen.getByLabelText("Search exams"), "phong hoc 204");
  expect(screen.getAllByRole("article")).toHaveLength(1);
  expect(screen.getByRole("heading", { name: "CSD201 exam 4" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Page 1" })).toHaveAttribute("aria-current", "page");
});
it("filters readiness and clears unmatched results", async () => {
  view(); await screen.findByRole("heading", { name: "CSD201 exam 1" });
  await userEvent.selectOptions(screen.getByLabelText("Review status"), "Ready to release");
  expect(screen.getAllByRole("article")).toHaveLength(1);
  expect(within(screen.getByRole("article")).getByText("Ready to release")).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText("Search exams"), "missing");
  expect(screen.getByText("No exams match your filters")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
  expect(screen.getAllByRole("article")).toHaveLength(5);
});
it("changes the number of rows and returns to the first page", async () => {
  view(); await screen.findByRole("button", { name: "Page 3" });
  fireEvent.click(screen.getByRole("button", { name: "Page 3" }));
  await userEvent.selectOptions(screen.getByLabelText("Rows per page"), "10");
  expect(screen.getAllByRole("article")).toHaveLength(10);
  expect(screen.getByRole("button", { name: "Page 1" })).toHaveAttribute("aria-current", "page");
  expect(screen.queryByRole("button", { name: "Page 3" })).not.toBeInTheDocument();
  await userEvent.selectOptions(screen.getByLabelText("Rows per page"), "20");
  expect(screen.getAllByRole("article")).toHaveLength(12);
  expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
});
it("keeps pagination visible for a single page and disables navigation for no matches", async () => {
  view(); await screen.findByRole("heading", { name: "CSD201 exam 1" });
  await userEvent.type(screen.getByLabelText("Search exams"), "phong hoc 204");
  expect(screen.getByRole("navigation", { name: "Grading queue pages" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
  await userEvent.type(screen.getByLabelText("Search exams"), "missing");
  expect(screen.getByRole("button", { name: "Page 1" })).toBeDisabled();
  expect(screen.getByRole("status")).toHaveTextContent("0 exam shifts");
});
it("shows no active semester rather than an endless loading state", async () => {
  vi.mocked(getSemesters).mockResolvedValue({ items: [], pageNumber: 1, pageSize: 100, totalCount: 0, totalPages: 0, hasPreviousPage: false, hasNextPage: false });
  view(); expect(await screen.findByText("No active semester was found for today.")).toBeInTheDocument();
});
it("offers retry after a gradebook summary fails", async () => {
  vi.mocked(getExamGradebook).mockRejectedValueOnce(new Error("offline"));
  view(); expect(await screen.findByRole("alert")).toHaveTextContent("The grading queue could not be loaded.");
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("heading", { name: "CSD201 exam 1" })).toBeInTheDocument();
});


it("groups a 20-room shift and opens the selected room's gradebook", async () => {
  const rooms = Array.from({ length: 20 }, (_, index) => ({ ...items[0], examScheduleId: `s${index}`, examName: "CSD shared exam", examShiftId: "shared", roomName: `Lab ${index + 1}` }));
  vi.mocked(getExamSchedules).mockResolvedValue({ items: rooms } as Awaited<ReturnType<typeof getExamSchedules>>);
  const select = view();
  await screen.findByText("1 exam shift · 20 rooms awaiting results");
  expect(screen.getAllByRole("article")).toHaveLength(1);
  const row = screen.getByRole("article");
  expect(within(row).getByText("Submitted").nextElementSibling).toHaveTextContent("100");
  expect(within(row).getByText("Ungraded").nextElementSibling).toHaveTextContent("20");
  await userEvent.click(screen.getByRole("button", { name: "View 20 room gradebooks for CSD shared exam" }));
  const dialog = screen.getByRole("dialog", { name: "Room gradebooks" });
  expect(within(dialog).getAllByRole("listitem")).toHaveLength(20);
  await userEvent.type(within(dialog).getByLabelText("Search rooms"), "Lab 20");
  expect(within(dialog).getAllByRole("listitem")).toHaveLength(1);
  await userEvent.click(within(dialog).getByRole("button", { name: "Open gradebook for CSD shared exam, Lab 20" }));
  expect(select).toHaveBeenCalledWith("s19");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
it("keeps shifts with identical exam names separate and searches across their rooms", async () => {
  vi.mocked(getExamSchedules).mockResolvedValue({ items: items.slice(0, 4).map((item, index) => ({ ...item, examName: "Same exam", examShiftId: index < 2 ? "morning" : "afternoon" })) } as Awaited<ReturnType<typeof getExamSchedules>>);
  view(); await screen.findByText("2 exam shifts · 4 rooms awaiting results");
  expect(screen.getAllByRole("article")).toHaveLength(2);
  await userEvent.type(screen.getByLabelText("Search exams"), "phong hoc 204");
  expect(screen.getAllByRole("article")).toHaveLength(1);
  expect(screen.getByText("2 rooms awaiting results")).toBeInTheDocument();
});
it("loads additional server pages so rooms of one shift are not silently omitted", async () => {
  vi.mocked(getExamSchedules).mockResolvedValueOnce({ items: [{ ...items[0], examShiftId: "shared" }], totalPages: 2 } as Awaited<ReturnType<typeof getExamSchedules>>).mockResolvedValueOnce({ items: [{ ...items[1], examShiftId: "shared" }], totalPages: 2 } as Awaited<ReturnType<typeof getExamSchedules>>);
  view(); await screen.findByText("1 exam shift · 2 rooms awaiting results");
  expect(getExamSchedules).toHaveBeenCalledWith({ Page: 2, PageSize: 100 });
  expect(screen.getAllByRole("article")).toHaveLength(1);
});
