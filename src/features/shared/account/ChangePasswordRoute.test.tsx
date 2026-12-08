import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { ApiFailure } from "@/api/client";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";
import { ChangePasswordRoute } from "./ChangePasswordRoute";

const api = vi.hoisted(() => ({ changePassword: vi.fn() }));
vi.mock("@/api/auth", () => ({ changePassword: api.changePassword }));

function view(back?: { to: string; label: string }) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <main>
          <ChangePasswordRoute back={back} />
        </main>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  api.changePassword.mockReset();
});

describe("ChangePasswordRoute (staff workspaces)", () => {
  it("renders a labelled form with no accessibility violations", async () => {
    const { container } = view();
    expect(screen.getByRole("heading", { level: 1, name: "Change password" })).toBeInTheDocument();
    expect(screen.getByLabelText("Current password")).toBeInTheDocument();
    expect(screen.getByLabelText("New password")).toBeInTheDocument();
    expect(screen.getByLabelText("Confirm new password")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    await expectNoAxeViolations(container);
  });

  it("links back to the profile for roles that have one", () => {
    view({ to: "/lecturer/profile", label: "Back to my profile" });
    expect(screen.getByRole("link", { name: "Back to my profile" })).toHaveAttribute("href", "/lecturer/profile");
  });

  it("blocks a mismatched confirmation before any request", async () => {
    const person = userEvent.setup();
    view();
    await person.type(screen.getByLabelText("Current password"), "old-Secret-1");
    await person.type(screen.getByLabelText("New password"), "new-Secret-2");
    await person.type(screen.getByLabelText("Confirm new password"), "new-Secret-3");
    await person.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByText("The two new passwords do not match.")).toBeInTheDocument();
    expect(api.changePassword).not.toHaveBeenCalled();
  });

  it("submits and confirms the change", async () => {
    api.changePassword.mockResolvedValue(undefined);
    const person = userEvent.setup();
    view();
    await person.type(screen.getByLabelText("Current password"), "old-Secret-1");
    await person.type(screen.getByLabelText("New password"), "new-Secret-2");
    await person.type(screen.getByLabelText("Confirm new password"), "new-Secret-2");
    await person.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByTestId("change-password-success")).toHaveTextContent("Password changed.");
    expect(api.changePassword.mock.calls[0][0]).toEqual({
      currentPassword: "old-Secret-1",
      newPassword: "new-Secret-2",
    });
    expect(screen.getByLabelText("New password")).toHaveValue("");
  });

  it("shows the Backend's validation message next to the form", async () => {
    api.changePassword.mockRejectedValue(
      new ApiFailure({ kind: "server", status: 400 }, "Password must be at least 8 characters."),
    );
    const person = userEvent.setup();
    view();
    await person.type(screen.getByLabelText("Current password"), "old-Secret-1");
    await person.type(screen.getByLabelText("New password"), "short");
    await person.type(screen.getByLabelText("Confirm new password"), "short");
    await person.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Password must be at least 8 characters.");
  });
});
