import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiFailure } from "@/api/client";
import { useAuthStore } from "@/features/auth/store/authStore";

// Typing into dialogs is slow when the whole suite runs in parallel.
vi.setConfig({ testTimeout: 30000 });

const api = vi.hoisted(() => ({
  activateUser: vi.fn(),
  changeUserRole: vi.fn(),
  deactivateUser: vi.fn(),
  getAdminUsers: vi.fn(),
  getCurriculums: vi.fn(),
  getDepartments: vi.fn(),
  getMajors: vi.fn(),
  getUniversityLookup: vi.fn(),
  resetUserPassword: vi.fn(),
}));
vi.mock("@/api/admin", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/admin")>()), ...api }));
const photoApi = vi.hoisted(() => ({ getAccountPhoto: vi.fn(), uploadAccountPhoto: vi.fn(), removeAccountPhoto: vi.fn() }));
const toast = vi.hoisted(() => vi.fn());
vi.mock("@/shared/ui/primitives/toast", () => ({ toast }));
vi.mock("@/api/accountPhotos", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/accountPhotos")>()), ...photoApi }));

import { UsersRoute } from "./UsersRoute";

const page = (items: unknown[]) => ({ items, pageNumber: 1, pageSize: 10, totalCount: items.length, totalPages: 1, hasPreviousPage: false, hasNextPage: false });
const account = (userId: string, fullName: string, role: string, status = "Active", universityId = "uni-1") => ({
  userId,
  revision: `${userId}-rev`,
  universityId,
  userCode: userId.toUpperCase(),
  email: `${userId}@fpt.edu.vn`,
  fullName,
  phone: null,
  dateOfBirth: null,
  gender: null,
  role,
  status,
  createdAt: "2026-01-06T00:00:00Z",
  updatedAt: "2026-01-06T00:00:00Z",
});
const accounts = [
  account("u1", "Student One", "Student"),
  account("u2", "Student Two", "Student", "Inactive"),
  account("u3", "Lecturer Three", "Lecturer"),
  account("u4", "Admin Four", "Admin"),
  account("u5", "Staff Five", "Staff"),
  account("u6", "Other University Student", "Student", "Active", "uni-2"),
];

function renderAs(role: "Staff" | "Admin", id = "viewer-1") {
  useAuthStore.setState({ user: { id, fullName: "Viewer", email: "viewer@fpt.edu.vn", role, universityId: "uni-1" } });
  const router = createMemoryRouter([{ path: "/", element: <UsersRoute /> }], { initialEntries: ["/"] });
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}
const rowOf = async (name: string) => (await screen.findByText(name)).closest("tr") as HTMLElement;
const names = (row: HTMLElement) => within(row).queryAllByRole("button").map((button) => button.textContent);

beforeAll(() => {
  // Radix Select needs these pointer APIs, which jsdom does not implement.
  HTMLElement.prototype.hasPointerCapture = () => false;
  HTMLElement.prototype.setPointerCapture = () => {};
  HTMLElement.prototype.releasePointerCapture = () => {};
  HTMLElement.prototype.scrollIntoView = () => {};
});

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  api.getAdminUsers.mockResolvedValue(page(accounts));
  api.getUniversityLookup.mockResolvedValue(page([{ universityId: "uni-1", code: "FPTU", name: "FPT University" }]));
  api.getDepartments.mockResolvedValue(page([]));
  api.getMajors.mockResolvedValue(page([]));
  api.getCurriculums.mockResolvedValue(page([]));
  Object.values(photoApi).forEach((mock) => mock.mockReset());
  photoApi.getAccountPhoto.mockResolvedValue(null);
  photoApi.uploadAccountPhoto.mockResolvedValue({ url: "https://cdn.example.com/new.jpg", revision: "r2" });
  [api.activateUser, api.changeUserRole, api.deactivateUser, api.resetUserPassword].forEach((mock) => mock.mockResolvedValue(undefined));
});

describe("Account actions on the Users screen", () => {
  it("does not show another university's accounts to Staff", async () => {
    renderAs("Staff");
    expect(await screen.findByText("Student One")).toBeInTheDocument();
    expect(screen.queryByText("Other University Student")).not.toBeInTheDocument();
    expect(api.getAdminUsers).toHaveBeenCalledWith(
      expect.objectContaining({ UniversityId: "uni-1" }),
    );
  });

  it("offers Reactivate only on inactive accounts a Staff member may manage", async () => {
    renderAs("Staff");
    expect(names(await rowOf("Student Two"))).toContain("Reactivate");
    expect(names(await rowOf("Student One"))).not.toContain("Reactivate");
    expect(names(await rowOf("Lecturer Three"))).not.toContain("Reactivate");
  });

  it("reactivates an account after confirmation, sending its revision", async () => {
    const user = userEvent.setup();
    renderAs("Staff");
    await user.click(within(await rowOf("Student Two")).getByRole("button", { name: "Reactivate" }));
    const dialog = screen.getByRole("alertdialog");
    expect(dialog).toHaveTextContent("Reactivate account?");
    expect(api.activateUser).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Reactivate" }));
    await waitFor(() => expect(api.activateUser).toHaveBeenCalledWith("u2", "u2-rev"));
  });

  it("says deactivation can be undone now that reactivation exists", async () => {
    const user = userEvent.setup();
    renderAs("Staff");
    await user.click(within(await rowOf("Student One")).getByRole("button", { name: "Deactivate" }));
    expect(screen.getByRole("alertdialog")).toHaveTextContent(/reactivate the account later/);
  });

  it("hides every sensitive action on Admin and Staff accounts from a Staff member", async () => {
    renderAs("Staff");
    for (const name of ["Admin Four", "Staff Five"]) {
      const labels = names(await rowOf(name));
      expect(labels).not.toContain("Reset password");
      expect(labels).not.toContain("Change role");
      expect(labels).not.toContain("Reactivate");
    }
    expect(names(await rowOf("Student One"))).toEqual(expect.arrayContaining(["Reset password", "Change role"]));
  });

  it("does not let an account reset its own password or change its own role", async () => {
    renderAs("Staff", "u1");
    const own = names(await rowOf("Student One"));
    expect(own).not.toContain("Reset password");
    expect(own).not.toContain("Change role");
    expect(names(await rowOf("Lecturer Three"))).toEqual(expect.arrayContaining(["Reset password", "Change role"]));
  });

  it("resets a password with only a reason, and says the new one is emailed", async () => {
    const user = userEvent.setup();
    renderAs("Staff");
    await user.click(within(await rowOf("Student One")).getByRole("button", { name: "Reset password" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent(/creates a new password for Student One and sends it to their email address/);
    expect(within(dialog).queryByLabelText(/password/i)).not.toBeInTheDocument();
    await user.type(within(dialog).getByLabelText("Reason"), "Locked out before the exam");
    await user.click(within(dialog).getByRole("button", { name: "Reset password" }));
    await waitFor(() => expect(api.resetUserPassword).toHaveBeenCalledTimes(1));
    expect(api.resetUserPassword).toHaveBeenCalledWith("u1", { reason: "Locked out before the exam" }, "u1-rev");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("asks for a reason before calling the API", async () => {
    const user = userEvent.setup();
    renderAs("Staff");
    await user.click(within(await rowOf("Student One")).getByRole("button", { name: "Reset password" }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Reset password" }));
    expect(await within(dialog).findByText("Give a reason for this change.")).toBeInTheDocument();
    expect(api.resetUserPassword).not.toHaveBeenCalled();
  });

  it("refuses a reason longer than 500 characters", async () => {
    const user = userEvent.setup();
    renderAs("Staff");
    await user.click(within(await rowOf("Student One")).getByRole("button", { name: "Reset password" }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByLabelText("Reason"));
    await user.paste("x".repeat(501));
    await user.click(within(dialog).getByRole("button", { name: "Reset password" }));
    expect(await within(dialog).findByText("The reason must be 500 characters or fewer.")).toBeInTheDocument();
    expect(api.resetUserPassword).not.toHaveBeenCalled();
  });

  it("keeps the dialog open and shows the reason when the Backend rejects the reset", async () => {
    api.resetUserPassword.mockRejectedValue(new ApiFailure({ kind: "server", status: 400 }, "The email could not be sent."));
    const user = userEvent.setup();
    renderAs("Staff");
    await user.click(within(await rowOf("Student One")).getByRole("button", { name: "Reset password" }));
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText("Reason"), "Forgot it");
    await user.click(within(dialog).getByRole("button", { name: "Reset password" }));
    expect(await within(dialog).findByText(/The email could not be sent\./)).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("changes a role to another managed role with a reason", async () => {
    const user = userEvent.setup();
    renderAs("Staff");
    await user.click(within(await rowOf("Student One")).getByRole("button", { name: "Change role" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent(/currently Student/);
    await user.click(within(dialog).getByRole("combobox", { name: "New role" }));
    expect(screen.queryByRole("option", { name: "Student" })).not.toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Admin" })).not.toBeInTheDocument();
    await user.click(await screen.findByRole("option", { name: "Examiner" }));
    await user.type(within(dialog).getByLabelText("Reason"), "Moved to exam operations");
    await user.click(within(dialog).getByRole("button", { name: "Change role" }));
    await waitFor(() => expect(api.changeUserRole).toHaveBeenCalledTimes(1));
    expect(api.changeUserRole).toHaveBeenCalledWith("u1", { role: "Examiner", reason: "Moved to exam operations" }, "u1-rev");
  });

  it("requires a reason to change a role", async () => {
    const user = userEvent.setup();
    renderAs("Staff");
    await user.click(within(await rowOf("Student One")).getByRole("button", { name: "Change role" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Change role" }));
    expect(await screen.findByText("Give a reason for this change.")).toBeInTheDocument();
    expect(api.changeUserRole).not.toHaveBeenCalled();
  });

  it("lists only Staff accounts for an Admin, with password reset but no role change", async () => {
    renderAs("Admin");
    const labels = names(await rowOf("Staff Five"));
    expect(labels).toEqual(expect.arrayContaining(["Edit", "Photo", "Deactivate", "Reset password"]));
    expect(labels).not.toContain("Change role");
    for (const name of ["Student One", "Lecturer Three", "Admin Four"]) {
      expect(screen.queryByText(name)).not.toBeInTheDocument();
    }
    expect(api.getAdminUsers).toHaveBeenCalledWith(expect.objectContaining({ Role: "Staff" }));
  });

  it("offers Staff a photo action on students, lecturers, examiners and Staff, but not on an Admin", async () => {
    renderAs("Staff");
    expect(within(await rowOf("Student One")).getByRole("button", { name: "Photo for Student One" })).toBeInTheDocument();
    expect(within(await rowOf("Lecturer Three")).getByRole("button", { name: "Photo for Lecturer Three" })).toBeInTheDocument();
    // A Staff account cannot be edited by Staff, but its photo can be changed.
    const staffRow = await rowOf("Staff Five");
    expect(within(staffRow).getByRole("button", { name: "Edit" })).toBeDisabled();
    expect(within(staffRow).getByRole("button", { name: "Photo for Staff Five" })).toBeEnabled();
    expect(names(await rowOf("Admin Four"))).not.toContain("Photo");
  });

  it("changes the photo inside Edit, saved by its own button and with the account's role", async () => {
    const user = userEvent.setup();
    renderAs("Staff");
    await user.click(within(await rowOf("Lecturer Three")).getByRole("button", { name: "Edit" }));
    const dialog = screen.getByRole("dialog");
    const section = within(dialog).getByRole("region", { name: "Photo" });
    expect(await within(section).findByText("No photo uploaded")).toBeInTheDocument();
    expect(photoApi.getAccountPhoto).toHaveBeenCalledWith({ userId: "u3", role: "Lecturer" });

    const file = new File(["x"], "face.png", { type: "image/png" });
    await user.upload(within(section).getByLabelText("Upload photo"), file);
    await user.click(within(section).getByRole("button", { name: "Save photo" }));
    await waitFor(() => expect(photoApi.uploadAccountPhoto).toHaveBeenCalledWith({ userId: "u3", role: "Lecturer" }, file, undefined));
    expect(await within(section).findByText("Photo saved.")).toBeInTheDocument();
    // Saving the photo does not submit or close the account form.
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("shows no photo section while creating an account: there is no account to attach it to yet", async () => {
    const user = userEvent.setup();
    renderAs("Staff");
    await screen.findByText("Student One");
    await user.click(screen.getByRole("button", { name: /New (user|account)|Create (user|account)/i }));
    expect(within(screen.getByRole("dialog")).queryByRole("region", { name: /photo/i })).not.toBeInTheDocument();
  });

  it("explains that the Backend decides about linked profiles", async () => {
    const user = userEvent.setup();
    renderAs("Staff");
    await user.click(within(await rowOf("Student One")).getByRole("button", { name: "Change role" }));
    expect(screen.getByRole("dialog")).toHaveTextContent(/Backend applies its own rules for any linked student or lecturer profile/);
  });

  it("deactivates and reactivates several selected accounts, one request each", async () => {
    const user = userEvent.setup();
    renderAs("Staff");
    await screen.findByText("Student One");
    // Staff cannot select Admin or Staff accounts.
    expect(screen.queryByRole("checkbox", { name: "Select Admin Four" })).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: "Select Staff Five" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "Select all accounts on this page" }));
    const bar = screen.getByRole("region", { name: "Selected accounts" });
    expect(within(bar).getByRole("status")).toHaveTextContent("3 accounts selected");
    await user.click(within(bar).getByRole("button", { name: "Deactivate 2" }));
    const dialog = screen.getByRole("alertdialog");
    expect(dialog).toHaveTextContent("Deactivate 2 accounts?");
    expect(dialog).toHaveTextContent("Student One, Lecturer Three");
    expect(api.deactivateUser).not.toHaveBeenCalled();
    api.deactivateUser.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("Account is in an active exam."));
    await user.click(within(dialog).getByRole("button", { name: "Deactivate" }));
    await waitFor(() => expect(api.deactivateUser.mock.calls).toEqual([["u1"], ["u3"]]));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "1 of 2 accounts deactivated", variant: "error" })));
    // The account that could not be changed stays selected, with the inactive one.
    expect(within(screen.getByRole("region", { name: "Selected accounts" })).getByRole("status")).toHaveTextContent("2 accounts selected");
    await user.click(screen.getByRole("button", { name: "Reactivate 1" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Reactivate" }));
    await waitFor(() => expect(api.activateUser).toHaveBeenCalledWith("u2", "u2-rev"));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "1 account reactivated", variant: "success" })));
  });
});
