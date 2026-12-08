import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router";
import { ApiFailure } from "@/api/client";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";
import { StudentChangePasswordRoute } from "./StudentChangePasswordRoute";

const api = vi.hoisted(() => ({ changePassword: vi.fn(), announce: vi.fn() }));
vi.mock("@/api/auth", () => ({ changePassword: api.changePassword }));
vi.mock("@/shared/a11y/announcer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/a11y/announcer")>()),
  announce: api.announce,
}));

const OLD = "old-Secret-1";
const NEW = "new-Secret-2";

function view() {
  const router = createMemoryRouter(
    [
      { path: "/profile/password", element: <main><StudentChangePasswordRoute /></main> },
      { path: "/profile", element: <h1>Profile page</h1> },
    ],
    { initialEntries: ["/profile/password"] },
  );
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

async function fill(person: ReturnType<typeof userEvent.setup>, current: string, next: string, again: string) {
  if (current) await person.type(screen.getByLabelText("Current password"), current);
  if (next) await person.type(screen.getByLabelText("New password"), next);
  if (again) await person.type(screen.getByLabelText("New password again"), again);
  await person.click(screen.getByRole("button", { name: "Change password" }));
}

/** Nothing the page speaks may carry a password. */
function expectNoPasswordSpoken() {
  for (const [message] of api.announce.mock.calls) {
    expect(message).not.toContain(OLD);
    expect(message).not.toContain(NEW);
  }
}

beforeEach(() => {
  api.changePassword.mockReset();
  api.announce.mockReset();
});

describe("StudentChangePasswordRoute", () => {
  it("names the page, labels every field and has no accessibility violations", async () => {
    const { container } = view();
    expect(screen.getByRole("heading", { level: 1, name: "Change password" })).toBeInTheDocument();
    expect(document.title).toBe("Change password — LearnAble");
    for (const label of ["Current password", "New password", "New password again"]) {
      const field = screen.getByLabelText(label);
      expect(field).toHaveAttribute("type", "password");
      expect(field).not.toHaveAttribute("placeholder");
    }
    expect(screen.getByLabelText("Current password")).toHaveAttribute("autocomplete", "current-password");
    expect(screen.getByLabelText("New password")).toHaveAttribute("autocomplete", "new-password");
    await expectNoAxeViolations(container);
  });

  it("says in words which fields are empty and sends nothing", async () => {
    const person = userEvent.setup();
    const { container } = view();
    await fill(person, "", "", "");
    expect(await screen.findByText("Type your current password.")).toBeInTheDocument();
    expect(screen.getByText("Type a new password.")).toBeInTheDocument();
    expect(screen.getByText("Type the new password again.")).toBeInTheDocument();
    expect(screen.getByLabelText("Current password")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Current password")).toHaveAccessibleDescription("Type your current password.");
    expect(api.changePassword).not.toHaveBeenCalled();
    await expectNoAxeViolations(container);
  });

  it("refuses two new passwords that differ, and a new password equal to the current one", async () => {
    const person = userEvent.setup();
    view();
    await fill(person, OLD, NEW, `${NEW}x`);
    expect(await screen.findByText("The two new passwords are not the same.")).toBeInTheDocument();
    await person.clear(screen.getByLabelText("New password"));
    await person.clear(screen.getByLabelText("New password again"));
    await fill(person, "", OLD, OLD);
    expect(
      await screen.findByText("The new password must be different from your current password."),
    ).toBeInTheDocument();
    expect(api.changePassword).not.toHaveBeenCalled();
  });

  it("sends the current and new password, then confirms in writing and aloud and empties the fields", async () => {
    api.changePassword.mockResolvedValue(undefined);
    const person = userEvent.setup();
    view();
    await fill(person, OLD, NEW, NEW);
    expect(await screen.findByTestId("change-password-success")).toHaveTextContent(
      "Password changed. Your password was changed. Use the new password the next time you sign in.",
    );
    expect(api.changePassword).toHaveBeenCalledTimes(1);
    expect(api.changePassword.mock.calls[0][0]).toEqual({ currentPassword: OLD, newPassword: NEW });
    expect(api.announce).toHaveBeenCalledWith(
      "Your password was changed. Use the new password the next time you sign in.",
    );
    for (const label of ["Current password", "New password", "New password again"]) {
      expect(screen.getByLabelText(label)).toHaveValue("");
    }
    expectNoPasswordSpoken();
  });

  it("shows the Backend's own reason when it refuses, and speaks it", async () => {
    api.changePassword.mockRejectedValue(
      new ApiFailure({ kind: "server", status: 400 }, "Current password is incorrect."),
    );
    const person = userEvent.setup();
    const { container } = view();
    await fill(person, OLD, NEW, NEW);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Your password was not changed");
    expect(alert).toHaveTextContent("Current password is incorrect.");
    expect(api.announce).toHaveBeenCalledWith(
      "Your password was not changed. Current password is incorrect.",
      { assertive: true },
    );
    expect(screen.queryByTestId("change-password-success")).not.toBeInTheDocument();
    expectNoPasswordSpoken();
    await expectNoAxeViolations(container);
  });

  it("does not call a refused password an expired session", async () => {
    api.changePassword.mockRejectedValue(new ApiFailure({ kind: "unauthorized" }));
    const person = userEvent.setup();
    view();
    await fill(person, OLD, NEW, NEW);
    expect(await screen.findByRole("alert")).toHaveTextContent("Check your current password and try again.");
  });

  it("shows and hides all three passwords with one named toggle", async () => {
    const person = userEvent.setup();
    view();
    const toggle = screen.getByRole("button", { name: "Show the passwords" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    await person.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("New password")).toHaveAttribute("type", "text");
    await person.click(toggle);
    expect(screen.getByLabelText("Current password")).toHaveAttribute("type", "password");
  });

  it("links back to the profile", async () => {
    const person = userEvent.setup();
    view();
    await person.click(screen.getByRole("link", { name: "Back to my profile" }));
    expect(await screen.findByRole("heading", { name: "Profile page" })).toBeInTheDocument();
  });
});
