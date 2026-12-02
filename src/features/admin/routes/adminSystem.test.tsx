import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import {
  getMonitoring,
  getVoiceSettings,
  saveVoiceSettings,
  type VoiceSettings,
} from "@/api/adminSystem";
import { useAuthStore } from "@/features/auth/store/authStore";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";
import { AdminSidebar } from "../components/AdminSidebar";
import { AdminDashboardRoute } from "./AdminDashboardRoute";
import { SystemMonitoringRoute } from "./SystemMonitoringRoute";
import { VoiceSettingsRoute, validateVoiceSettings } from "./VoiceSettingsRoute";

const voiceSettings: VoiceSettings = {
  voices: [
    { voiceKey: "vi-VN-HoaiMyNeural", displayName: "Hoài My", languageCode: "vi-VN", gender: "Female", isActive: true },
    { voiceKey: "en-US-JennyNeural", displayName: "Jenny", languageCode: "en-US", gender: "Female", isActive: true },
  ],
  speeds: [
    { value: 1, isActive: true },
    { value: 1.5, isActive: true },
  ],
  defaultVoiceKey: "vi-VN-HoaiMyNeural",
  defaultSpeed: 1,
  updatedAt: "2026-11-01T09:30:00Z",
  updatedBy: "System Admin",
};

vi.mock("@/api/admin", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/admin")>();
  const empty = vi.fn(async () => ({ items: [], totalCount: 0 }));
  return {
    ...actual,
    getAdminSubjects: empty,
    getAdminUsers: empty,
    getDepartments: empty,
    getLecturerProfiles: empty,
    getMajors: empty,
    getStudentProfiles: empty,
    getUniversities: empty,
  };
});

vi.mock("@/api/adminSystem", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/adminSystem")>();
  return {
    ...actual,
    getVoiceSettings: vi.fn(),
    saveVoiceSettings: vi.fn(async (body) => ({ ...body, updatedAt: null, updatedBy: null })),
    getMonitoring: vi.fn(),
  };
});

function view(element: ReactNode) {
  const router = createMemoryRouter([{ path: "/", element }]);
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getVoiceSettings).mockResolvedValue(structuredClone(voiceSettings));
  vi.mocked(getMonitoring).mockResolvedValue({
    timestamp: "2026-12-02T15:37:54Z",
    status: "healthy",
    databaseStatus: "unhealthy",
    uptimeSeconds: 3 * 86_400 + 4 * 3_600 + 125,
    workingSetBytes: 412 * 1024 * 1024,
    metrics: { windowSeconds: 300, requests: 1842, serverErrors: 9, errorRatePercent: 0.49, averageDurationMs: 186.4 },
    alerts: [{ code: "DB_UNREACHABLE", severity: "critical", message: "Database did not answer the last check." }],
  });
  useAuthStore.setState({
    user: { id: "u1", fullName: "System Admin", email: "a@x.vn", role: "Admin" },
  });
});
beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = () => false;
  HTMLElement.prototype.setPointerCapture = () => {};
  HTMLElement.prototype.releasePointerCapture = () => {};
  HTMLElement.prototype.scrollIntoView = () => {};
});

describe("Admin navigation after the Staff split", () => {
  it("lists only system administration tools", () => {
    render(
      <RouterProvider
        router={createMemoryRouter([
          {
            path: "/",
            element: (
              <AdminSidebar
                activePath="/admin/dashboard"
                user={{ id: "u1", fullName: "System Admin", email: "", role: "Admin" }}
                onSignOut={() => {}}
              />
            ),
          },
        ])}
      />,
    );
    const nav = screen.getByRole("navigation", { name: "Admin navigation" });
    for (const group of ["Organisation", "People", "System", "Exam accessibility"]) {
      within(nav).getByRole("button", { name: group });
    }
    expect(within(nav).queryByText("Departments")).not.toBeInTheDocument();
    expect(within(nav).queryByText("Semesters")).not.toBeInTheDocument();
  });

  it("gives every admin a way to reach university configuration", () => {
    render(
      <RouterProvider
        router={createMemoryRouter([
          {
            path: "/",
            element: (
              <AdminSidebar
                activePath="/admin/universities"
                user={{ id: "u1", fullName: "System Admin", email: "", role: "Admin" }}
                onSignOut={() => {}}
              />
            ),
          },
        ])}
      />,
    );
    const nav = screen.getByRole("navigation", { name: "Admin navigation" });
    expect(within(nav).getByRole("link", { name: "Universities" })).toHaveAttribute(
      "href",
      "/admin/universities",
    );
  });

  it("gives every admin a way to reach user accounts", () => {
    render(
      <RouterProvider
        router={createMemoryRouter([
          {
            path: "/",
            element: (
              <AdminSidebar
                activePath="/admin/users"
                user={{ id: "u1", fullName: "System Admin", email: "", role: "Admin" }}
                onSignOut={() => {}}
              />
            ),
          },
        ])}
      />,
    );
    const nav = screen.getByRole("navigation", { name: "Admin navigation" });
    expect(within(nav).getByRole("link", { name: "User accounts" })).toHaveAttribute(
      "href",
      "/admin/users",
    );
  });

  it("links to university configuration from the dashboard", async () => {
    view(<AdminDashboardRoute />);
    expect(
      await screen.findByRole("link", { name: "Manage universities" }),
    ).toHaveAttribute("href", "/admin/universities");
  });
});

describe("Dashboard system status", { timeout: 30000 }, () => {
  it("reads GET /monitoring and states each status, the recent metrics and the alerts in words", async () => {
    const result = view(<AdminDashboardRoute />);
    const status = (await screen.findByRole("heading", { name: "System status" })).closest<HTMLElement>("[data-slot='card']")!;
    await within(status).findByText("Database did not answer the last check.");
    const term = (name: string) => within(status).getByText(name).nextElementSibling;
    expect(term("API")).toHaveTextContent("Healthy");
    expect(term("Database")).toHaveTextContent("Unhealthy");
    expect(term("Running for")).toHaveTextContent("3 days 4 hours");
    expect(term("Requests, last 5 minutes")).toHaveTextContent("1,842");
    expect(term("Error rate")).toHaveTextContent("0.49%");
    expect(term("Average response")).toHaveTextContent("186 ms");
    expect(within(status).getByRole("heading", { name: "Alerts (1)" })).toBeInTheDocument();
    expect(within(status).getByText("Critical")).toBeInTheDocument();
    expect(getMonitoring).toHaveBeenCalledTimes(1);
    await expectNoAxeViolations(result.container);
  });

  it("says plainly when there are no alerts and when monitoring cannot be read", async () => {
    vi.mocked(getMonitoring).mockResolvedValueOnce({
      timestamp: "2026-12-02T15:37:54Z", status: null, databaseStatus: "Connected",
      uptimeSeconds: 45, workingSetBytes: 0, metrics: null, alerts: null,
    });
    const first = view(<AdminDashboardRoute />);
    expect(await screen.findByText("No active alerts.")).toBeInTheDocument();
    expect(screen.getByText("Not reported")).toBeInTheDocument();
    expect(screen.getByText("Healthy")).toBeInTheDocument();
    expect(screen.getByText("45 seconds")).toBeInTheDocument();
    first.unmount();

    vi.mocked(getMonitoring).mockRejectedValueOnce(new Error("Network down"));
    view(<AdminDashboardRoute />);
    expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});

describe("Voices and speeds", { timeout: 30000 }, () => {
  it("blocks a configuration whose default is hidden from students", () => {
    expect(
      validateVoiceSettings({
        ...voiceSettings,
        voices: voiceSettings.voices.map((v) =>
          v.voiceKey === "vi-VN-HoaiMyNeural" ? { ...v, isActive: false } : v,
        ),
      }),
    ).toEqual([
      "Choose a default voice that is available to students.",
      "Keep at least one Vietnamese voice available, or questions in that language cannot be read aloud.",
    ]);
  });

  it("validates before saving and saves the edited configuration", async () => {
    const user = userEvent.setup();
    const result = view(<VoiceSettingsRoute />);
    expect(await screen.findByText("Hoài My")).toBeInTheDocument();
    await expectNoAxeViolations(result.container);

    await user.click(screen.getByLabelText("Available — Hoài My"));
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Choose a default voice that is available to students.",
    );
    expect(saveVoiceSettings).not.toHaveBeenCalled();

    await user.click(screen.getByLabelText("Hidden — Hoài My"));
    await user.type(screen.getByLabelText("New speed"), "3");
    await user.click(screen.getByRole("button", { name: "Add speed" }));
    expect(screen.getByText("Speed must be between 0.5 and 2.")).toBeInTheDocument();
    await user.clear(screen.getByLabelText("New speed"));
    await user.type(screen.getByLabelText("New speed"), "1.25");
    await user.click(screen.getByRole("button", { name: "Add speed" }));
    expect(screen.getByLabelText("1.25×")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(saveVoiceSettings).toHaveBeenCalledTimes(1));
    expect(vi.mocked(saveVoiceSettings).mock.calls[0][0].speeds.map((s) => s.value)).toEqual([
      1, 1.25, 1.5,
    ]);
  });
});

describe("System monitoring", { timeout: 30000 }, () => {
  it("shows every monitoring field in words and lets live updates be paused", async () => {
    const user = userEvent.setup();
    const result = view(<SystemMonitoringRoute />);
    expect(await screen.findByRole("heading", { name: "Requests in the last 5 minutes" })).toBeInTheDocument();
    expect(screen.getByText("Unhealthy")).toBeInTheDocument();
    expect(screen.getByText("9")).toBeInTheDocument();
    expect(screen.getByText("412 MB")).toBeInTheDocument();
    expect(screen.getByText("3 days 4 hours")).toBeInTheDocument();
    const alerts = screen.getByRole("heading", { name: "Alerts (1)" }).parentElement!;
    expect(within(alerts).getByText("Critical")).toBeInTheDocument();
    expect(within(alerts).getByText("Code: DB_UNREACHABLE")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Pause live updates" }));
    expect(screen.getByText(/Live updates are paused/)).toBeInTheDocument();
    await expectNoAxeViolations(result.container);
  });
});
