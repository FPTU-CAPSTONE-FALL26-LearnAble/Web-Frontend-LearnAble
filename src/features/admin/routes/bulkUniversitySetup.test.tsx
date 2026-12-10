import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router";
import { createUniversity, createUser, getUniversities, setUniversityActive, type University } from "@/api/admin";
import {
  composeRequestMessage,
  getContactRequests,
  updateContactRequest,
  type ContactRequest,
} from "@/api/universityContact";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";
import { canSetUpInBulk, draftErrors, draftFor } from "../bulkUniversitySetup";
import { UniversityRequestsRoute } from "./UniversityRequestsRoute";

vi.mock("@/api/universityContact", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/universityContact")>();
  return { ...actual, getContactRequests: vi.fn(), updateContactRequest: vi.fn() };
});
vi.mock("@/api/admin", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/admin")>();
  return {
    ...actual,
    getUniversities: vi.fn(),
    setUniversityActive: vi.fn(async () => undefined),
    createUniversity: vi.fn(),
    createUser: vi.fn(async () => undefined),
  };
});

const request = (
  id: string,
  name: string,
  code: string,
  status: ContactRequest["status"] = "New",
  adminNote: string | null = null,
): ContactRequest => ({
  requestId: id,
  universityName: name,
  contactName: `Contact of ${code || name}`,
  contactEmail: `office@${(code || "unknown").toLowerCase()}.edu.vn`,
  contactPhone: "0987654321",
  message: composeRequestMessage({
    universityCode: code,
    address: "12 Nguyễn Văn Bảo",
    website: "",
    contactPosition: "",
    expectedStudents: "",
    subjects: "",
    consent: true,
    notes: "",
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
const alpha = request("r-1", "Alpha University", "ALPHA");
const beta = request("r-2", "Beta University", "BETA", "InProgress");
const closed = request("r-3", "Closed University", "CLOSED", "Closed", "Rejected: Spam.");
const linked = request("r-4", "Linked University", "LINK", "Contacted", "University: 0b9e8d7c-6b5a-4f3e-8d2c-1b0a9f8e7d6c (LINK)");

function view() {
  const router = createMemoryRouter([{ path: "/admin/university-requests", element: <UniversityRequestsRoute /> }], {
    initialEntries: ["/admin/university-requests"],
  });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

/** Universities the fake server holds: `createUniversity` adds to it, `getUniversities` searches it. */
let stored: University[] = [];

beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = () => false;
  HTMLElement.prototype.setPointerCapture = () => {};
  HTMLElement.prototype.releasePointerCapture = () => {};
  HTMLElement.prototype.scrollIntoView = () => {};
});
beforeEach(() => {
  vi.clearAllMocks();
  stored = [];
  vi.mocked(getContactRequests).mockResolvedValue(page([alpha, beta, closed, linked]));
  vi.mocked(updateContactRequest).mockImplementation(async (row, body) => ({ ...row, ...body, revision: "22222222-2222-3333-4444-555555555555" }));
  vi.mocked(createUniversity).mockImplementation(async (body) => {
    stored.push({ universityId: `u-${body.code}`, code: body.code, name: body.name, status: "Inactive" } as University);
    return undefined as never;
  });
  vi.mocked(getUniversities).mockImplementation(async (filters) => {
    const term = String(filters?.SearchTerm ?? "").toLowerCase();
    return page(stored.filter((university) => university.code.toLowerCase().includes(term))) as never;
  });
});

describe("Bulk university setup rules", () => {
  it("takes new, in-review and approved-but-not-created requests only", () => {
    expect([alpha, beta, closed, linked, request("r-5", "Approved", "APP", "Contacted")].map(canSetUpInBulk)).toEqual([
      true,
      true,
      false,
      false,
      true,
    ]);
  });

  it("prefills from the request and finds what is missing or repeated", () => {
    expect(draftFor(alpha)).toEqual({
      requestId: "r-1",
      code: "ALPHA",
      name: "Alpha University",
      staffName: "Contact of ALPHA",
      staffEmail: "office@alpha.edu.vn",
    });
    const drafts = [draftFor(alpha), { ...draftFor(beta), code: "alpha", staffEmail: "nope" }, { ...draftFor(closed), code: "" }];
    expect(draftErrors(drafts)).toEqual({
      "r-1": ["Another selected request uses the code ALPHA."],
      "r-2": ["Another selected request uses the code alpha.", "Staff email must be a valid address."],
      "r-3": ["University code is required."],
    });
  });
});

describe("Approve and set up selected requests", { timeout: 30000 }, () => {
  it("only lets requests that can be set up be ticked", async () => {
    view();
    expect(await screen.findByRole("checkbox", { name: "Select request from Alpha University" })).toBeEnabled();
    expect(screen.getByRole("checkbox", { name: /Request from Closed University cannot be selected/ })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: /Request from Linked University cannot be selected/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Approve and set up selected (0)" })).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox", { name: "Select every request on this page that can be set up" }));
    expect(screen.getByRole("button", { name: "Approve and set up selected (2)" })).toBeEnabled();
  });

  it("stops on a missing code before creating anything", async () => {
    vi.mocked(getContactRequests).mockResolvedValue(page([alpha, request("r-9", "No Code University", "")]));
    view();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Select every request on this page that can be set up" }));
    await userEvent.click(screen.getByRole("button", { name: "Approve and set up selected (2)" }));
    const dialog = await screen.findByRole("dialog", { name: "Approve and set up 2 requests" });
    await expectNoAxeViolations(dialog);
    await userEvent.click(within(dialog).getByRole("button", { name: "Approve and set up 2" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Fix the marked requests");
    expect(within(dialog).getByText("University code is required.")).toBeInTheDocument();
    expect(updateContactRequest).not.toHaveBeenCalled();
    expect(createUniversity).not.toHaveBeenCalled();
  });

  it("approves each request, creates its inactive university and Staff account, and reports the outcome", async () => {
    // BETA is already taken, so that request is left untouched.
    stored = [{ universityId: "u-old", code: "BETA", name: "Existing Beta", status: "Active" } as University];
    view();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Select every request on this page that can be set up" }));
    await userEvent.click(screen.getByRole("button", { name: "Approve and set up selected (2)" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Approve and set up 2" }));

    const results = await screen.findByRole("dialog", { name: "Setup results" });
    expect(within(results).getByRole("status")).toHaveTextContent("1 set up, 1 not completed.");
    expect(within(results).getByText("Alpha University — Set up")).toBeInTheDocument();
    expect(within(results).getByText("Beta University — Not completed")).toBeInTheDocument();
    expect(within(results).getByText(/A university with the code BETA already exists.*Nothing was changed/)).toBeInTheDocument();

    expect(updateContactRequest).toHaveBeenCalledTimes(2);
    expect(vi.mocked(updateContactRequest).mock.calls[0][1]).toEqual({ status: "Contacted", adminNote: null });
    expect(vi.mocked(updateContactRequest).mock.calls[1][1]).toEqual({ status: "Contacted", adminNote: "University: u-ALPHA (ALPHA)" });
    expect(createUniversity).toHaveBeenCalledTimes(1);
    expect(createUniversity).toHaveBeenCalledWith(expect.objectContaining({ code: "ALPHA", name: "Alpha University" }));
    // The Backend creates accounts only for an active university, so it is opened before its Staff account.
    expect(setUniversityActive).toHaveBeenCalledWith("u-ALPHA", true);
    expect(vi.mocked(setUniversityActive).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(createUser).mock.invocationCallOrder[0]);
    expect(createUser).toHaveBeenCalledTimes(1);
    const staff = vi.mocked(createUser).mock.calls[0][0];
    expect(staff).toMatchObject({
      universityId: "u-ALPHA",
      fullName: "Contact of ALPHA",
      email: "office@alpha.edu.vn",
      userCode: "ALPHA-STAFF1",
      role: "Staff",
    });
    expect(staff.password!.length).toBeGreaterThanOrEqual(8);
    expect(within(results).getByText(staff.password!)).toBeInTheDocument();
    expect(within(results).getByRole("button", { name: "Download sign-in details (Excel)" })).toBeInTheDocument();

    await userEvent.click(within(results).getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approve and set up selected (0)" })).toBeDisabled();
  });

  it("says how far a request got when a later step fails", async () => {
    vi.mocked(createUser).mockRejectedValueOnce(new Error("Email already in use."));
    vi.mocked(getContactRequests).mockResolvedValue(page([alpha]));
    view();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Select request from Alpha University" }));
    await userEvent.click(screen.getByRole("button", { name: "Approve and set up selected (1)" }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Approve and set up 1" }));
    const results = await screen.findByRole("dialog", { name: "Setup results" });
    expect(within(results).getByText(/Approved and the university was created\. Create its Staff account/)).toBeInTheDocument();
    expect(within(results).queryByRole("button", { name: "Download sign-in details (Excel)" })).not.toBeInTheDocument();
  });
});
