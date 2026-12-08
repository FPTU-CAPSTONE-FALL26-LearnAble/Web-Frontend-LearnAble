import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import type { User } from "@/api/auth";
import { useAuthStore } from "@/features/auth/store/authStore";
import { AccountProfilePage } from "./AccountProfilePage";

const user: User = { id: "u1", fullName: "Examiner One", email: "e@x.vn", role: "Examiner" };
vi.mock("@/api/auth", () => ({ getCurrentUser: vi.fn(async () => user) }));
vi.mock("@/api/accountPhotos", () => ({ getAccountPhoto: vi.fn(async () => null) }));

describe("AccountProfilePage", () => {
  it.each([
    ["Lecturer", "/lecturer/profile/password"],
    ["Examiner", "/examiner/profile/password"],
  ] as const)("links a %s to their own change-password page", (accountRole, href) => {
    useAuthStore.setState({ user });
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <main>
            <AccountProfilePage accountRole={accountRole} />
          </main>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByRole("link", { name: "Change password" })).toHaveAttribute("href", href);
  });
});
