import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiFailure } from "@/api/client";
import {
  currentDesktopRelease,
  desktopReleaseDownloadUrl,
  getDesktopReleases,
  getLatestDesktopRelease,
  publishDesktopRelease,
  uploadDesktopRelease,
} from "./desktopReleases";

const client = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/client")>();
  return { ...actual, request: client.request };
});

const envelope = (data: unknown) => ({ success: true, message: null, errors: null, data });

const older = {
  id: "11111111-1111-1111-1111-111111111111",
  version: "0.0.9",
  platform: "Windows",
  releaseNotes: "  ",
  isRequired: false,
  fileName: "LearnAble-0.0.9-portable.exe",
  fileSize: 80_000_000,
  isPublished: true,
  publishedAt: "2026-11-01T08:00:00Z",
  createdAt: "2026-11-01T07:00:00Z",
};
const newer = {
  releaseId: "22222222-2222-2222-2222-222222222222",
  version: "0.1.0",
  status: "Draft",
  originalFileName: "LearnAble-0.1.0-portable.exe",
  fileSizeBytes: 90_904_895,
  uploadedAt: "2026-12-09T10:00:00Z",
};

/** The real client parses the answer with the schema it is given; so does this stand-in. */
const answer = (body: unknown) =>
  client.request.mockImplementationOnce((_path: string, schema: { parse: (value: unknown) => unknown }) =>
    Promise.resolve(schema.parse(body)),
  );

beforeEach(() => client.request.mockReset());

describe("desktop releases API", () => {
  it("lists releases newest first and reads the alternative field names", async () => {
    answer(envelope([older, newer]));
    const rows = await getDesktopReleases();
    expect(client.request).toHaveBeenCalledWith("/admin/desktop-releases", expect.anything());
    expect(rows.map((row) => row.version)).toEqual(["0.1.0", "0.0.9"]);
    expect(rows[0]).toMatchObject({
      id: newer.releaseId,
      platform: "Windows",
      fileName: "LearnAble-0.1.0-portable.exe",
      fileSize: 90_904_895,
      status: "Draft",
      published: false,
      uploadedAt: newer.uploadedAt,
    });
    expect(rows[1]).toMatchObject({ releaseNotes: null, status: "Published", published: true });
  });

  it("accepts a page of releases", async () => {
    answer(envelope({ items: [older], totalCount: 1 }));
    await expect(getDesktopReleases()).resolves.toHaveLength(1);
  });

  it("treats success: false as a failure with the server's message", async () => {
    answer({ success: false, message: "Not allowed", data: null });
    await expect(getDesktopReleases()).rejects.toMatchObject({ serverMessage: "Not allowed" });
  });

  it("uploads the file and fields as multipart with the backend's names", async () => {
    answer(envelope({ ...newer }));
    const file = new File(["exe"], "LearnAble-0.1.0-portable.exe");
    const saved = await uploadDesktopRelease({
      platform: "Windows",
      version: " 0.1.0 ",
      releaseNotes: "First demo build",
      isRequired: true,
      file,
    });
    const [path, , init] = client.request.mock.calls[0];
    expect(path).toBe("/admin/desktop-releases");
    expect(init.method).toBe("POST");
    const body = init.body as FormData;
    expect(body.get("Platform")).toBe("Windows");
    expect(body.get("Version")).toBe("0.1.0");
    expect(body.get("ReleaseNotes")).toBe("First demo build");
    expect(body.get("IsRequired")).toBe("true");
    expect((body.get("File") as File).name).toBe("LearnAble-0.1.0-portable.exe");
    expect(saved?.version).toBe("0.1.0");
  });

  it("leaves empty release notes out and copes with an upload answer that is not a release", async () => {
    answer(envelope("22222222-2222-2222-2222-222222222222"));
    const saved = await uploadDesktopRelease({
      platform: "Windows",
      version: "0.1.0",
      releaseNotes: " ",
      isRequired: false,
      file: new File(["exe"], "a.exe"),
    });
    const body = client.request.mock.calls[0][2].body as FormData;
    expect(body.has("ReleaseNotes")).toBe(false);
    expect(saved).toBeNull();
  });

  it("publishes a release by id", async () => {
    answer(envelope(null));
    await publishDesktopRelease(older.id);
    expect(client.request).toHaveBeenCalledWith(
      `/admin/desktop-releases/${older.id}/publish`,
      expect.anything(),
      { method: "POST" },
    );
  });

  it("reads the latest release for a platform, and null when there is none", async () => {
    answer(envelope(older));
    await expect(getLatestDesktopRelease()).resolves.toMatchObject({ version: "0.0.9" });
    expect(client.request.mock.calls[0][0]).toBe("/desktop-releases/latest?platform=Windows");

    answer(envelope(null));
    await expect(getLatestDesktopRelease()).resolves.toBeNull();

    client.request.mockRejectedValueOnce(new ApiFailure({ kind: "not_found" }));
    await expect(getLatestDesktopRelease()).resolves.toBeNull();

    client.request.mockRejectedValueOnce(new ApiFailure({ kind: "unauthorized" }));
    await expect(getLatestDesktopRelease()).rejects.toBeInstanceOf(ApiFailure);
  });

  it("links to the server's own download address, else the download route", () => {
    expect(desktopReleaseDownloadUrl({ id: "abc", downloadUrl: "https://cdn.example/app.exe" })).toBe(
      "https://cdn.example/app.exe",
    );
    expect(desktopReleaseDownloadUrl({ id: "abc", downloadUrl: null })).toMatch(
      /\/desktop-releases\/abc\/download$/,
    );
  });

  it("picks the release published last as the current one", async () => {
    answer(
      envelope([
        older,
        { ...newer, status: "Published", publishedAt: "2026-12-09T11:00:00Z" },
      ]),
    );
    const rows = await getDesktopReleases();
    expect(currentDesktopRelease(rows)?.version).toBe("0.1.0");
    expect(currentDesktopRelease([])).toBeNull();
  });
});
