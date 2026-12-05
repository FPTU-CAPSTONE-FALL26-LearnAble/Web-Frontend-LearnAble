import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/features/auth/store/authStore";

vi.setConfig({ testTimeout: 30000 });

const api = vi.hoisted(() => ({
  getAdminSemesters: vi.fn(),
  getUniversityLookup: vi.fn(),
  createSemester: vi.fn(),
  updateSemester: vi.fn(),
  startSemester: vi.fn(),
  closeSemester: vi.fn(),
}));
vi.mock("@/api/admin", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/admin")>()), ...api }));

import { SemestersRoute } from "@/features/admin/routes/SemestersRoute";

const page = (items: unknown[]) => ({ items, pageNumber: 1, pageSize: 10, totalCount: items.length, totalPages: 1, hasPreviousPage: false, hasNextPage: false });
const semester = (over: Record<string, unknown>) => ({
  semesterId: "s1",
  universityId: "uni-1",
  semesterCode: "FA26",
  semesterName: "Fall 2026",
  academicYear: "2026-2027",
  startDate: "2026-09-01",
  endDate: "2026-12-20",
  status: "Ongoing",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  ...over,
});

function renderRoute() {
  useAuthStore.setState({ user: { id: "staff-1", fullName: "Staff One", email: "staff@fpt.edu.vn", role: "Staff", universityId: "uni-1" } });
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <SemestersRoute />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = () => false;
  HTMLElement.prototype.setPointerCapture = () => {};
  HTMLElement.prototype.releasePointerCapture = () => {};
  HTMLElement.prototype.scrollIntoView = () => {};
});

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  api.getAdminSemesters.mockResolvedValue(page([semester({}), semester({ semesterId: "s2", semesterCode: "SP27", semesterName: "Spring 2027", status: "Planned" })]));
  api.getUniversityLookup.mockResolvedValue(page([{ universityId: "uni-1", code: "FPTU", name: "FPT University" }]));
  Object.values(api).slice(2).forEach((mock) => mock.mockResolvedValue(undefined));
});

const rowFor = async (code: string) => (await screen.findByText(code)).closest("tr") as HTMLElement;

describe("Staff semesters", () => {
  it("creates a semester in the staff member's own university", async () => {
    const user = userEvent.setup();
    renderRoute();
    await rowFor("FA26");
    await user.click(screen.getByRole("button", { name: "New semester" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("combobox", { name: "University" })).toBeDisabled();
    await user.type(within(dialog).getByLabelText("Semester code"), "SU27");
    await user.type(within(dialog).getByLabelText("Semester name"), "Summer 2027");
    await user.type(within(dialog).getByLabelText("Academic year of semester"), "2026-2027");
    await user.type(within(dialog).getByLabelText("Start date"), "2027-05-01");
    await user.type(within(dialog).getByLabelText("End date"), "2027-08-01");
    await user.click(within(dialog).getByRole("button", { name: "Create semester" }));
    await waitFor(() =>
      expect(api.createSemester).toHaveBeenCalledWith({ universityId: "uni-1", semesterCode: "SU27", semesterName: "Summer 2027", academicYear: "2026-2027", startDate: "2027-05-01", endDate: "2027-08-01" }),
    );
  });

  it("rejects an end date before the start date with a visible error", async () => {
    const user = userEvent.setup();
    renderRoute();
    await user.click(within(await rowFor("FA26")).getByRole("button", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog");
    const end = within(dialog).getByLabelText("End date");
    await user.clear(end);
    await user.type(end, "2026-08-01");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent("End date must be after the start date.");
    expect(api.updateSemester).not.toHaveBeenCalled();
  });

  it("starts a planned semester and closes an ongoing one after confirmation", async () => {
    const user = userEvent.setup();
    renderRoute();
    await user.click(within(await rowFor("SP27")).getByRole("button", { name: "Start" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Start" }));
    await waitFor(() => expect(api.startSemester).toHaveBeenCalledWith("s2"));
    await user.click(within(await rowFor("FA26")).getByRole("button", { name: "Close" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(api.closeSemester).toHaveBeenCalledWith("s1"));
  });

  it("names the staff workspace in the document title", async () => {
    renderRoute();
    await rowFor("FA26");
    expect(document.title).toBe("Semesters · LearnAble Staff");
  });
});
