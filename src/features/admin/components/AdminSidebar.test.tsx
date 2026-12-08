import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { User } from "@/api/auth";
import { AdminSidebar } from "./AdminSidebar";

const user = { id: "a1", fullName: "Admin One", email: "a@x.vn", role: "Admin" } as User;

describe("AdminSidebar", () => {
  it("links to change password next to sign out", () => {
    render(
      <MemoryRouter initialEntries={["/admin/dashboard"]}>
        <AdminSidebar activePath="/admin/dashboard" user={user} onSignOut={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Change password" })).toHaveAttribute("href", "/admin/account/password");
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
  });
});
