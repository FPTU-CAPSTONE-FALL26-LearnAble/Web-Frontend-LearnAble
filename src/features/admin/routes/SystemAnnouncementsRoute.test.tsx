import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  archiveManagedNotification,
  createManagedNotification,
  getManagedNotifications,
  publishManagedNotification,
  type ManagedNotification,
} from "@/api/notifications";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";
import { SystemAnnouncementsRoute, validateAnnouncement } from "./SystemAnnouncementsRoute";

vi.mock("@/api/notifications", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/notifications")>()),
  getManagedNotifications: vi.fn(),
  createManagedNotification: vi.fn(async () => ({})),
  updateManagedNotification: vi.fn(async () => ({})),
  publishManagedNotification: vi.fn(async () => ({ notification: {}, recipientCount: 10 })),
  archiveManagedNotification: vi.fn(async () => ({})),
  deleteManagedNotification: vi.fn(async () => undefined),
  getNotificationRecipientCandidates: vi.fn(async () => ({ items: [], totalCount: 0 })),
}));

const row = (overrides: Partial<ManagedNotification>): ManagedNotification => ({
  notificationId: "n1",
  universityId: null,
  createdBy: null,
  title: "Planned maintenance",
  content: "Down from 23:00.",
  notificationType: "SystemMaintenance",
  actionUrl: null,
  relatedEntityType: null,
  relatedEntityId: null,
  audience: { type: "System", userIds: [], roles: [] },
  status: "Draft",
  publishedAt: null,
  expiresAt: null,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
  revision: "r1",
  ...overrides,
});

function view() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={createMemoryRouter([{ path: "/", element: <SystemAnnouncementsRoute /> }])} />
    </QueryClientProvider>,
  );
}

beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = () => false;
  HTMLElement.prototype.scrollIntoView = () => {};
});
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getManagedNotifications).mockResolvedValue({
    items: [row({}), row({ notificationId: "n2", title: "Welcome to LearnAble", status: "Published", publishedAt: "2026-12-01T08:00:00Z", revision: "r2" })],
    pageNumber: 1, pageSize: 2, totalCount: 2, totalPages: 1, hasPreviousPage: false, hasNextPage: false,
  });
});

describe("System announcements", { timeout: 30000 }, () => {
  it("requires a title and content, an internal link and a future expiry", () => {
    const base = { title: "", content: "", notificationType: "GeneralAnnouncement" as const, actionUrl: "", expiresAt: "", audience: "System" as const, userIds: [] };
    expect(validateAnnouncement(base)).toEqual(["Title is required.", "Content is required."]);
    expect(
      validateAnnouncement({ ...base, title: "T", content: "C", actionUrl: "https://x.com", expiresAt: "2020-01-01T00:00", audience: "Users" }),
    ).toEqual([
      "Link must be a page in LearnAble, starting with /, for example /schedule.",
      "Expiry must be in the future.",
      "Recipients: choose at least one account.",
    ]);
  });

  it("saves a draft for everyone, then publishes and withdraws only after confirmation", async () => {
    const user = userEvent.setup();
    const result = view();
    const table = await screen.findByRole("table");
    expect(within(table).getByText("Planned maintenance", { selector: "p" })).toBeInTheDocument();
    expect(within(table).getAllByText("Everyone in LearnAble")).toHaveLength(2);
    await expectNoAxeViolations(result.container);

    await user.click(screen.getByRole("button", { name: "New announcement" }));
    await user.click(screen.getByRole("button", { name: "Save draft" }));
    expect(createManagedNotification).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText("Title"), "Exam week");
    await user.type(screen.getByLabelText("Content"), "Good luck to everyone.");
    await user.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(createManagedNotification).toHaveBeenCalledTimes(1));
    expect(vi.mocked(createManagedNotification).mock.calls[0][0]).toMatchObject({
      title: "Exam week",
      content: "Good luck to everyone.",
      audience: { type: "System", userIds: [], roles: [] },
    });

    await user.click(screen.getByRole("button", { name: "Publish Planned maintenance" }));
    expect(publishManagedNotification).not.toHaveBeenCalled();
    await user.click(await screen.findByRole("button", { name: "Publish" }));
    await waitFor(() => expect(publishManagedNotification).toHaveBeenCalledWith("n1", "r1"));

    await user.click(screen.getByRole("button", { name: "Withdraw Welcome to LearnAble" }));
    expect(screen.getByRole("alertdialog")).toHaveTextContent("disappears from every recipient's notification list");
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Withdraw" }));
    await waitFor(() => expect(archiveManagedNotification).toHaveBeenCalledWith("n2", "r2"));
  });
});
