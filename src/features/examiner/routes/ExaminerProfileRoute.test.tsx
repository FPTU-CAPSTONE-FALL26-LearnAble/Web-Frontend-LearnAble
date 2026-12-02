import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getCurrentUser } from "@/api/auth";
import { useAuthStore } from "@/features/auth/store/authStore";
import { ExaminerProfileRoute } from "./ExaminerProfileRoute";

vi.mock("@/api/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/auth")>()),
  getCurrentUser: vi.fn(),
}));

const sessionUser = { id: "examiner-1", fullName: "Examiner One", email: "examiner@fpt.edu.vn", role: "Examiner" };

function renderProfile() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter><ExaminerProfileRoute /></MemoryRouter></QueryClientProvider>);
}

describe("ExaminerProfileRoute", () => {
  beforeEach(() => {
    useAuthStore.setState({ user: sessionUser });
    vi.mocked(getCurrentUser).mockReset();
  });

  it("shows the examiner's current account details from the backend", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({ ...sessionUser, fullName: "Updated Examiner", universityId: "university-1" });
    renderProfile();
    expect(await screen.findByRole("heading", { name: "Updated Examiner" })).toBeInTheDocument();
    expect(screen.getByText("examiner@fpt.edu.vn")).toBeInTheDocument();
    expect(screen.getByText("university-1")).toBeInTheDocument();
    expect(screen.getByText("examiner-1")).toBeInTheDocument();
  });

  it("keeps the signed-in details visible and offers a retry when refreshing fails", async () => {
    vi.mocked(getCurrentUser).mockRejectedValueOnce(new Error("Unavailable")).mockResolvedValueOnce(sessionUser);
    renderProfile();
    expect(await screen.findByRole("alert")).toHaveTextContent("Current details are unavailable");
    expect(screen.getByRole("heading", { name: "Examiner One" })).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Refresh details" }));
    expect(await screen.findByText("examiner@fpt.edu.vn")).toBeInTheDocument();
    expect(getCurrentUser).toHaveBeenCalledTimes(2);
  });
});
