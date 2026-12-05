import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/features/auth/store/authStore";

vi.setConfig({ testTimeout: 30000 });

const api = vi.hoisted(() => ({
  getAdminExamTypes: vi.fn(),
  createExamType: vi.fn(),
  updateExamType: vi.fn(),
  deleteExamType: vi.fn(),
}));
vi.mock("@/api/admin", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/admin")>()), ...api }));

import { ExamTypesRoute } from "./ExamTypesRoute";

const midterm = { examTypeId: "t1", code: "MIDTERM", name: "Midterm", description: "Mid-semester exam", isActive: true };
const practical = { examTypeId: "t2", code: "PRACTICAL", name: "Practical", description: "", isActive: false };

function renderRoute() {
  useAuthStore.setState({ user: { id: "staff-1", fullName: "Staff One", email: "staff@fpt.edu.vn", role: "Staff", universityId: "uni-1" } });
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <ExamTypesRoute />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = () => false;
  HTMLElement.prototype.setPointerCapture = () => {};
  HTMLElement.prototype.releasePointerCapture = () => {};
  HTMLElement.prototype.scrollIntoView = () => {};
});

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  api.getAdminExamTypes.mockResolvedValue([midterm, practical]);
  api.createExamType.mockResolvedValue(undefined);
  api.updateExamType.mockResolvedValue(undefined);
  api.deleteExamType.mockResolvedValue(undefined);
});

const rowFor = async (code: string) => (await screen.findByText(code)).closest("tr") as HTMLElement;

describe("Staff exam types", () => {
  it("lists active and inactive exam types with a text status", async () => {
    renderRoute();
    expect(within(await rowFor("MIDTERM")).getByText("Active")).toBeInTheDocument();
    expect(within(await rowFor("PRACTICAL")).getByText("Inactive")).toBeInTheDocument();
    expect(within(await rowFor("PRACTICAL")).getByText("No description")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Exam Types" })).toBeInTheDocument();
  });

  it("shows labelled errors and does not save an invalid exam type", async () => {
    const user = userEvent.setup();
    renderRoute();
    await rowFor("MIDTERM");
    await user.click(screen.getByRole("button", { name: "New exam type" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Code"), "midterm");
    await user.click(within(dialog).getByRole("button", { name: "Create exam type" }));
    const alert = within(dialog).getByRole("alert");
    expect(alert).toHaveTextContent("Another exam type already uses this code.");
    expect(alert).toHaveTextContent("Name is required.");
    expect(within(dialog).getByLabelText("Name")).toHaveAttribute("aria-invalid", "true");
    expect(api.createExamType).not.toHaveBeenCalled();
  });

  it("creates an exam type from the keyboard alone", async () => {
    const user = userEvent.setup();
    renderRoute();
    await rowFor("MIDTERM");
    screen.getByRole("button", { name: "New exam type" }).focus();
    await user.keyboard("{Enter}");
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Code"), " FINAL ");
    await user.type(within(dialog).getByLabelText("Name"), "Final exam");
    within(dialog).getByRole("checkbox", { name: "Active" }).focus();
    await user.keyboard(" ");
    await user.type(within(dialog).getByLabelText("Name"), "{Enter}");
    await waitFor(() =>
      expect(api.createExamType).toHaveBeenCalledWith({ code: "FINAL", name: "Final exam", description: null, isActive: false }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("edits an exam type and keeps its other fields", async () => {
    const user = userEvent.setup();
    renderRoute();
    await user.click(within(await rowFor("MIDTERM")).getByRole("button", { name: "Edit MIDTERM" }));
    const dialog = await screen.findByRole("dialog");
    const name = within(dialog).getByLabelText("Name");
    await user.clear(name);
    await user.type(name, "Midterm exam");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await waitFor(() =>
      expect(api.updateExamType).toHaveBeenCalledWith("t1", { code: "MIDTERM", name: "Midterm exam", description: "Mid-semester exam", isActive: true }),
    );
  });

  it("disables and re-enables after confirmation", async () => {
    const user = userEvent.setup();
    renderRoute();
    await user.click(within(await rowFor("MIDTERM")).getByRole("button", { name: "Disable MIDTERM" }));
    const confirm = await screen.findByRole("alertdialog");
    expect(confirm).toHaveTextContent("Disable exam type?");
    await user.click(within(confirm).getByRole("button", { name: "Disable" }));
    await waitFor(() => expect(api.updateExamType).toHaveBeenCalledWith("t1", { code: "MIDTERM", name: "Midterm", description: "Mid-semester exam", isActive: false }));

    await user.click(within(await rowFor("PRACTICAL")).getByRole("button", { name: "Enable PRACTICAL" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Enable" }));
    await waitFor(() => expect(api.updateExamType).toHaveBeenCalledWith("t2", { code: "PRACTICAL", name: "Practical", description: null, isActive: true }));
  });

  it("deletes only after confirmation", async () => {
    const user = userEvent.setup();
    renderRoute();
    await user.click(within(await rowFor("PRACTICAL")).getByRole("button", { name: "Delete PRACTICAL" }));
    const confirm = await screen.findByRole("alertdialog");
    await user.click(within(confirm).getByRole("button", { name: "Cancel" }));
    expect(api.deleteExamType).not.toHaveBeenCalled();
    await user.click(within(await rowFor("PRACTICAL")).getByRole("button", { name: "Delete PRACTICAL" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(api.deleteExamType).toHaveBeenCalledWith("t2"));
  });

  it("filters by status and search", async () => {
    const user = userEvent.setup();
    renderRoute();
    await rowFor("MIDTERM");
    await user.type(screen.getByLabelText("Search exam types"), "pract");
    await user.click(screen.getByRole("button", { name: /^Search$/ }));
    expect(screen.queryByText("MIDTERM")).not.toBeInTheDocument();
    expect(screen.getByText("PRACTICAL")).toBeInTheDocument();
  });
});
