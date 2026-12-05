import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, expect, it, vi } from "vitest";
import { getCurrentUser } from "@/api/auth";
import {
  getAccountUniversity,
  getOwnLecturerProfile,
} from "@/api/accountProfile";
import { useAuthStore } from "@/features/auth/store/authStore";
import { ExaminerProfileRoute } from "./ExaminerProfileRoute";

vi.mock("@/api/auth", async (original) => ({
  ...(await original<typeof import("@/api/auth")>()),
  getCurrentUser: vi.fn(),
}));
vi.mock("@/api/accountProfile", () => ({
  getAccountUniversity: vi.fn(),
  getOwnLecturerProfile: vi.fn(),
}));
const user = {
  id: "44444444-0000-0000-0000-000000000001",
  fullName: "Examiner One",
  email: "examiner@fpt.edu.vn",
  role: "Examiner",
  universityId: "10101010-0000-0000-0000-000000000001",
};
function mount() {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter>
        <ExaminerProfileRoute />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({ user });
  vi.mocked(getCurrentUser).mockResolvedValue(user);
  vi.mocked(getAccountUniversity).mockResolvedValue({
    universityId: user.universityId,
    name: "FPT University",
    code: "FPT",
    address: "Ho Chi Minh City",
  } as Awaited<ReturnType<typeof getAccountUniversity>>);
});
it("shows current identity and university names without account or university UUIDs", async () => {
  vi.mocked(getCurrentUser).mockResolvedValue({
    ...user,
    fullName: "Updated Examiner",
  });
  const { container } = mount();
  expect(
    await screen.findByRole("heading", { name: "Updated Examiner" }),
  ).toBeInTheDocument();
  expect(await screen.findAllByText("FPT University")).toHaveLength(2);
  expect(container).not.toHaveTextContent(user.id);
  expect(container).not.toHaveTextContent(user.universityId);
  expect(screen.queryByText("Academic profile")).not.toBeInTheDocument();
  expect(getOwnLecturerProfile).not.toHaveBeenCalled();
});
it("retains signed-in identity on partial failure and refreshes all profile data", async () => {
  vi.mocked(getCurrentUser)
    .mockRejectedValueOnce(new Error("Unavailable"))
    .mockResolvedValue(user);
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Some profile details could not be loaded",
  );
  expect(
    screen.getByRole("heading", { name: "Examiner One" }),
  ).toBeInTheDocument();
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Refresh details" }),
    ).toBeEnabled(),
  );
  await userEvent
    .setup()
    .click(screen.getByRole("button", { name: "Refresh details" }));
  await waitFor(() =>
    expect(screen.queryByRole("alert")).not.toBeInTheDocument(),
  );
  expect(getCurrentUser).toHaveBeenCalledTimes(2);
  expect(getAccountUniversity).toHaveBeenCalledTimes(2);
});
