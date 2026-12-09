import { z } from "zod";
import { ApiFailure, apiUrl, envelopeFailure, request } from "@/api/client";

/**
 * The LearnAble exam app for computers (desktop releases), as deployed:
 *   GET  /admin/desktop-releases               Admin, every uploaded release
 *   POST /admin/desktop-releases               Admin, multipart: Platform, Version,
 *                                              ReleaseNotes, IsRequired, File
 *   POST /admin/desktop-releases/{id}/publish  Admin, makes it the release people get
 *   GET  /desktop-releases/latest?platform=    the published release for a platform
 *   GET  /desktop-releases/{id}/download       the installer file
 *
 * Swagger lists no response bodies for these routes, so the release is read
 * leniently: the names the backend uses elsewhere (`id`, `createdAt`, …) and
 * the obvious alternatives, all optional apart from the id and version.
 */

export const DESKTOP_PLATFORMS = ["Windows"] as const;
export type DesktopPlatform = (typeof DESKTOP_PLATFORMS)[number];

const text = z.string().nullish();
const count = z.number().nullish();

const rawReleaseSchema = z
  .object({
    id: text,
    releaseId: text,
    desktopReleaseId: text,
    version: z.string(),
    platform: text,
    releaseNotes: text,
    isRequired: z.boolean().nullish(),
    fileName: text,
    originalFileName: text,
    fileSize: count,
    fileSizeBytes: count,
    sizeBytes: count,
    size: count,
    status: text,
    isPublished: z.boolean().nullish(),
    isLatest: z.boolean().nullish(),
    publishedAt: text,
    createdAt: text,
    uploadedAt: text,
    downloadUrl: text,
    checksum: text,
    sha256: text,
    fileHash: text,
  })
  .passthrough();

export type DesktopRelease = {
  id: string;
  version: string;
  platform: string;
  releaseNotes: string | null;
  isRequired: boolean;
  fileName: string | null;
  /** Bytes, when the server says. */
  fileSize: number | null;
  /** "Published" or "Draft"; the server's own word when it sends one. */
  status: string;
  published: boolean;
  publishedAt: string | null;
  uploadedAt: string | null;
  /** A direct link from the server, if it gives one instead of the download route. */
  downloadUrl: string | null;
  checksum: string | null;
};

const releaseSchema = rawReleaseSchema.transform((raw, ctx): DesktopRelease => {
  const id = raw.id ?? raw.releaseId ?? raw.desktopReleaseId;
  if (!id) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "release without an id" });
    return z.NEVER;
  }
  const published =
    raw.isPublished ??
    (raw.status ? /published|active|latest/i.test(raw.status) : Boolean(raw.publishedAt));
  return {
    id,
    version: raw.version,
    platform: raw.platform ?? "Windows",
    releaseNotes: raw.releaseNotes?.trim() || null,
    isRequired: raw.isRequired ?? false,
    fileName: raw.fileName ?? raw.originalFileName ?? null,
    fileSize: raw.fileSize ?? raw.fileSizeBytes ?? raw.sizeBytes ?? raw.size ?? null,
    status: raw.status ?? (published ? "Published" : "Draft"),
    published,
    publishedAt: raw.publishedAt ?? null,
    uploadedAt: raw.uploadedAt ?? raw.createdAt ?? null,
    downloadUrl: raw.downloadUrl ?? null,
    checksum: raw.sha256 ?? raw.checksum ?? raw.fileHash ?? null,
  };
});

const envelope = <T extends z.ZodTypeAny>(data: T) =>
  z.object({
    success: z.boolean(),
    message: z.string().nullish(),
    data: data.nullish(),
    errors: z.array(z.string()).nullish(),
  });

/** A bare list, or a page of them. */
const releaseListSchema = z.union([
  z.array(releaseSchema),
  z.object({ items: z.array(releaseSchema) }).transform((page) => page.items),
]);

const newestFirst = (a: DesktopRelease, b: DesktopRelease) =>
  (b.uploadedAt ?? "").localeCompare(a.uploadedAt ?? "");

/** GET /admin/desktop-releases — newest upload first. */
export async function getDesktopReleases(): Promise<DesktopRelease[]> {
  const result = await request("/admin/desktop-releases", envelope(releaseListSchema));
  if (!result.success) throw envelopeFailure(result);
  return [...(result.data ?? [])].sort(newestFirst);
}

export type DesktopReleaseUpload = {
  platform: DesktopPlatform;
  version: string;
  releaseNotes: string;
  isRequired: boolean;
  file: File;
};

/** POST /admin/desktop-releases — stores the file as a release; publishing is a separate step. */
export async function uploadDesktopRelease(input: DesktopReleaseUpload): Promise<DesktopRelease | null> {
  const body = new FormData();
  body.set("Platform", input.platform);
  body.set("Version", input.version.trim());
  if (input.releaseNotes.trim()) body.set("ReleaseNotes", input.releaseNotes.trim());
  body.set("IsRequired", String(input.isRequired));
  body.set("File", input.file);
  const result = await request(
    "/admin/desktop-releases",
    envelope(z.union([releaseSchema, z.unknown()])),
    { method: "POST", body },
  );
  if (!result.success) throw envelopeFailure(result);
  const parsed = releaseSchema.safeParse(result.data);
  return parsed.success ? parsed.data : null;
}

/** POST /admin/desktop-releases/{id}/publish — the release becomes the one people download. */
export async function publishDesktopRelease(id: string): Promise<void> {
  const result = await request(
    `/admin/desktop-releases/${encodeURIComponent(id)}/publish`,
    envelope(z.unknown()),
    { method: "POST" },
  );
  if (!result.success) throw envelopeFailure(result);
}

/**
 * GET /desktop-releases/latest — the published release, or null when none has
 * been published for the platform yet.
 */
export async function getLatestDesktopRelease(
  platform: DesktopPlatform = "Windows",
): Promise<DesktopRelease | null> {
  try {
    const result = await request(
      `/desktop-releases/latest?${new URLSearchParams({ platform }).toString()}`,
      envelope(releaseSchema),
    );
    if (!result.success) throw envelopeFailure(result);
    return result.data ?? null;
  } catch (error) {
    if (error instanceof ApiFailure && error.detail.kind === "not_found") return null;
    throw error;
  }
}

/** Where the browser fetches the installer: the server's own link, else the download route. */
export const desktopReleaseDownloadUrl = (release: Pick<DesktopRelease, "id" | "downloadUrl">) =>
  release.downloadUrl || apiUrl(`/desktop-releases/${encodeURIComponent(release.id)}/download`);

/** The release that is live now: the published one published last. */
export const currentDesktopRelease = (releases: readonly DesktopRelease[]) =>
  releases
    .filter((release) => release.published)
    .sort((a, b) => (b.publishedAt ?? b.uploadedAt ?? "").localeCompare(a.publishedAt ?? a.uploadedAt ?? ""))[0] ??
  null;
