import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router";
import { getUnreadNotificationCount } from "@/api/notifications";
import { RequireAuth } from "@/features/auth/components/RequireAuth";
import { RequireStudent } from "@/features/auth/components/RequireStudent";
import { useAuthStore } from "@/features/auth/store/authStore";
import { PageKeys } from "@/lib/a11y/PageKeys";
import { tokenStore } from "@/lib/auth/tokenStore";
import { AppLayout } from "./AppLayout";

vi.mock("@/api/notifications", () => ({ getUnreadNotificationCount: vi.fn() }));

function view() {
  const router = createMemoryRouter(
    [
      {
        element: <AppLayout />,
        children: [
          {
            path: "/schedule",
            element: (
              <>
                <h1>Schedule</h1>
                <PageKeys keys={[["Enter", "open"]]} navigation={[["1–9", "jump directly"]]} />
              </>
            ),
          },
          { path: "/home", element: <h1>Main menu</h1> },
        ],
      },
    ],
    { initialEntries: ["/schedule"] },
  );
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

describe("AppLayout sign out", () => {
  afterEach(() => {
    tokenStore.clear();
    useAuthStore.setState({ user: null });
  });

  it("signs the student out and returns to the public home page, not a sign-in page", async () => {
    vi.mocked(getUnreadNotificationCount).mockResolvedValue({ unreadCount: 0 });
    tokenStore.set({ accessToken: "a", refreshToken: "r", accessTokenExpiresAt: "2099-01-01T00:00:00Z" }, true);
    useAuthStore.setState({
      user: { id: "user-1", fullName: "Test Student", email: "s@fpt.edu.vn", role: "Student" },
    });
    const router = createMemoryRouter(
      [
        { path: "/", element: <h1>Public home</h1> },
        { path: "/login", element: <h1>Staff sign in</h1> },
        { path: "/student/login", element: <h1>Student sign in</h1> },
        {
          element: <RequireAuth />,
          children: [
            {
              element: <RequireStudent />,
              children: [
                {
                  element: <AppLayout />,
                  children: [{ path: "/home", element: <h1>Main menu</h1> }],
                },
              ],
            },
          ],
        },
      ],
      { initialEntries: ["/home"] },
    );
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(await screen.findByRole("heading", { name: "Public home" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/");
    expect(useAuthStore.getState().user).toBeNull();
    expect(tokenStore.get()).toBeNull();
  });
});

describe("AppLayout student navigation", () => {
  it("keeps the row of pages pinned to the top while the page scrolls", async () => {
    vi.mocked(getUnreadNotificationCount).mockResolvedValue({ unreadCount: 0 });
    view();
    const banner = await screen.findByRole("banner");
    expect(banner).toHaveClass("md:sticky");
    // The brand row is measured so only the row of pages stays in view.
    expect(banner.style.getPropertyValue("--brand-row")).toMatch(/px$/);
    expect(within(banner).getByRole("navigation")).toBeInTheDocument();
  });

  it("links to the exam schedule and marks the current page", async () => {
    vi.mocked(getUnreadNotificationCount).mockResolvedValue({ unreadCount: 0 });
    view();
    const nav = screen.getByRole("navigation");
    const schedule = within(nav).getByRole("link", { name: "Schedule" });
    expect(schedule).toHaveAttribute("href", "/schedule");
    expect(schedule).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "Notifications" })).toHaveAttribute("href", "/notifications");
  });

  it("puts the unread count in the notifications link name", async () => {
    vi.mocked(getUnreadNotificationCount).mockResolvedValue({ unreadCount: 3 });
    view();
    expect(await screen.findByRole("link", { name: "Notifications 3 unread" })).toHaveAttribute("href", "/notifications");
  });

  it("returns to the main menu with Alt+H from any page", async () => {
    vi.mocked(getUnreadNotificationCount).mockResolvedValue({ unreadCount: 0 });
    view();
    expect(within(screen.getByRole("navigation")).getByRole("link", { name: "Home" })).toHaveAttribute("href", "/home");
    await userEvent.keyboard("{Alt>}h{/Alt}");
    expect(await screen.findByRole("heading", { name: "Main menu" })).toBeInTheDocument();
  });

  it("splits the bottom bar into keys that change page and keys that move within the page", async () => {
    vi.mocked(getUnreadNotificationCount).mockResolvedValue({ unreadCount: 0 });
    view();
    const bar = within(screen.getByRole("contentinfo")).getByRole("group", { name: "Keyboard keys" });
    const change = within(bar).getByRole("group", { name: "Change page" });
    const within_ = within(bar).getByRole("group", { name: "Move on this page" });
    // Opening another page: back to the menu, and the menu's number keys.
    expect(within(change).getByText("back to menu")).toBeInTheDocument();
    expect(await within(change).findByText("jump directly")).toBeInTheDocument();
    // Moving inside the page: the arrows and the page's own keys.
    expect(within(within_).getByText("next or previous control")).toBeInTheDocument();
    expect(within(within_).getByText("open")).toBeInTheDocument();
    expect(within(within_).queryByText("back to menu")).not.toBeInTheDocument();
  });

  it("folds the key bar away with ? and brings it back", async () => {
    vi.mocked(getUnreadNotificationCount).mockResolvedValue({ unreadCount: 0 });
    localStorage.removeItem("learnable.keyBar");
    view();
    const footer = within(screen.getByRole("contentinfo"));
    expect(footer.getByRole("group", { name: "Keyboard keys" })).toBeVisible();
    await userEvent.keyboard("?");
    expect(footer.queryByRole("group", { name: "Keyboard keys" })).not.toBeInTheDocument();
    await userEvent.click(footer.getByRole("button", { name: "Show keys" }));
    expect(footer.getByRole("group", { name: "Keyboard keys" })).toBeVisible();
  });
});
