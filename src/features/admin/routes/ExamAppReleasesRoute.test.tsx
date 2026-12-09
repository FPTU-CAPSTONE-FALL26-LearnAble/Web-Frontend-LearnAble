import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  getDesktopReleases,
  publishDesktopRelease,
  uploadDesktopRelease,
  type DesktopRelease,
} from "@/api/desktopReleases";
import { ApiFailure } from "@/api/client";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";
import { ExamAppReleasesRoute, validateRelease, versionFromFileName } from "./ExamAppReleasesRoute";

vi.mock("@/api/desktopReleases", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/desktopReleases")>()),
  getDesktopReleases: vi.fn(),
  uploadDesktopRelease: vi.fn(async () => null),
  publishDesktopRelease: vi.fn(async () => undefined),
}));

const release = (overrides: Partial<DesktopRelease>): DesktopRelease => ({
  id: "r1",
  version: "0.0.9",
  platform: "Windows",
  releaseNotes: "Pilot build",
  isRequired: false,
  fileName: "LearnAble-0.0.9-portable.exe",
  fileSize: 80 * 1024 * 1024,
  status: "Published",
  published: true,
  publishedAt: "2026-11-01T08:00:00Z",
  uploadedAt: "2026-11-01T07:00:00Z",
  downloadUrl: null,
  checksum: null,
  ...overrides,
});

function view() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={createMemoryRouter([{ path: "/", element: <ExamAppReleasesRoute /> }])} />
    </QueryClientProvider>,
  );
}

beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = () => false;
  HTMLElement.prototype.scrollIntoView = () => {};
});
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getDesktopReleases).mockResolvedValue([
    release({ id: "r2", version: "0.1.0", status: "Draft", published: false, publishedAt: null, uploadedAt: "2026-12-09T10:00:00Z", fileName: "LearnAble-0.1.0-portable.exe" }),
    release({}),
  ]);
});

describe("Exam app releases", { timeout: 30000 }, () => {
  it("reads the version from the file name", () => {
    expect(versionFromFileName("LearnAble-0.1.0-portable.exe")).toBe("0.1.0");
    expect(versionFromFileName("LearnAble-1.2.3-beta.1.exe.zip")).toBe("1.2.3-beta.1");
    expect(versionFromFileName("setup.exe")).toBe("");
  });

  it("asks for a new version number and an installer file", () => {
    const empty = { version: "", releaseNotes: "", isRequired: false, file: null };
    expect(validateRelease(empty, [])).toEqual([
      "Version is required, for example 0.1.0.",
      "Installer file: choose the file to upload.",
    ]);
    expect(
      validateRelease({ ...empty, version: "0.0.9", file: new File(["x"], "notes.pdf") }, [release({})]),
    ).toEqual([
      "Version 0.0.9 is already uploaded. Use a new version number.",
      "Installer file must be an .exe, .msi or .zip file.",
    ]);
    expect(validateRelease({ ...empty, version: "v1", file: new File(["x"], "a.exe") }, [])).toEqual([
      "Version must look like 0.1.0: three numbers separated by dots.",
    ]);
  });

  it("shows the current version, uploads a new one and publishes a draft after confirmation", async () => {
    const user = userEvent.setup();
    const result = view();
    const current = await screen.findByRole("region", { name: "Version people download now" });
    expect(within(current).getByText("0.0.9")).toBeInTheDocument();
    expect(within(current).getByText("LearnAble-0.0.9-portable.exe · 80 MB")).toBeInTheDocument();
    expect(within(current).getByRole("link", { name: "Download version 0.0.9" })).toHaveAttribute(
      "href",
      expect.stringMatching(/\/desktop-releases\/r1\/download$/),
    );
    const table = screen.getByRole("table");
    expect(within(table).getByText("Published · current")).toBeInTheDocument();
    expect(within(table).getByText("Draft")).toBeInTheDocument();
    await expectNoAxeViolations(result.container);

    await user.click(screen.getByRole("button", { name: "Upload new version" }));
    await user.click(screen.getByRole("button", { name: "Upload" }));
    expect(uploadDesktopRelease).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Installer file: choose the file to upload.");

    const file = new File(["installer"], "LearnAble-0.2.0-portable.exe");
    await user.upload(screen.getByLabelText("Installer file (.exe, .msi or .zip)"), file);
    expect(screen.getByLabelText("Version")).toHaveValue("0.2.0");
    await user.type(screen.getByLabelText("Release notes (optional)"), "Faster start");
    await user.click(screen.getByRole("checkbox", { name: /Required update/ }));
    await user.click(screen.getByRole("button", { name: "Upload" }));
    await waitFor(() => expect(uploadDesktopRelease).toHaveBeenCalledTimes(1));
    expect(vi.mocked(uploadDesktopRelease).mock.calls[0][0]).toMatchObject({
      platform: "Windows",
      version: "0.2.0",
      releaseNotes: "Faster start",
      isRequired: true,
      file,
    });

    await user.click(screen.getByRole("button", { name: "Publish version 0.1.0" }));
    expect(publishDesktopRelease).not.toHaveBeenCalled();
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(publishDesktopRelease).toHaveBeenCalledWith("r2"));
  });

  it("keeps the dialog, the chosen file and the server's reason when the upload is refused", async () => {
    const user = userEvent.setup();
    vi.mocked(uploadDesktopRelease).mockRejectedValueOnce(
      new ApiFailure({ kind: "server", status: 400 }, "System administrators cannot modify university business data."),
    );
    view();
    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: "Upload new version" }));
    const file = new File(["installer"], "LearnAble-0.2.0-portable.exe");
    await user.upload(screen.getByLabelText("Installer file (.exe, .msi or .zip)"), file);
    await user.click(screen.getByRole("button", { name: "Upload" }));
    const alert = await within(screen.getByRole("dialog")).findByRole("alert");
    expect(alert).toHaveTextContent(
      "Upload failed: System administrators cannot modify university business data. Nothing was saved",
    );
    expect(screen.getByText(/LearnAble-0\.2\.0-portable\.exe/)).toBeInTheDocument();
    expect(screen.getByLabelText("Version")).toHaveValue("0.2.0");

    await user.click(screen.getByRole("button", { name: "Upload" }));
    await waitFor(() => expect(uploadDesktopRelease).toHaveBeenCalledTimes(2));
    expect(vi.mocked(uploadDesktopRelease).mock.calls[1][0].file).toBe(file);
  });

  it("says when nothing is published yet", async () => {
    vi.mocked(getDesktopReleases).mockResolvedValue([]);
    view();
    expect(await screen.findByText(/Nothing is published yet/)).toBeInTheDocument();
    expect(screen.getByText("No versions uploaded yet")).toBeInTheDocument();
  });
});
