import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/features/auth/store/authStore";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";

vi.setConfig({ testTimeout: 30000 });

const api = vi.hoisted(() => ({
  getDepartments: vi.fn(),
  getMajors: vi.fn(),
  getAdminSubjects: vi.fn(),
  getCurriculums: vi.fn(),
  getAdminSemesters: vi.fn(),
  getAdminExamTypes: vi.fn(),
  getExamRooms: vi.fn(),
  getAdminUsers: vi.fn(),
  approveCurriculum: vi.fn(),
  startSemester: vi.fn(),
}));
vi.mock("@/api/admin", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/admin")>()), ...api }));

import { StaffSetupGuideRoute } from "./StaffSetupGuideRoute";

const page = (items: unknown[], totalCount = items.length) => ({
  items,
  pageNumber: 1,
  pageSize: 100,
  totalCount,
  totalPages: 1,
  hasPreviousPage: false,
  hasNextPage: false,
});
const curriculum = (over: Record<string, unknown>) => ({
  curriculumId: "c1",
  majorId: "m1",
  curriculumCode: "SE_K20",
  curriculumName: "Software Engineering K20",
  version: "1.0",
  intakeYear: 2026,
  effectiveFrom: null,
  effectiveTo: null,
  status: "Draft",
  ...over,
});
const semester = (over: Record<string, unknown>) => ({
  semesterId: "s1",
  universityId: "uni-1",
  semesterCode: "FA26",
  semesterName: "Fall 2026",
  academicYear: "2026-2027",
  startDate: "2026-09-01",
  endDate: "2026-12-20",
  status: "Planned",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  ...over,
});

function renderRoute() {
  useAuthStore.setState({ user: { id: "staff-1", fullName: "Staff One", email: "staff@fpt.edu.vn", role: "Staff", universityId: "uni-1" } });
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <StaffSetupGuideRoute />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** A university that has nothing yet. */
function emptyUniversity() {
  api.getDepartments.mockResolvedValue(page([], 0));
  api.getMajors.mockResolvedValue(page([], 0));
  api.getAdminSubjects.mockResolvedValue(page([], 0));
  api.getCurriculums.mockResolvedValue(page([]));
  api.getAdminSemesters.mockResolvedValue(page([]));
  api.getAdminExamTypes.mockResolvedValue([]);
  api.getExamRooms.mockResolvedValue(page([], 0));
  api.getAdminUsers.mockResolvedValue(page([], 0));
}

const step = (name: RegExp) => screen.getByRole("region", { name });

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  emptyUniversity();
  api.approveCurriculum.mockResolvedValue(undefined);
  api.startSemester.mockResolvedValue(undefined);
});

describe("Staff setup guide", () => {
  it("lists the steps in setup order and locks those whose records are missing", async () => {
    const { container } = renderRoute();
    expect(await screen.findByText("0 of 9 required steps done")).toBeInTheDocument();

    const user = userEvent.setup();
    const nodes = within(screen.getByRole("list", { name: "Setup steps" })).getAllByRole("button");
    expect(nodes.map((node) => node.getAttribute("aria-label"))).toEqual([
      "Step 1: Departments, not done",
      "Step 2: Majors, locked",
      "Step 3: Subjects, not done",
      "Step 4: Curriculums, locked",
      "Step 5: Assign subjects and approve curriculums, locked",
      "Step 6: Semesters, not done",
      "Step 7: Exam types, not done",
      "Step 8: Exam rooms, not done",
      "Step 9: Student and lecturer accounts, locked",
    ]);
    // Departments come first: the step to do next is open and can be imported straight away.
    expect(nodes[0]).toHaveAttribute("aria-current", "step");
    expect(nodes[0]).toHaveAttribute("aria-pressed", "true");
    expect(within(step(/Step 1 of 9: Departments/)).getByRole("button", { name: "Import Excel" })).toBeInTheDocument();

    // Majors name a department, so they wait for one.
    await user.click(nodes[1]);
    const majors = step(/Step 2 of 9: Majors/);
    expect(within(majors).getByText("Finish first: Departments.")).toBeInTheDocument();
    expect(within(majors).queryByRole("button", { name: "Import Excel" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next step" }));
    expect(step(/Step 3 of 9: Subjects/)).toBeInTheDocument();
    await user.click(nodes[8]);
    expect(within(step(/Step 9 of 9/)).getByText("Finish first: Majors, Assign subjects and approve curriculums.")).toBeInTheDocument();
    await expectNoAxeViolations(container);
  });

  it("approves a draft curriculum and starts a planned semester from the guide", async () => {
    api.getDepartments.mockResolvedValue(page([], 2));
    api.getMajors.mockResolvedValue(page([], 3));
    api.getAdminSubjects.mockResolvedValue(page([], 12));
    api.getCurriculums.mockResolvedValue(page([curriculum({})]));
    api.getAdminSemesters.mockResolvedValue(page([semester({})]));
    const user = userEvent.setup();
    renderRoute();

    const approveStep = await screen.findByRole("region", { name: /Assign subjects and approve curriculums/ });
    expect(await within(approveStep).findByText("0 approved · 1 still in draft")).toBeInTheDocument();
    await user.click(within(approveStep).getByRole("button", { name: "Approve SE_K20" }));
    await waitFor(() => expect(api.approveCurriculum).toHaveBeenCalledWith("c1"));

    await user.click(screen.getByRole("button", { name: /^Step 6: Semesters/ }));
    const semesters = step(/Step 6 of 9: Semesters/);
    await user.click(within(semesters).getByRole("button", { name: "Start FA26" }));
    await waitFor(() => expect(api.startSemester).toHaveBeenCalledWith("s1"));
  });

  it("approves several curriculums and starts several semesters at once", async () => {
    api.getDepartments.mockResolvedValue(page([], 2));
    api.getMajors.mockResolvedValue(page([], 3));
    api.getAdminSubjects.mockResolvedValue(page([], 12));
    api.getCurriculums.mockResolvedValue(page([
      curriculum({}),
      curriculum({ curriculumId: "c2", curriculumCode: "AI_K20", curriculumName: "AI K20" }),
      curriculum({ curriculumId: "c3", curriculumCode: "IB_K20", curriculumName: "IB K20" }),
    ]));
    api.getAdminSemesters.mockResolvedValue(page([
      semester({}),
      semester({ semesterId: "s2", semesterCode: "SU26", semesterName: "Summer 2026" }),
    ]));
    const user = userEvent.setup();
    renderRoute();

    const approveStep = await screen.findByRole("region", { name: /Assign subjects and approve curriculums/ });
    const bulk = await within(approveStep).findByRole("button", { name: "Approve selected (0)" });
    expect(bulk).toBeDisabled();
    await user.click(within(approveStep).getByRole("checkbox", { name: "Select SE_K20" }));
    await user.click(within(approveStep).getByRole("checkbox", { name: "Select IB_K20" }));
    await user.click(within(approveStep).getByRole("button", { name: "Approve selected (2)" }));
    await waitFor(() => expect(api.approveCurriculum).toHaveBeenCalledTimes(2));
    expect(api.approveCurriculum).toHaveBeenCalledWith("c1");
    expect(api.approveCurriculum).toHaveBeenCalledWith("c3");
    expect(api.approveCurriculum).not.toHaveBeenCalledWith("c2");

    await user.click(screen.getByRole("button", { name: /^Step 6: Semesters/ }));
    const semesters = step(/Step 6 of 9: Semesters/);
    await user.click(within(semesters).getByRole("checkbox", { name: "Select all planned semesters" }));
    await user.click(within(semesters).getByRole("button", { name: "Start selected (2)" }));
    await waitFor(() => expect(api.startSemester).toHaveBeenCalledTimes(2));
    expect(api.startSemester).toHaveBeenCalledWith("s1");
    expect(api.startSemester).toHaveBeenCalledWith("s2");
  });

  it("reports the university as set up once every required step is done", async () => {
    api.getDepartments.mockResolvedValue(page([], 2));
    api.getMajors.mockResolvedValue(page([], 3));
    api.getAdminSubjects.mockResolvedValue(page([], 12));
    api.getCurriculums.mockResolvedValue(page([curriculum({ status: "Active" })]));
    api.getAdminSemesters.mockResolvedValue(page([semester({ status: "Ongoing" })]));
    api.getAdminExamTypes.mockResolvedValue([{ examTypeId: "e1", code: "FINAL", name: "Final", description: "", isActive: true }]);
    api.getExamRooms.mockResolvedValue(page([], 4));
    api.getAdminUsers.mockResolvedValue(page([], 40));
    renderRoute();

    expect(await screen.findByText("9 of 9 required steps done")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Your university is set up.");
    // Topics are added by lecturers, so they are not a Staff setup step.
    expect(screen.queryByRole("button", { name: /Topics/ })).not.toBeInTheDocument();
  });
});
