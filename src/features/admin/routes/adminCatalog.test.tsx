import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import {
  changeEnrollmentStatus,
  createTopic,
  createUniversity,
  getUniversities,
  universitySchema,
  updateUniversity,
  deleteStudentProfile,
  deleteLecturerProfile,
  getAdminTopics,
  setUniversityActive,
} from "@/api/admin";
import { ApiFailure } from "@/api/client";
import { useAuthStore } from "@/features/auth/store/authStore";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";
import { StudentProfilesRoute } from "./StudentProfilesRoute";
import { LecturerProfilesRoute } from "./LecturerProfilesRoute";
import { TopicsRoute } from "./TopicsRoute";
import { UniversitiesRoute } from "./UniversitiesRoute";

const page = <T,>(items: T[]) => ({
  items,
  pageNumber: 1,
  pageSize: 10,
  totalCount: items.length,
  totalPages: 1,
  hasPreviousPage: false,
  hasNextPage: false,
});

const student = {
  userId: "u1",
  universityId: "uni-fpt",
  userCode: "HE180100",
  email: "student@fpt.edu.vn",
  fullName: "Nguyen Minh Long",
  phone: null,
  dateOfBirth: null,
  gender: null,
  role: "Student",
  status: "Active",
  createdAt: "2026-01-06T00:00:00Z",
  updatedAt: "2026-01-06T00:00:00Z",
};
const university = {
  universityId: "uni-fpt",
  code: "FPTU",
  name: "FPT University",
  shortName: "FPTU",
  nameEn: null,
  address: null,
  phone: null,
  contactEmail: "contact@fpt.edu.vn",
  subdomain: "fpt",
  emailDomain: "fpt.edu.vn",
  logoUrl: null,
  status: "Active",
  createdAt: "2026-01-06T00:00:00Z",
  updatedAt: "2026-01-06T00:00:00Z",
};

const subject = {
  subjectId: "sub1",
  universityId: "uni-fpt",
  departmentId: "d1",
  subjectCode: "SWE201",
  subjectNameEn: "Software Engineering",
  subjectNameVi: null,
  description: null,
  isActive: true,
  createdAt: "2026-01-06T00:00:00Z",
  updatedAt: "2026-01-06T00:00:00Z",
};
vi.mock("@/api/admin", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/admin")>();
  return {
    ...actual,
    getAdminSubjects: vi.fn(async () => page([subject])),
    getAdminUsers: vi.fn(async () => page([student])),
    getUniversities: vi.fn(async () => page([university])),
    getUniversityLookup: vi.fn(async () => page([university])),
    createUniversity: vi.fn(async () => undefined),
    updateUniversity: vi.fn(async () => undefined),
    setUniversityActive: vi.fn(async () => undefined),
    getMajors: vi.fn(async () =>
      page([
        {
          majorId: "m1",
          departmentId: "d1",
          majorCode: "SE",
          majorName: "Software Engineering",
          description: null,
          isActive: true,
          createdAt: "2026-01-06T00:00:00Z",
          updatedAt: "2026-01-06T00:00:00Z",
        },
      ]),
    ),
    getCurriculums: vi.fn(async () =>
      page([
        {
          curriculumId: "c1",
          majorId: "m1",
          curriculumCode: "SE-K18",
          curriculumName: "Software Engineering K18",
          version: "2024",
          intakeYear: 2024,
          effectiveFrom: null,
          effectiveTo: null,
          totalCredits: 145,
          status: "Active",
          approvedBy: null,
          approvedAt: null,
          createdAt: "2026-01-06T00:00:00Z",
          updatedAt: "2026-01-06T00:00:00Z",
        },
      ]),
    ),
    // Profiles carry no id of their own; the account's userId is the key.
    getStudentProfiles: vi.fn(async () =>
      page([
        {
          userId: "u1",
          userRole: "Student",
          majorId: "m1",
          curriculumId: "c1",
          intakeYear: 2024,
          enrollmentStatus: "Studying",
          createdAt: "2026-01-06T00:00:00Z",
          updatedAt: "2026-01-06T00:00:00Z",
        },
      ]),
    ),
    changeEnrollmentStatus: vi.fn(async () => undefined),
    deleteStudentProfile: vi.fn(async () => undefined),
    getDepartments: vi.fn(async () => page([])),
    getLecturerProfiles: vi.fn(async () =>
      page(["l1", "l2"].map((userId) => ({
        userId,
        userRole: "Lecturer",
        departmentId: null,
        academicRank: "Lecturer",
        officeRoom: null,
        hireDate: null,
        bio: null,
        createdAt: "2026-01-06T00:00:00Z",
        updatedAt: "2026-01-06T00:00:00Z",
      }))),
    ),
    deleteLecturerProfile: vi.fn(async () => undefined),
    getAdminTopics: vi.fn(async () =>
      page([
        {
          topicId: "t1",
          subjectId: "sub1",
          topicCode: "SWE201-01",
          topicName: "Architecture",
          description: "Layered and hexagonal architecture",
          isActive: true,
          createdAt: "2026-01-06T00:00:00Z",
          updatedAt: "2026-02-01T00:00:00Z",
        },
      ]),
    ),
    createTopic: vi.fn(async () => undefined),
    setTopicActive: vi.fn(async () => undefined),
  };
});

function view(element: ReactNode) {
  useAuthStore.setState({
    user: {
      id: "admin-test",
      fullName: "Admin One",
      email: "admin@fpt.edu.vn",
      role: "Admin",
      universityId: "uni-fpt",
    },
  });
  const router = createMemoryRouter([{ path: "/", element }], {
    initialEntries: ["/"],
  });
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

beforeEach(() => vi.clearAllMocks());
beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = () => false;
  HTMLElement.prototype.setPointerCapture = () => {};
  HTMLElement.prototype.releasePointerCapture = () => {};
  HTMLElement.prototype.scrollIntoView = () => {};
});

describe("Admin catalog workspaces", { timeout: 30000 }, () => {
  it("filters topics by subject", async () => {
    const user = userEvent.setup();
    view(<TopicsRoute />);
    await screen.findByText("Architecture");

    await user.click(screen.getByLabelText("Subject"));
    await user.click(
      screen.getByRole("option", { name: "SWE201 · Software Engineering" }),
    );
    await waitFor(() =>
      expect(getAdminTopics).toHaveBeenLastCalledWith(
        expect.objectContaining({ SubjectId: "sub1" }),
      ),
    );
  });

  it("lets only Lecturers create topics, as the Backend does", async () => {
    view(<TopicsRoute />);
    await screen.findByText("Architecture");
    expect(screen.queryByRole("button", { name: "New topic" })).not.toBeInTheDocument();
    expect(screen.getByText(/Lecturers add topics/)).toBeInTheDocument();
  });

  it("creates a topic with the current backend contract", async () => {
    const user = userEvent.setup();
    view(<TopicsRoute canCreate />);
    // Topics are created one at a time: there is no Excel import.
    expect(screen.queryByRole("button", { name: "Import Excel" })).not.toBeInTheDocument();
    await screen.findByText("Architecture");
    await user.click(screen.getByRole("button", { name: "New topic" }));

    await user.click(screen.getByLabelText("Subject of topic"));
    await user.click(screen.getByRole("option", { name: "SWE201 · Software Engineering" }));
    await user.type(screen.getByLabelText("Topic code"), "SWE201-02");
    await user.type(screen.getByLabelText("Topic name"), "Testing");
    await user.click(screen.getByRole("button", { name: "Create topic" }));

    await waitFor(() => expect(createTopic).toHaveBeenCalledWith({
      subjectId: "sub1",
      topicCode: "SWE201-02",
      topicName: "Testing",
      description: null,
    }));
  });

  it("keys student profile writes by the account's userId", async () => {
    const user = userEvent.setup();
    view(<StudentProfilesRoute />);
    expect(
      await screen.findByText("HE180100 · Nguyen Minh Long"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/specialization/i)).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Delete profile of HE180100/ }),
    );
    const dialog = await screen.findByRole("alertdialog");
    await user.click(
      within(dialog).getByRole("button", { name: "Delete profile" }),
    );
    await waitFor(() =>
      expect(deleteStudentProfile).toHaveBeenCalledWith("u1"),
    );
    expect(changeEnrollmentStatus).not.toHaveBeenCalled();
  });

  it("changes the enrollment status of the selected student profiles", async () => {
    const user = userEvent.setup();
    view(<StudentProfilesRoute />);
    await screen.findByText("HE180100 · Nguyen Minh Long");
    expect(screen.queryByRole("region", { name: "Selected student profiles" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: "Select all student profiles on this page" }));
    const bar = screen.getByRole("region", { name: "Selected student profiles" });
    expect(within(bar).getByRole("status")).toHaveTextContent("1 profile selected");

    await user.click(within(bar).getByLabelText("Set enrollment status of selected profiles"));
    await user.click(screen.getByRole("option", { name: "Reserved" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Change status" }));
    await waitFor(() => expect(changeEnrollmentStatus).toHaveBeenCalledWith("u1", "Reserved"));
    await waitFor(() => expect(screen.queryByRole("region", { name: "Selected student profiles" })).not.toBeInTheDocument());
  });

  it("deletes the selected student profiles", async () => {
    const user = userEvent.setup();
    view(<StudentProfilesRoute />);
    await screen.findByText("HE180100 · Nguyen Minh Long");
    await user.click(screen.getByRole("checkbox", { name: "Select HE180100 · Nguyen Minh Long" }));
    await user.click(within(screen.getByRole("region", { name: "Selected student profiles" })).getByRole("button", { name: "Delete 1" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Delete profiles" }));
    await waitFor(() => expect(deleteStudentProfile).toHaveBeenCalledWith("u1"));
  });

  it("deletes the selected lecturer profiles one by one", async () => {
    const user = userEvent.setup();
    view(<LecturerProfilesRoute />);
    const all = await screen.findByRole("checkbox", { name: "Select all lecturer profiles on this page" });
    await user.click(all);
    const bar = screen.getByRole("region", { name: "Selected lecturer profiles" });
    expect(within(bar).getByRole("status")).toHaveTextContent("2 profiles selected");
    await user.click(within(bar).getByRole("button", { name: "Delete 2" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Delete 2 lecturer profiles?")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Delete profiles" }));
    await waitFor(() => expect(deleteLecturerProfile).toHaveBeenCalledTimes(2));
    expect(deleteLecturerProfile).toHaveBeenCalledWith("l1");
    expect(deleteLecturerProfile).toHaveBeenCalledWith("l2");
  });

  it("lists universities for an admin and stays accessible", async () => {
    const result = view(<UniversitiesRoute />);
    expect(await screen.findByText("FPT University")).toBeInTheDocument();
    expect(screen.getByText("fpt.edu.vn")).toBeInTheDocument();
    await expectNoAxeViolations(result.container);
  });

  it("validates a new university before calling the API", async () => {
    const user = userEvent.setup();
    view(<UniversitiesRoute />);
    await screen.findByText("FPT University");
    await user.click(screen.getByRole("button", { name: "New university" }));
    await user.type(screen.getByLabelText("Contact email"), "not-an-email");
    await user.click(screen.getByRole("button", { name: "Create university" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("University code is required.");
    expect(alert).toHaveTextContent("University name is required.");
    expect(alert).toHaveTextContent("Contact email must be a valid address.");
    expect(createUniversity).not.toHaveBeenCalled();
  });

  it("shows the reason the API gave for a failed read", async () => {
    vi.mocked(getUniversities).mockRejectedValue(
      new ApiFailure(
        { kind: "server", status: 403 },
        "You cannot view universities.",
      ),
    );
    view(<UniversitiesRoute />);
    expect(
      await screen.findByText("You cannot view universities."),
    ).toBeInTheDocument();
    vi.mocked(getUniversities).mockResolvedValue(page([university]));
  });

  it("reads a university in the shape the API returns", () => {
    expect(universitySchema.safeParse(university).success).toBe(true);
  });

  it("offers only the fields the API stores", async () => {
    const user = userEvent.setup();
    view(<UniversitiesRoute />);
    await screen.findByText("FPT University");
    await user.click(screen.getByRole("button", { name: "New university" }));
    await screen.findByLabelText("Logo URL");
    for (const label of ["Website", "Timezone", "Primary colour"]) {
      expect(screen.queryByLabelText(label)).not.toBeInTheDocument();
    }
  });

  it("creates a university with the API request body", async () => {
    const user = userEvent.setup();
    view(<UniversitiesRoute />);
    await screen.findByText("FPT University");
    await user.click(screen.getByRole("button", { name: "New university" }));
    await user.type(screen.getByLabelText("University code"), " HUST ");
    await user.type(
      screen.getByLabelText("University name"),
      "Hanoi University",
    );
    await user.type(screen.getByLabelText("Subdomain"), "hust");
    await user.click(screen.getByRole("button", { name: "Create university" }));

    await waitFor(() =>
      expect(createUniversity).toHaveBeenCalledWith({
        code: "HUST",
        name: "Hanoi University",
        shortName: null,
        nameEn: null,
        address: null,
        phone: null,
        contactEmail: null,
        subdomain: "hust",
        emailDomain: null,
        logoUrl: null,
      }),
    );
  });

  it("updates a university without its fixed identifiers", async () => {
    const user = userEvent.setup();
    view(<UniversitiesRoute />);
    await screen.findByText("FPT University");
    await user.click(screen.getByRole("button", { name: "Edit" }));
    const name = await screen.findByLabelText("University name");
    expect(screen.getByLabelText("Subdomain")).toBeDisabled();
    await user.clear(name);
    await user.type(name, "FPT University Hanoi");
    await user.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() =>
      expect(updateUniversity).toHaveBeenCalledWith("uni-fpt", {
        name: "FPT University Hanoi",
        shortName: "FPTU",
        nameEn: null,
        address: null,
        phone: null,
        contactEmail: "contact@fpt.edu.vn",
        logoUrl: null,
      }),
    );
  });

  it("confirms before deactivating a university", async () => {
    const user = userEvent.setup();
    view(<UniversitiesRoute />);
    await screen.findByText("FPT University");
    await user.click(screen.getByRole("button", { name: "Deactivate" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(setUniversityActive).not.toHaveBeenCalled();
    await user.click(
      within(dialog).getByRole("button", { name: "Deactivate" }),
    );
    await waitFor(() =>
      expect(setUniversityActive).toHaveBeenCalledWith("uni-fpt", false),
    );
  });
});
