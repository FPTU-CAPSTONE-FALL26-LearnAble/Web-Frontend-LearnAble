import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { AccountPhotoDialog } from "./AccountPhotoDialog";

const api = vi.hoisted(() => ({ getAccountPhoto: vi.fn(), uploadAccountPhoto: vi.fn(), removeAccountPhoto: vi.fn() }));
vi.mock("@/api/accountPhotos", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/accountPhotos")>()), ...api }));

const student = { userId: "stu-1", fullName: "Nguyen Van An", userCode: "SE100001", role: "Student" };
const lecturer = { userId: "lec-1", fullName: "Tran Thi Lan", userCode: "LEC001", role: "Lecturer" };
const renderDialog = (onOpenChange = vi.fn(), person: typeof student = student) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <AccountPhotoDialog person={person} onOpenChange={onOpenChange} />
  </QueryClientProvider>,
);

beforeEach(() => Object.values(api).forEach((mock) => mock.mockReset()));

it("uploads a first photo for a student without one", async () => {
  const user = userEvent.setup();
  api.getAccountPhoto.mockResolvedValue(null);
  api.uploadAccountPhoto.mockResolvedValue({ url: "/p.png", revision: "rev-1" });
  renderDialog();
  expect(await screen.findByText("No photo uploaded")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Save photo" })).toBeDisabled();
  expect(screen.queryByRole("button", { name: "Remove photo" })).not.toBeInTheDocument();
  const file = new File(["png"], "an.png", { type: "image/png" });
  await user.upload(screen.getByLabelText("Upload photo"), file);
  await user.click(screen.getByRole("button", { name: "Save photo" }));
  await waitFor(() => expect(api.uploadAccountPhoto).toHaveBeenCalledWith({ userId: "stu-1", role: "Student" }, file, undefined));
  expect(await screen.findByRole("status")).toHaveTextContent("Photo saved.");
});

it("replaces and removes an existing photo using its revision", async () => {
  const user = userEvent.setup();
  api.getAccountPhoto.mockResolvedValue({ url: "https://cdn.test/an.jpg", revision: "rev-9" });
  api.uploadAccountPhoto.mockResolvedValue({ url: "https://cdn.test/an2.jpg", revision: "rev-10" });
  api.removeAccountPhoto.mockResolvedValue(undefined);
  renderDialog();
  expect(await screen.findByRole("img", { name: "Current photo of Nguyen Van An" })).toHaveAttribute("src", "https://cdn.test/an.jpg");
  const file = new File(["jpg"], "an.jpg", { type: "image/jpeg" });
  await user.upload(screen.getByLabelText("Replace photo"), file);
  await user.click(screen.getByRole("button", { name: "Save photo" }));
  await waitFor(() => expect(api.uploadAccountPhoto).toHaveBeenCalledWith({ userId: "stu-1", role: "Student" }, file, "rev-9"));
  await user.click(await screen.findByRole("button", { name: "Remove photo" }));
  await waitFor(() => expect(api.removeAccountPhoto).toHaveBeenCalledWith({ userId: "stu-1", role: "Student" }, "rev-9"));
});

it("rejects files that are not images with explicit error text", async () => {
  const user = userEvent.setup({ applyAccept: false });
  api.getAccountPhoto.mockResolvedValue(null);
  renderDialog();
  await user.upload(await screen.findByLabelText("Upload photo"), new File(["pdf"], "an.pdf", { type: "application/pdf" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Choose a JPEG, PNG or WebP image.");
  expect(screen.getByRole("button", { name: "Save photo" })).toBeDisabled();
});

it("names the role and passes it on for other accounts", async () => {
  const user = userEvent.setup();
  api.getAccountPhoto.mockResolvedValue(null);
  api.uploadAccountPhoto.mockResolvedValue({ url: "/l.png", revision: "rev-1" });
  renderDialog(vi.fn(), lecturer);
  expect(await screen.findByRole("heading", { name: "Lecturer photo" })).toBeInTheDocument();
  const file = new File(["png"], "lan.png", { type: "image/png" });
  await user.upload(screen.getByLabelText("Upload photo"), file);
  await user.click(screen.getByRole("button", { name: "Save photo" }));
  await waitFor(() => expect(api.uploadAccountPhoto).toHaveBeenCalledWith({ userId: "lec-1", role: "Lecturer" }, file, undefined));
});
