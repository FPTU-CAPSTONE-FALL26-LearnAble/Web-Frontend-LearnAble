import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, expect, it, vi } from "vitest";
import { ApiFailure } from "@/api/client";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";
import { AccountDetailRoute, accountDetailPath } from "./AccountDetailRoute";

const api = vi.hoisted(() => ({
  getAdminUser: vi.fn(), getStudentProfile: vi.fn(), getLecturerProfile: vi.fn(),
  getUniversityLookup: vi.fn(), getMajors: vi.fn(), getCurriculums: vi.fn(), getDepartments: vi.fn(),
}));
vi.mock("@/api/admin", async (original) => ({ ...(await original<typeof import("@/api/admin")>()), ...api }));
const photos = vi.hoisted(() => ({ getAccountPhoto: vi.fn() }));
vi.mock("@/api/accountPhotos", async (original) => ({ ...(await original<typeof import("@/api/accountPhotos")>()), ...photos }));

const account = (role: string, extra = {}) => ({
  userId: "u1", universityId: "uni-1", userCode: "SE1184", fullName: "Nguyen Van Muoi", email: "muoi@fpt.edu.vn",
  phone: "0901234567", dateOfBirth: "2004-03-09", gender: "Male", role, status: "Active",
  createdAt: "2026-09-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z", ...extra,
});
const view = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[accountDetailPath("u1")]}>
      <Routes><Route path="/staff/accounts/:userId" element={<AccountDetailRoute />} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
const fact = (region: HTMLElement, label: string) => within(region).getByText(label).nextElementSibling;

beforeEach(() => {
  [...Object.values(api), ...Object.values(photos)].forEach((mock) => mock.mockReset());
  photos.getAccountPhoto.mockResolvedValue(null);
  api.getUniversityLookup.mockResolvedValue({ items: [{ universityId: "uni-1", code: "FPT", name: "FPT University" }] });
  api.getMajors.mockResolvedValue({ items: [{ majorId: "m1", majorCode: "SE", majorName: "Software Engineering" }] });
  api.getCurriculums.mockResolvedValue({ items: [{ curriculumId: "c1", curriculumCode: "BIT_SE_K18", version: "2024" }] });
  api.getDepartments.mockResolvedValue({ items: [{ departmentId: "d1", departmentCode: "CS", departmentName: "Computer Science" }] });
});

it("shows a student's whole account and academic record, read only", async () => {
  api.getAdminUser.mockResolvedValue(account("Student"));
  api.getStudentProfile.mockResolvedValue({ userId: "u1", majorId: "m1", curriculumId: "c1", intakeYear: 2022, enrollmentStatus: "Active", createdAt: "2026-09-02T00:00:00Z", updatedAt: "2026-10-02T00:00:00Z" });
  const result = view();
  expect(await screen.findByRole("heading", { level: 1, name: "Nguyen Van Muoi" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Student Profiles" })).toHaveAttribute("href", "/staff/student-profiles");
  const info = screen.getByRole("region", { name: "Account" });
  expect(fact(info, "User code")).toHaveTextContent("SE1184");
  expect(fact(info, "Email")).toHaveTextContent("muoi@fpt.edu.vn");
  expect(fact(info, "Phone")).toHaveTextContent("0901234567");
  expect(fact(info, "Date of birth")).toHaveTextContent("09 Mar 2004");
  expect(fact(info, "Gender")).toHaveTextContent("Male");
  expect(fact(info, "University")).toHaveTextContent("FPT · FPT University");
  const record = await screen.findByRole("region", { name: "Academic record" });
  expect(await within(record).findByText("SE · Software Engineering")).toBeInTheDocument();
  expect(fact(record, "Curriculum")).toHaveTextContent("BIT_SE_K18 · 2024");
  expect(fact(record, "Intake year")).toHaveTextContent("2022");
  expect(fact(record, "Enrollment status")).toHaveTextContent("Active");
  expect(screen.getByRole("heading", { name: "ID photo" })).toBeInTheDocument();
  expect(await screen.findByText("No photo uploaded")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Save|Edit|Delete|Remove/ })).not.toBeInTheDocument();
  expect(api.getLecturerProfile).not.toHaveBeenCalled();
  await expectNoAxeViolations(result.container);
});

it("shows a lecturer's department, rank, office, hire date and bio", async () => {
  api.getAdminUser.mockResolvedValue(account("Lecturer", { userCode: "LEC001", fullName: "Tran Thi Lan", phone: null, gender: null, dateOfBirth: null }));
  api.getLecturerProfile.mockResolvedValue({ userId: "u1", departmentId: "d1", academicRank: "Senior Lecturer", officeRoom: "A-204", hireDate: "2019-08-15", bio: "Teaches data structures.", createdAt: "2026-09-02T00:00:00Z", updatedAt: "2026-10-02T00:00:00Z" });
  view();
  const profile = await screen.findByRole("region", { name: "Lecturer profile" });
  expect(await within(profile).findByText("CS · Computer Science")).toBeInTheDocument();
  expect(fact(profile, "Academic rank")).toHaveTextContent("Senior Lecturer");
  expect(fact(profile, "Office room")).toHaveTextContent("A-204");
  expect(fact(profile, "Hire date")).toHaveTextContent("15 Aug 2019");
  expect(fact(profile, "Bio")).toHaveTextContent("Teaches data structures.");
  const info = screen.getByRole("region", { name: "Account" });
  expect(fact(info, "Phone")).toHaveTextContent("Not recorded");
  expect(fact(info, "Date of birth")).toHaveTextContent("Not recorded");
  expect(screen.getByRole("link", { name: "Lecturer Profiles" })).toHaveAttribute("href", "/staff/lecturer-profiles");
});

it("shows an examiner's account alone, and says when a student has no academic record", async () => {
  api.getAdminUser.mockResolvedValue(account("Examiner"));
  const first = view();
  expect(await screen.findByRole("link", { name: "Examiner Records" })).toBeInTheDocument();
  expect(screen.getAllByRole("region").map((region) => region.getAttribute("aria-labelledby")).length).toBeGreaterThan(0);
  expect(screen.queryByRole("region", { name: "Academic record" })).not.toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "Lecturer profile" })).not.toBeInTheDocument();
  expect(api.getStudentProfile).not.toHaveBeenCalled();
  first.unmount();

  api.getAdminUser.mockResolvedValue(account("Student"));
  api.getStudentProfile.mockResolvedValue(null);
  view();
  const record = await screen.findByRole("region", { name: "Academic record" });
  expect(await within(record).findByText(/no academic record yet/)).toBeInTheDocument();
});

it("explains an account that cannot be loaded and offers to try again", async () => {
  api.getAdminUser.mockRejectedValue(new ApiFailure({ kind: "not_found" }));
  view();
  expect(await screen.findByText("Unable to load data")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "User Accounts" })).toHaveAttribute("href", "/staff/users");
});
