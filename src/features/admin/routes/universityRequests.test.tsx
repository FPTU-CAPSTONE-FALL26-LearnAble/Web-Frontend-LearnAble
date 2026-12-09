import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router";
import { createUser, getAdminUsers, getUniversities, setUniversityActive, type AdminUser, type University } from "@/api/admin";
import {
  composeRequestMessage,
  getContactRequest,
  getContactRequests,
  updateContactRequest,
  type ContactRequest,
} from "@/api/universityContact";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";
import { AdminSidebar } from "../components/AdminSidebar";
import { UniversityRequestDetailRoute } from "./UniversityRequestDetailRoute";
import { UniversityRequestsRoute } from "./UniversityRequestsRoute";
import { UniversitySetupRoute } from "./UniversitySetupRoute";

vi.mock("@/api/universityContact", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/universityContact")>();
  return { ...actual, getContactRequests: vi.fn(), getContactRequest: vi.fn(), updateContactRequest: vi.fn() };
});
vi.mock("@/api/admin", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/admin")>();
  return {
    ...actual,
    getUniversities: vi.fn(),
    getAdminUsers: vi.fn(),
    setUniversityActive: vi.fn(async () => undefined),
    createUniversity: vi.fn(async () => undefined),
    createUser: vi.fn(),
  };
});

const universityId = "0b9e8d7c-6b5a-4f3e-8d2c-1b0a9f8e7d6c";
const request = (status: ContactRequest["status"], adminNote: string | null = null): ContactRequest => ({
  requestId: "6b1f0c52-4d1e-4a55-9a6f-1c2b3d4e5f60",
  universityName: "Trường Đại học Thử nghiệm",
  contactName: "Trần Văn Minh",
  contactEmail: "minh@tdhtn.edu.vn",
  contactPhone: "0987654321",
  message: composeRequestMessage({
    universityCode: "TDHTN",
    address: "12 Nguyễn Văn Bảo",
    website: "",
    contactPosition: "Phòng Đào tạo",
    expectedStudents: "8",
    subjects: "",
    consent: true,
    notes: "Start in January.",
  }),
  status,
  adminNote,
  createdAt: "2026-12-01T10:00:00Z",
  updatedAt: "2026-12-02T10:00:00Z",
  updatedBy: null,
  revision: "11111111-2222-3333-4444-555555555555",
});
const page = <T,>(items: T[]) => ({
  items,
  pageNumber: 1,
  pageSize: 10,
  totalCount: items.length,
  totalPages: 1,
  hasPreviousPage: false,
  hasNextPage: false,
});
const university = {
  universityId,
  code: "TDHTN",
  name: "Trường Đại học Thử nghiệm",
  shortName: "TDHTN",
  nameEn: null,
  address: "12 Nguyễn Văn Bảo",
  phone: null,
  contactEmail: "minh@tdhtn.edu.vn",
  subdomain: null,
  emailDomain: null,
  logoUrl: null,
  status: "Inactive",
  createdAt: "2026-12-02T10:00:00Z",
  updatedAt: "2026-12-02T10:00:00Z",
} as University;
const staffUser = {
  userId: "u-1",
  universityId,
  userCode: "TDHTN-STAFF1",
  email: "minh@tdhtn.edu.vn",
  fullName: "Trần Văn Minh",
  phone: null,
  dateOfBirth: null,
  gender: null,
  role: "Staff",
  status: "Active",
  avatarUrl: null,
  revision: null,
  createdAt: "2026-12-02T10:00:00Z",
  updatedAt: "2026-12-02T10:00:00Z",
} as AdminUser;

function view(path: string) {
  const router = createMemoryRouter(
    [
      { path: "/admin/university-requests", element: <UniversityRequestsRoute /> },
      { path: "/admin/university-requests/:requestId", element: <UniversityRequestDetailRoute /> },
      { path: "/admin/university-requests/:requestId/setup", element: <UniversitySetupRoute /> },
    ],
    { initialEntries: [path] },
  );
  const rendered = render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, ...rendered };
}
const detailPath = "/admin/university-requests/6b1f0c52-4d1e-4a55-9a6f-1c2b3d4e5f60";

beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = () => false;
  HTMLElement.prototype.setPointerCapture = () => {};
  HTMLElement.prototype.releasePointerCapture = () => {};
  HTMLElement.prototype.scrollIntoView = () => {};
});
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(updateContactRequest).mockImplementation(async (row, body) => ({ ...row, ...body, revision: "22222222-2222-3333-4444-555555555555" }));
});

describe("University requests list (FR-63)", { timeout: 30000 }, () => {
  it("lists each request with its code, contact, status in words and a link to it", async () => {
    vi.mocked(getContactRequests).mockResolvedValue(
      page([request("New"), { ...request("Closed", "Rejected: Spam."), requestId: "r-2", universityName: "Spam University", message: "Call me." }]),
    );
    const result = view("/admin/university-requests");
    const table = await screen.findByRole("table");
    expect(await within(table).findByText("Trường Đại học Thử nghiệm")).toBeInTheDocument();
    expect(within(table).getByText("Code: TDHTN")).toBeInTheDocument();
    expect(within(table).getByText("New")).toBeInTheDocument();
    expect(within(table).getByText("Closed · Rejected")).toBeInTheDocument();
    expect(within(table).getByRole("link", { name: "Open request from Trường Đại học Thử nghiệm" })).toHaveAttribute("href", detailPath);
    expect(getContactRequests).toHaveBeenCalledWith({ Search: undefined, Status: undefined, PageNumber: 1, PageSize: 10 });
    await expectNoAxeViolations(result.container);
  });
});

describe("University request detail (FR-63)", { timeout: 30000 }, () => {
  it("approves a new request directly, with no separate review step", async () => {
    vi.mocked(getContactRequest).mockResolvedValue(request("New"));
    const user = userEvent.setup();
    const result = view(detailPath);
    expect(await screen.findByRole("heading", { level: 1, name: "Trường Đại học Thử nghiệm" })).toBeInTheDocument();
    expect(screen.getByText("Phòng Đào tạo")).toBeInTheDocument();
    expect(screen.getByText("Start in January.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Start review" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reject" })).toBeInTheDocument();
    await expectNoAxeViolations(result.container);

    await user.click(screen.getByRole("button", { name: "Approve" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Approve this request?")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Approve" }));
    await waitFor(() => expect(updateContactRequest).toHaveBeenCalledTimes(1));
    expect(vi.mocked(updateContactRequest).mock.calls[0][1]).toEqual({ status: "Contacted", adminNote: null });
  });

  it("will not reject without a reason, then closes the request with it", async () => {
    vi.mocked(getContactRequest).mockResolvedValue(request("InProgress"));
    const user = userEvent.setup();
    view(detailPath);
    expect(await screen.findByRole("button", { name: "Approve" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reject" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Reject request" }));
    expect(within(dialog).getAllByText(/Enter the reason for rejecting this request/).length).toBeGreaterThan(0);
    expect(updateContactRequest).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText("Reason for rejecting"), "Details could not be verified.");
    await user.click(within(dialog).getByRole("button", { name: "Reject request" }));
    await waitFor(() => expect(updateContactRequest).toHaveBeenCalledTimes(1));
    expect(vi.mocked(updateContactRequest).mock.calls[0][1]).toEqual({
      status: "Closed",
      adminNote: "Rejected: Details could not be verified.",
    });
  });

  it("sends an approved request to setup, and offers nothing once it is closed", async () => {
    vi.mocked(getContactRequest).mockResolvedValueOnce(request("Contacted"));
    const first = view(detailPath);
    expect(await screen.findByRole("link", { name: "Continue setup" })).toHaveAttribute("href", `${detailPath}/setup`);
    first.unmount();

    vi.mocked(getContactRequest).mockResolvedValueOnce(request("Closed", "Completed: TDHTN activated with 1 Staff account."));
    view(detailPath);
    expect(await screen.findByText("Closed · Completed")).toBeInTheDocument();
    expect(screen.getByText("TDHTN activated with 1 Staff account.")).toBeInTheDocument();
    for (const name of ["Start review", "Approve", "Reject"]) {
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    }
  });
});

describe("University setup checklist (FR-64)", { timeout: 30000 }, () => {
  it("waits for approval before opening", async () => {
    vi.mocked(getContactRequest).mockResolvedValue(request("New"));
    view(`${detailPath}/setup`);
    expect(await screen.findByText("Approve the request first")).toBeInTheDocument();
  });

  it("activates the university in step 1, so its Staff account can be created next", async () => {
    vi.mocked(getContactRequest).mockResolvedValue(request("Contacted"));
    vi.mocked(getUniversities)
      .mockResolvedValueOnce(page([]))
      .mockResolvedValue(page([university]));
    vi.mocked(getAdminUsers).mockResolvedValue(page([]));
    const user = userEvent.setup();
    view(`${detailPath}/setup`);
    const step1 = await screen.findByRole("region", { name: /Step 1 of 3: University details/ });
    await user.click(await within(step1).findByRole("button", { name: "Create university" }));
    await waitFor(() => expect(setUniversityActive).toHaveBeenCalledWith(universityId, true));
    expect(setUniversityActive).not.toHaveBeenCalledWith(universityId, false);
  });

  it("keeps Finish locked until the university and a Staff account exist", async () => {
    vi.mocked(getContactRequest).mockResolvedValue(request("Contacted", `University: ${universityId} (TDHTN)`));
    vi.mocked(getUniversities).mockResolvedValue(page([university]));
    vi.mocked(getAdminUsers).mockResolvedValue(page([]));
    const result = view(`${detailPath}/setup`);

    const step1 = await screen.findByRole("region", { name: /Step 1 of 3: University details/ });
    expect(await within(step1).findByText("Done")).toBeInTheDocument();
    const step2 = screen.getByRole("region", { name: /Step 2 of 3: Staff account/ });
    expect(await within(step2).findByText("No Staff account yet.")).toBeInTheDocument();
    expect(within(step2).getByLabelText("Full name")).toHaveValue("Trần Văn Minh");
    expect(within(step2).getByLabelText("Account code")).toHaveValue("TDHTN-STAFF1");
    // The Backend makes the password and emails it, so there is no password field and no separate e-mail step.
    expect(within(step2).queryByLabelText("Temporary password")).not.toBeInTheDocument();
    expect(within(step2).queryByRole("button", { name: "Generate password" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: /Sign-in details/ })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: /Step 3 of 3: Finish/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Finish setup" })).toBeDisabled();
    expect(screen.getByText("Create at least one Staff account (step 2).")).toBeInTheDocument();
    expect(getAdminUsers).toHaveBeenCalledWith({ Role: "Staff", UniversityId: universityId, PageSize: 100 });
    await expectNoAxeViolations(result.container);
  });

  it("activates the inactive university, then creates the Staff account without a password", async () => {
    vi.mocked(getContactRequest).mockResolvedValue(request("Contacted", `University: ${universityId} (TDHTN)`));
    vi.mocked(getUniversities).mockResolvedValue(page([university]));
    vi.mocked(getAdminUsers).mockResolvedValue(page([]));
    vi.mocked(createUser).mockResolvedValue(staffUser as Awaited<ReturnType<typeof createUser>>);
    const user = userEvent.setup();
    view(`${detailPath}/setup`);

    const step2 = await screen.findByRole("region", { name: /Step 2 of 3: Staff account/ });
    await within(step2).findByText("No Staff account yet.");
    await user.click(within(step2).getByRole("button", { name: "Create Staff account" }));

    await waitFor(() => expect(createUser).toHaveBeenCalledTimes(1));
    // The Backend creates accounts only for an active university, so it is opened first.
    expect(setUniversityActive).toHaveBeenCalledWith(universityId, true);
    expect(vi.mocked(setUniversityActive).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(createUser).mock.invocationCallOrder[0]);
    const body = vi.mocked(createUser).mock.calls[0][0];
    expect(body).toMatchObject({ universityId, role: "Staff", userCode: "TDHTN-STAFF1" });
    expect(body).not.toHaveProperty("password");
    expect(await within(step2).findByText(/The sign-in details were emailed to .*They can sign in now\./)).toBeInTheDocument();
  });

  it("does not switch an active university on again before creating Staff", async () => {
    vi.mocked(getContactRequest).mockResolvedValue(request("Contacted", `University: ${universityId} (TDHTN)`));
    vi.mocked(getUniversities).mockResolvedValue(page([{ ...university, status: "Active" }]));
    vi.mocked(getAdminUsers).mockResolvedValue(page([]));
    vi.mocked(createUser).mockResolvedValue(staffUser as Awaited<ReturnType<typeof createUser>>);
    const user = userEvent.setup();
    view(`${detailPath}/setup`);
    const step2 = await screen.findByRole("region", { name: /Step 2 of 3: Staff account/ });
    await within(step2).findByText("No Staff account yet.");
    await user.click(within(step2).getByRole("button", { name: "Create Staff account" }));
    await waitFor(() => expect(createUser).toHaveBeenCalledTimes(1));
    expect(setUniversityActive).not.toHaveBeenCalled();
  });

  it("finishes setup: makes sure the university is active and closes the request as completed", async () => {
    vi.mocked(getContactRequest).mockResolvedValue(
      request("Contacted", `University: ${universityId} (TDHTN)\nSign-in details sent: yes`),
    );
    vi.mocked(getUniversities).mockResolvedValue(page([university]));
    vi.mocked(getAdminUsers).mockResolvedValue(page([staffUser]));
    const user = userEvent.setup();
    const { router } = view(`${detailPath}/setup`);

    const activate = await screen.findByRole("button", { name: "Finish setup" });
    await waitFor(() => expect(activate).toBeEnabled());
    await user.click(activate);
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Finish setup" }));

    await waitFor(() => expect(updateContactRequest).toHaveBeenCalledTimes(1));
    expect(setUniversityActive).toHaveBeenCalledWith(universityId, true);
    expect(vi.mocked(updateContactRequest).mock.calls[0][1]).toEqual({
      status: "Closed",
      adminNote: [
        "Completed: TDHTN set up with 1 Staff account.",
        `University: ${universityId} (TDHTN)`,
        "Sign-in details sent: yes",
      ].join("\n"),
    });
    await waitFor(() => expect(router.state.location.pathname).toBe(detailPath));
  });
});

describe("Admin navigation badge", () => {
  const sidebar = (activePath: string) =>
    render(
      <RouterProvider
        router={createMemoryRouter([
          {
            path: "/",
            element: (
              <AdminSidebar
                activePath={activePath}
                user={{ id: "u1", fullName: "System Admin", email: "", role: "Admin" }}
                onSignOut={() => {}}
                counts={{ "/admin/university-requests": 3 }}
              />
            ),
          },
        ])}
      />,
    );

  it("counts new requests on the item, and on its group while the group is closed", async () => {
    const user = userEvent.setup();
    const closed = sidebar("/admin/dashboard");
    const group = screen.getByRole("button", { name: "Organisation 3 new" });
    await user.click(group);
    expect(screen.getByRole("link", { name: "University requests 3 new" })).toHaveAttribute("href", "/admin/university-requests");
    expect(screen.getByRole("button", { name: "Organisation" })).toBeInTheDocument();
    closed.unmount();
  });
});
