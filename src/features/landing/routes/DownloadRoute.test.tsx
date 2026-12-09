import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiFailure } from "@/api/client";
import { getLatestDesktopRelease, type DesktopRelease } from "@/api/desktopReleases";
import { PublicLayout } from "@/features/landing/components/PublicLayout";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";
import { DownloadRoute, formatFileSize } from "./DownloadRoute";

vi.mock("@/api/desktopReleases", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/desktopReleases")>()),
  getLatestDesktopRelease: vi.fn(),
}));

const latest: DesktopRelease = {
  id: "abc",
  version: "0.1.0",
  platform: "Windows",
  releaseNotes: "First version for the demo.",
  isRequired: true,
  fileName: "LearnAble-0.1.0-portable.exe",
  fileSize: 90_904_895,
  status: "Published",
  published: true,
  publishedAt: "2026-12-09T10:00:00Z",
  uploadedAt: "2026-12-09T09:00:00Z",
  downloadUrl: null,
  checksum: null,
};

function view() {
  const router = createMemoryRouter(
    [{ element: <PublicLayout />, children: [{ path: "/download", element: <DownloadRoute /> }] }],
    { initialEntries: ["/download"] },
  );
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

beforeEach(() => vi.clearAllMocks());

describe("Download page", { timeout: 30000 }, () => {
  it("formats the file size the way download folders do", () => {
    expect(formatFileSize(90_904_895)).toBe("86.7 MB");
    expect(formatFileSize(null)).toBeNull();
    expect(formatFileSize(0)).toBeNull();
  });

  it("offers the published version to anyone, with its details", async () => {
    vi.mocked(getLatestDesktopRelease).mockResolvedValue(latest);
    const result = view();
    const card = await screen.findByRole("region", { name: "LearnAble for Windows" });
    const link = await within(card).findByRole("link", { name: "Download version 0.1.0" });
    expect(link).toHaveAttribute("href", expect.stringMatching(/\/desktop-releases\/abc\/download$/));
    expect(link).toHaveAttribute("download", "LearnAble-0.1.0-portable.exe");
    expect(within(card).getByText("86.7 MB")).toBeInTheDocument();
    expect(within(card).getByText("9 December 2026")).toBeInTheDocument();
    expect(within(card).getByText("This update is required before your next exam.")).toBeInTheDocument();
    expect(within(card).getByText("First version for the demo.")).toBeInTheDocument();
    expect(getLatestDesktopRelease).toHaveBeenCalledWith("Windows");
    expect(document.title).toBe("Download — LearnAble");
    expect(
      within(screen.getByRole("navigation", { name: "Site pages" })).getByRole("link", { name: "Download" }),
    ).toHaveAttribute("aria-current", "page");
    await expectNoAxeViolations(result.container);
  });

  it("says plainly when nothing is published yet", async () => {
    vi.mocked(getLatestDesktopRelease).mockResolvedValue(null);
    view();
    expect(await screen.findByText(/The exam app is not available yet/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Download version/ })).not.toBeInTheDocument();
  });

  it("explains a failure in words and lets the visitor try again", async () => {
    const user = userEvent.setup();
    vi.mocked(getLatestDesktopRelease).mockRejectedValueOnce(new ApiFailure({ kind: "unauthorized" }));
    vi.mocked(getLatestDesktopRelease).mockResolvedValueOnce(latest);
    view();
    expect(await screen.findByRole("alert")).toHaveTextContent("The download could not be loaded right now.");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: "Download version 0.1.0" })).toBeInTheDocument();
  });
});
