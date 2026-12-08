import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/features/auth/store/authStore";

vi.setConfig({ testTimeout: 30000 });

const api = vi.hoisted(() => ({
  getAdminUsers: vi.fn(),
  getCurriculums: vi.fn(),
  getMajors: vi.fn(),
  getStudentProfiles: vi.fn(),
}));
vi.mock("@/api/admin", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/admin")>()), ...api }));
const writer = vi.hoisted(() => ({ downloadTableWorkbook: vi.fn() }));
vi.mock("@/lib/excelExport", () => writer);

import { StudentProfilesRoute } from "./StudentProfilesRoute";

const page = (items: unknown[]) => ({ items, pageNumber: 1, pageSize: 10, totalCount: items.length, totalPages: 1, hasPreviousPage: false, hasNextPage: false });
const account = (userId: string, userCode: string, fullName: string) => ({
  userId,
  revision: `${userId}-rev`,
  universityId: "uni-1",
  userCode,
  email: `${userId}@fpt.edu.vn`,
  fullName,
  phone: null,
  dateOfBirth: null,
  gender: null,
  role: "Student",
  status: "Active",
  createdAt: "2026-01-06T00:00:00Z",
  updatedAt: "2026-01-06T00:00:00Z",
});
const profile = (userId: string, intakeYear = 2022) => ({
  userId,
  majorId: "m1",
  curriculumId: "c1",
  intakeYear,
  enrollmentStatus: "Studying",
  createdAt: "2026-01-06T00:00:00Z",
  updatedAt: "2026-01-06T00:00:00Z",
});
const accounts = [account("u1", "SE1237", "Pasan Nguyen"), account("u2", "SE1238", "Tran Binh"), account("u3", "SE9000", "Le Chi")];
const profiles: Record<string, ReturnType<typeof profile>> = { u1: profile("u1"), u2: profile("u2"), u3: profile("u3", 2023) };

function view() {
  useAuthStore.setState({ user: { id: "staff-1", fullName: "Staff", email: "staff@fpt.edu.vn", role: "Staff", universityId: "uni-1" } });
  const router = createMemoryRouter([{ path: "/", element: <StudentProfilesRoute /> }], { initialEntries: ["/"] });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}
const search = async (text: string) => {
  const user = userEvent.setup();
  const box = screen.getByRole("textbox", { name: "Search student profiles" });
  await user.clear(box);
  if (text) await user.type(box, text);
  await user.click(screen.getByRole("button", { name: "Search" }));
};

beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = () => false;
  HTMLElement.prototype.setPointerCapture = () => {};
  HTMLElement.prototype.releasePointerCapture = () => {};
  HTMLElement.prototype.scrollIntoView = () => {};
});

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  api.getMajors.mockResolvedValue(page([{ majorId: "m1", majorCode: "AI", majorName: "Artificial Intelligence" }]));
  api.getCurriculums.mockResolvedValue(page([{ curriculumId: "c1", curriculumCode: "AI-K18", version: "1.0", intakeYear: 2022, majorId: "m1" }]));
  // As the Backend does it: a search term matches names and emails, never the student code.
  api.getAdminUsers.mockImplementation(async ({ SearchTerm }: { SearchTerm?: string } = {}) =>
    page(SearchTerm ? accounts.filter((item) => `${item.fullName} ${item.email}`.toLowerCase().includes(SearchTerm.toLowerCase())) : accounts),
  );
  api.getStudentProfiles.mockImplementation(async ({ UserId }: { UserId?: string } = {}) =>
    page(UserId ? (profiles[UserId] ? [profiles[UserId]] : []) : Object.values(profiles)),
  );
});

describe("Searching student profiles", () => {
  it("finds a student by student ID, which the Backend's own search does not match", async () => {
    view();
    expect(await screen.findByText("SE9000 · Le Chi")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Search student profiles" })).toHaveAttribute(
      "placeholder",
      "Search by student ID or full name",
    );

    await search("SE1237");
    await waitFor(() => expect(screen.queryByText("SE9000 · Le Chi")).not.toBeInTheDocument());
    expect(screen.getByText("SE1237 · Pasan Nguyen")).toBeInTheDocument();
    expect(screen.queryByText("SE1238 · Tran Binh")).not.toBeInTheDocument();
    expect(api.getAdminUsers).toHaveBeenCalledWith(expect.objectContaining({ Role: "Student", SearchTerm: "SE1237" }));
    expect(api.getStudentProfiles).toHaveBeenCalledWith(expect.objectContaining({ UserId: "u1" }));
    expect(screen.getByText("Showing 1 of 1 profiles")).toBeInTheDocument();
  });

  it("searches as the keyword is typed, once for the final keyword, and shows everyone again when the box is cleared", async () => {
    view();
    await screen.findByText("SE9000 · Le Chi");
    const box = screen.getByRole("textbox", { name: "Search student profiles" });
    await userEvent.type(box, "SE1237");
    await waitFor(() => expect(screen.queryByText("SE9000 · Le Chi")).not.toBeInTheDocument());
    expect(screen.getByText("SE1237 · Pasan Nguyen")).toBeInTheDocument();
    const terms = api.getAdminUsers.mock.calls.map(([filters]) => (filters as { SearchTerm?: string }).SearchTerm).filter(Boolean);
    expect(terms).toEqual(["SE1237"]);
    expect(box).toHaveFocus();

    await userEvent.clear(box);
    expect(await screen.findByText("SE9000 · Le Chi")).toBeInTheDocument();
    expect(screen.getByText("Showing 3 of 3 profiles")).toBeInTheDocument();
  });

  it("exports every profile that matches the filters, not only the page shown", async () => {
    writer.downloadTableWorkbook.mockReset().mockResolvedValue(undefined);
    view();
    await screen.findByText("SE9000 · Le Chi");
    await userEvent.click(screen.getByRole("button", { name: "Export Excel" }));
    await waitFor(() => expect(writer.downloadTableWorkbook).toHaveBeenCalledTimes(1));
    const everyone = writer.downloadTableWorkbook.mock.calls[0][0] as { name: string; rows: { userId: string }[]; columns: { header: string; value: (row: unknown) => unknown }[] };
    expect(everyone.name).toBe("student-profiles");
    expect(everyone.rows.map((row) => row.userId)).toEqual(["u1", "u2", "u3"]);
    // The read for the file asks for whole pages, whatever page size the table shows.
    expect(api.getStudentProfiles).toHaveBeenCalledWith(expect.objectContaining({ PageNumber: 1, PageSize: 100 }));
    expect(everyone.columns.map((column) => column.header)).toEqual(["Student", "Major", "Curriculum", "Intake year", "Enrollment", "Created"]);
    expect(everyone.columns[0].value(everyone.rows[2])).toBe("SE9000 · Le Chi");
    expect(everyone.columns[3].value(everyone.rows[2])).toBe(2023);

    // With a keyword, the file holds what the search finds.
    await search("SE123");
    await waitFor(() => expect(screen.queryByText("SE9000 · Le Chi")).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: "Export Excel" }));
    await waitFor(() => expect(writer.downloadTableWorkbook).toHaveBeenCalledTimes(2));
    expect((writer.downloadTableWorkbook.mock.calls[1][0] as typeof everyone).rows.map((row) => row.userId)).toEqual(["u1", "u2"]);
  });

  it("lists every student whose ID or name matches part of what was typed", async () => {
    view();
    await screen.findByText("SE9000 · Le Chi");
    await search("SE123");
    await waitFor(() => expect(screen.queryByText("SE9000 · Le Chi")).not.toBeInTheDocument());
    expect(screen.getByText("SE1237 · Pasan Nguyen")).toBeInTheDocument();
    expect(screen.getByText("SE1238 · Tran Binh")).toBeInTheDocument();

    await search("le chi");
    expect(await screen.findByText("SE9000 · Le Chi")).toBeInTheDocument();
    expect(screen.queryByText("SE1237 · Pasan Nguyen")).not.toBeInTheDocument();

    // An email is found too: that part comes from the Backend's search.
    await search("u2@fpt");
    expect(await screen.findByText("SE1238 · Tran Binh")).toBeInTheDocument();
    expect(screen.queryByText("SE9000 · Le Chi")).not.toBeInTheDocument();
  });

  it("shows nothing for an ID no student has, and the whole list again after Reset filters", async () => {
    view();
    await screen.findByText("SE9000 · Le Chi");
    await search("XX0000");
    expect(await screen.findByText("Showing 0 of 0 profiles")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(await screen.findByText("SE9000 · Le Chi")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Search student profiles" })).toHaveValue("");
  });

  it("keeps the intake year as its own field and never sends a year that is not a number", async () => {
    view();
    await screen.findByText("SE9000 · Le Chi");
    const year = screen.getByRole("spinbutton", { name: "Intake year" });
    await userEvent.type(year, "2023");
    await search("");
    await waitFor(() => expect(api.getStudentProfiles).toHaveBeenCalledWith(expect.objectContaining({ IntakeYear: 2023 })));

    // Text in the search box is a student ID now, not a year.
    await search("SE1237");
    await waitFor(() => expect(api.getStudentProfiles).toHaveBeenCalledWith(expect.objectContaining({ UserId: "u1", IntakeYear: 2023 })));
    for (const [filters] of api.getStudentProfiles.mock.calls) {
      expect(Number.isNaN((filters as { IntakeYear?: number }).IntakeYear)).toBe(false);
    }
  });
});
