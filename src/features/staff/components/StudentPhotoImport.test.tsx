import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { zipSync } from "fflate";
import { beforeEach, expect, it, vi } from "vitest";
import { ApiFailure } from "@/api/client";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";
import { StudentPhotoImport } from "./StudentPhotoImport";

const photos = vi.hoisted(() => ({ getAccountPhoto: vi.fn(), uploadAccountPhoto: vi.fn() }));
vi.mock("@/api/accountPhotos", async (original) => ({ ...(await original<typeof import("@/api/accountPhotos")>()), ...photos }));
const admin = vi.hoisted(() => ({ getAllStudentUsers: vi.fn() }));
vi.mock("@/api/admin", async (original) => ({ ...(await original<typeof import("@/api/admin")>()), ...admin }));

const zip = (names: string[]) =>
  new File([zipSync(Object.fromEntries(names.map((name) => [name, new Uint8Array(4)])), { level: 0 }) as BlobPart], "photos.zip", { type: "application/zip" });
const view = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <StudentPhotoImport />
  </QueryClientProvider>,
);
const resultOf = (fileName: string) => within(screen.getByRole("row", { name: new RegExp(fileName) })).getAllByRole("cell")[1];

beforeEach(() => {
  [...Object.values(photos), ...Object.values(admin)].forEach((mock) => mock.mockReset());
  admin.getAllStudentUsers.mockResolvedValue({ items: [
    { userId: "u1", userCode: "SE1184", fullName: "Nguyen Van Muoi" },
    { userId: "u2", userCode: "SE1214", fullName: "Great Alexander" },
    { userId: "u3", userCode: "SE1237", fullName: "Pasan Nguyen" },
  ] });
});

it("shows which student each photo belongs to before anything is uploaded", async () => {
  const user = userEvent.setup();
  const result = view();
  expect(screen.getByRole("button", { name: "Check photos" })).toBeDisabled();
  await user.upload(screen.getByLabelText("Photos ZIP"), zip(["SE1184.png", "SE9999.png"]));
  await user.click(screen.getByRole("button", { name: "Check photos" }));
  expect(await screen.findByRole("status")).toHaveTextContent("1 of 2 photos match a student. 1 file will be skipped");
  expect(screen.getByRole("row", { name: /SE1184\.png/ })).toHaveTextContent("SE1184 · Nguyen Van Muoi");
  expect(resultOf("SE1184.png")).toHaveTextContent("Ready to upload");
  expect(resultOf("SE9999.png")).toHaveTextContent("Skipped: No student has this code.");
  expect(screen.getByRole("button", { name: "Upload 1 photo" })).toBeEnabled();
  expect(photos.uploadAccountPhoto).not.toHaveBeenCalled();
  await expectNoAxeViolations(result.container);
});

it("adds, replaces and reports a failed photo one by one", async () => {
  const user = userEvent.setup();
  photos.getAccountPhoto.mockImplementation(async ({ userId }: { userId: string }) => (userId === "u2" ? { url: "/old.png", revision: "rev-7" } : null));
  photos.uploadAccountPhoto.mockImplementation(async ({ userId }: { userId: string }) => {
    if (userId === "u3") throw new ApiFailure({ kind: "network" }, "The image could not be read.");
    return { url: "/new.png", revision: "rev-8" };
  });
  view();
  await user.upload(screen.getByLabelText("Photos ZIP"), zip(["SE1184.png", "SE1214.jpg", "SE1237.png"]));
  await user.click(screen.getByRole("button", { name: "Check photos" }));
  await user.click(await screen.findByRole("button", { name: "Upload 3 photos" }));
  expect(await screen.findByText("Finished: 1 added, 1 replaced, 1 not uploaded.")).toBeInTheDocument();
  expect(photos.uploadAccountPhoto).toHaveBeenCalledWith({ userId: "u1", role: "Student" }, expect.objectContaining({ name: "SE1184.png" }), undefined);
  expect(photos.uploadAccountPhoto).toHaveBeenCalledWith({ userId: "u2", role: "Student" }, expect.objectContaining({ name: "SE1214.jpg" }), "rev-7");
  expect(resultOf("SE1184.png")).toHaveTextContent("Photo added");
  expect(resultOf("SE1214.jpg")).toHaveTextContent("Photo replaced");
  expect(resultOf("SE1237.png")).toHaveTextContent("Not uploaded: The image could not be read.");
  // The same batch is not sent twice by a second click.
  expect(screen.getByRole("button", { name: "Upload 3 photos" })).toBeDisabled();
});

it("explains a file that is not a ZIP of photos", async () => {
  const user = userEvent.setup({ applyAccept: false });
  view();
  await user.upload(screen.getByLabelText("Photos ZIP"), new File(["x"], "photos.rar"));
  await user.click(screen.getByRole("button", { name: "Check photos" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Choose a .zip file.");
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
});
