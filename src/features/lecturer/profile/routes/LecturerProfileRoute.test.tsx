import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, expect, it, vi } from "vitest";
import { getCurrentUser } from "@/api/auth";
import {
  getAccountUniversity,
  getOwnLecturerProfile,
} from "@/api/accountProfile";
import { getDepartment } from "@/api/admin";
import { useAuthStore } from "@/features/auth/store/authStore";
import { LecturerProfileRoute } from "./LecturerProfileRoute";

vi.mock("@/api/auth", async (original) => ({
  ...(await original<typeof import("@/api/auth")>()),
  getCurrentUser: vi.fn(),
}));
vi.mock("@/api/accountProfile", () => ({
  getAccountUniversity: vi.fn(),
  getOwnLecturerProfile: vi.fn(),
}));
vi.mock("@/api/admin", async (original) => ({
  ...(await original<typeof import("@/api/admin")>()),
  getDepartment: vi.fn(),
}));
const universityId = "10101010-0000-0000-0000-000000000001";
const departmentId = "20202020-0000-0000-0000-000000000001";
const user = {
  id: "33333333-0000-0000-0000-000000000001",
  fullName: "Lecturer One",
  email: "lecturer@fpt.edu.vn",
  role: "Lecturer",
  universityId,
};
function mount() {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter>
        <LecturerProfileRoute />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({ user });
  vi.mocked(getCurrentUser).mockResolvedValue(user);
  vi.mocked(getAccountUniversity).mockResolvedValue({
    universityId,
    code: "FPT",
    name: "FPT University",
    address: "Thu Duc, Ho Chi Minh City",
    contactEmail: "contact@fpt.edu.vn",
    phone: "02873001866",
  } as Awaited<ReturnType<typeof getAccountUniversity>>);
  vi.mocked(getOwnLecturerProfile).mockResolvedValue({
    userId: user.id,
    departmentId,
    academicRank: "Senior Lecturer",
    lecturerCode: "LEC0001",
    officeRoom: "Gamma 201",
    hireDate: "2023-09-01",
    bio: "Teaches data structures and algorithms.",
    updatedAt: "2026-12-05T00:00:00Z",
  } as Awaited<ReturnType<typeof getOwnLecturerProfile>>);
  vi.mocked(getDepartment).mockResolvedValue({
    departmentId,
    departmentName: "Information Technology",
  } as Awaited<ReturnType<typeof getDepartment>>);
});
it("loads academic details and named affiliations without exposing internal IDs", async () => {
  const { container } = mount();
  expect(await screen.findByText("Gamma 201")).toBeInTheDocument();
  expect(await screen.findAllByText("Information Technology")).toHaveLength(2);
  expect(screen.getAllByText("FPT University")).toHaveLength(2);
  expect(screen.getByText("LEC0001")).toBeInTheDocument();
  expect(screen.getByText("1 Sept 2023")).toBeInTheDocument();
  expect(
    screen.getByText("Teaches data structures and algorithms."),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "lecturer@fpt.edu.vn" }),
  ).toHaveAttribute("href", "mailto:lecturer@fpt.edu.vn");
  for (const id of [user.id, universityId, departmentId])
    expect(container).not.toHaveTextContent(id);
  expect(getOwnLecturerProfile).toHaveBeenCalledWith(user.id);
  expect(getDepartment).toHaveBeenCalledWith(departmentId);
});
it("does not invent academic information when no profile has been added", async () => {
  vi.mocked(getOwnLecturerProfile).mockResolvedValue(null);
  mount();
  expect(
    await screen.findByText(
      "Your university has not added an academic profile yet.",
    ),
  ).toBeInTheDocument();
  expect(screen.queryByText("LEC0001")).not.toBeInTheDocument();
  expect(getDepartment).not.toHaveBeenCalled();
});
it("never substitutes a UUID for an unresolved university name", async () => {
  vi.mocked(getAccountUniversity).mockResolvedValue(null);
  const { container } = mount();
  expect(
    await screen.findByText("University details unavailable"),
  ).toBeInTheDocument();
  expect(container).not.toHaveTextContent(universityId);
  expect(
    screen.getByRole("heading", { name: "Lecturer One" }),
  ).toBeInTheDocument();
});
