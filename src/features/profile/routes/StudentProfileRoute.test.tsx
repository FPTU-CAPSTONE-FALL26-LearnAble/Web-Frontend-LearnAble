import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";
import { StudentProfileRoute } from "./StudentProfileRoute";

const api = vi.hoisted(() => ({
  getMyAccount: vi.fn(),
  getStudentProfile: vi.fn(),
  getMajorName: vi.fn(),
  getCurriculumName: vi.fn(),
  getCurriculumSubjects: vi.fn(),
  getAccountPhoto: vi.fn(),
}));
vi.mock("@/api/studentProfile", () => ({
  getMyAccount: api.getMyAccount,
  getStudentProfile: api.getStudentProfile,
  getMajorName: api.getMajorName,
  getCurriculumName: api.getCurriculumName,
}));
vi.mock("@/api/admin", () => ({ getCurriculumSubjects: api.getCurriculumSubjects }));
vi.mock("@/api/accountPhotos", () => ({ getAccountPhoto: api.getAccountPhoto }));
vi.mock("@/api/catalog", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/catalog")>()),
  getSubjects: vi.fn(async () => ({
    items: [
      { subjectId: "s1", subjectCode: "PRO192", subjectNameEn: "Object-Oriented Programming" },
      { subjectId: "s2", subjectCode: "MAD101", subjectNameEn: "Discrete Mathematics" },
      { subjectId: "s3", subjectCode: "ENG111", subjectNameEn: "Elementary English" },
    ],
  })),
}));

const account = {
  userId: "u1",
  fullName: "Nguyễn Văn An",
  email: "an@fpt.edu.vn",
  phone: "0901234567",
  userCode: "SE180001",
  dateOfBirth: "2004-03-09",
  gender: "Male",
  status: "Active",
  googleLinked: false,
  university: { name: "FPT University", code: "FPTU", shortName: "FPTU" },
};

function view() {
  const router = createMemoryRouter(
    [
      { path: "/profile", element: <main><StudentProfileRoute /></main> },
      { path: "/learn", element: <h1>Learn page</h1> },
    ],
    { initialEntries: ["/profile"] },
  );
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

/** The value shown for a term of a description list. */
const valueOf = (term: string) => screen.getByText(term, { selector: "dt" }).nextElementSibling;

describe("StudentProfileRoute", () => {
  beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset());
    api.getMyAccount.mockResolvedValue(account);
    api.getStudentProfile.mockResolvedValue({
      majorId: "m1",
      curriculumId: "c1",
      intakeYear: 2022,
      enrollmentStatus: "Studying",
      hasPhoto: true,
    });
    api.getMajorName.mockResolvedValue({ majorName: "Artificial Intelligence", majorCode: "AI" });
    api.getCurriculumName.mockResolvedValue({ curriculumName: "AI Curriculum K18", curriculumCode: "AI-K18" });
    api.getCurriculumSubjects.mockResolvedValue({ subjectIds: ["s1", "s2"], revision: null });
    api.getAccountPhoto.mockResolvedValue({ url: "https://cdn.example.com/u1.jpg" });
  });

  it("shows who the student is, what they study and their account, with no axe violations", async () => {
    view();
    expect(screen.getByRole("heading", { level: 1, name: "My profile" })).toHaveFocus();
    expect(await screen.findByRole("heading", { level: 2, name: "Nguyễn Văn An" })).toBeInTheDocument();
    expect(await screen.findByRole("img", { name: "Your student ID photo" })).toHaveAttribute(
      "src",
      "https://cdn.example.com/u1.jpg",
    );
    expect(api.getAccountPhoto).toHaveBeenCalledWith({ userId: "u1", role: "Student" });

    expect(valueOf("Student code")).toHaveTextContent("SE180001");
    expect(valueOf("Email")).toHaveTextContent("an@fpt.edu.vn");
    expect(valueOf("Date of birth")).toHaveTextContent(/9 March 2004|March 9, 2004/);
    expect(valueOf("Gender")).toHaveTextContent("Male");
    expect(valueOf("University")).toHaveTextContent("FPT University (FPTU)");
    expect(await screen.findByText("Artificial Intelligence (AI)")).toBeInTheDocument();
    expect(valueOf("Curriculum")).toHaveTextContent("AI Curriculum K18 (AI-K18)");
    expect(valueOf("Intake year")).toHaveTextContent("2022");
    expect(valueOf("Enrollment status")).toHaveTextContent("Studying");
    expect(valueOf("Account status")).toHaveTextContent("Active");
    expect(valueOf("Google sign-in")).toHaveTextContent("Not linked");

    expect(await screen.findByText("2 subjects")).toBeInTheDocument();
    // The first list is the subjects; the page's key hints are a list too.
    const subjects = screen.getAllByRole("list")[0];
    expect(within(subjects).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Discrete Mathematics (MAD101)",
      "Object-Oriented Programming (PRO192)",
    ]);
    expect(screen.getByRole("link", { name: "Change how LearnAble looks and sounds for you" })).toHaveAttribute(
      "href",
      "/settings/accessibility",
    );
    await expectNoAxeViolations(document.body);

    await userEvent.click(screen.getByRole("link", { name: "Open the materials of your subjects" }));
    expect(await screen.findByRole("heading", { name: "Learn page" })).toBeInTheDocument();
  });

  it("says what is missing in words: no photo, no curriculum, empty details", async () => {
    api.getMyAccount.mockResolvedValue({ ...account, phone: null, gender: null, googleLinked: null });
    api.getStudentProfile.mockResolvedValue({ majorId: null, curriculumId: null, intakeYear: null, enrollmentStatus: "DroppedOut", hasPhoto: false });
    view();
    expect(await screen.findByText("You have not been placed in a curriculum yet.")).toBeInTheDocument();
    expect(screen.getByText("No ID photo yet")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(valueOf("Phone")).toHaveTextContent("Not provided");
    expect(valueOf("Major")).toHaveTextContent("Not provided");
    expect(valueOf("Enrollment status")).toHaveTextContent("Dropped out");
    expect(api.getAccountPhoto).not.toHaveBeenCalled();
    expect(api.getCurriculumSubjects).not.toHaveBeenCalled();
  });

  it("says when the curriculum has no subjects yet", async () => {
    api.getCurriculumSubjects.mockResolvedValue({ subjectIds: [], revision: null });
    view();
    expect(
      await screen.findByText("Your curriculum has no subjects yet. Ask your university's staff to add them."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open the materials of your subjects" })).not.toBeInTheDocument();
  });

  it("keeps showing what loaded when one part fails, and tries again on request", async () => {
    api.getMajorName.mockRejectedValueOnce(new Error("offline"));
    view();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Some details could not be loaded. Everything else is shown.");
    expect(valueOf("Student code")).toHaveTextContent("SE180001");
    await userEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Artificial Intelligence (AI)")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("explains when the profile cannot be loaded at all", async () => {
    api.getMyAccount.mockRejectedValueOnce(new Error("offline"));
    view();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Your profile could not be loaded.");
    await userEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { level: 2, name: "Nguyễn Văn An" })).toBeInTheDocument();
  });

  it("links to the change-password page from the account section", async () => {
    view();
    expect(await screen.findByRole("link", { name: "Change your password" })).toHaveAttribute("href", "/profile/password");
  });
});
