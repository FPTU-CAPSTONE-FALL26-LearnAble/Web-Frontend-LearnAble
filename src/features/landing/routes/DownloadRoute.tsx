import { useQuery } from "@tanstack/react-query";
import { CircleAlert, Download, Loader2, MonitorDown } from "lucide-react";
import {
  desktopReleaseDownloadUrl,
  getLatestDesktopRelease,
  type DesktopRelease,
} from "@/api/desktopReleases";
import { PublicPage } from "@/features/landing/components/PublicPage";
import { cta, sectionTitle } from "@/features/landing/components/publicStyles";
import { download as t } from "@/features/landing/downloadContent";
import { getLocale } from "@/shared/strings/catalog";
import { cn } from "@/shared/ui/cn";

const dateLocale = () => (getLocale() === "vi" ? "vi-VN" : "en-GB");

/** "86.7 MB": the units people see in their download folder. */
export function formatFileSize(bytes: number | null): string | null {
  if (bytes === null || !Number.isFinite(bytes) || bytes <= 0) return null;
  const units = ["bytes", "KB", "MB", "GB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toLocaleString(dateLocale(), { maximumFractionDigits: unit < 2 ? 0 : 1 })} ${units[unit]}`;
}

const formatDate = (iso: string | null) => {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleDateString(dateLocale(), { day: "numeric", month: "long", year: "numeric" });
};

function Release({ release }: { release: DesktopRelease }) {
  const details = [
    [t.version, release.version],
    [t.platform, release.platform],
    [t.size, formatFileSize(release.fileSize)],
    [t.released, formatDate(release.publishedAt ?? release.uploadedAt)],
  ] as const;
  return (
    <>
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {details.map(([label, value]) => (
          <div key={label}>
            <dt className="text-base text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-xl font-semibold">{value ?? t.notGiven}</dd>
          </div>
        ))}
      </dl>
      {release.isRequired ? <p className="text-lg font-semibold">{t.required}</p> : null}
      <a
        href={desktopReleaseDownloadUrl(release)}
        download={release.fileName ?? true}
        className={cn(cta.base, cta.primary, "self-start")}
      >
        <Download aria-hidden className="size-6" strokeWidth={3} />
        {t.download.replace("{version}", release.version)}
      </a>
      {release.fileName ? (
        <p className="text-base text-muted-foreground">
          {t.file}: <span className="break-all">{release.fileName}</span>
        </p>
      ) : null}
      {release.releaseNotes ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-xl font-semibold">{t.notes}</h3>
          <p className="max-w-3xl whitespace-pre-line text-lg leading-relaxed">{release.releaseNotes}</p>
        </div>
      ) : null}
    </>
  );
}

/** The public page where anyone downloads the exam app that was published last. */
export function DownloadRoute() {
  const latest = useQuery({
    queryKey: ["public", "desktop-release", "Windows"],
    queryFn: () => getLatestDesktopRelease("Windows"),
    retry: false,
    // A failure here is shown on the page itself, not as an app-wide alert.
    meta: { silent: true },
  });

  return (
    <PublicPage title={t.title} eyebrow={t.eyebrow} heading={t.heading} intro={t.intro}>
      <section
        aria-labelledby="download-app-title"
        aria-busy={latest.isPending}
        className="flex flex-col gap-6 rounded-2xl border-2 border-foreground p-6 md:p-8"
      >
        <h2 id="download-app-title" className={cn(sectionTitle, "flex items-center gap-3")}>
          <MonitorDown aria-hidden className="size-9 shrink-0" />
          {t.cardTitle}
        </h2>
        {latest.isPending ? (
          <p role="status" className="flex items-center gap-3 text-lg">
            <Loader2 aria-hidden className="size-6 animate-spin motion-reduce:animate-none" />
            {t.loading}
          </p>
        ) : latest.isError ? (
          <div role="alert" className="flex flex-col items-start gap-4">
            <p className="flex items-center gap-2 text-lg font-semibold">
              <CircleAlert aria-hidden className="size-6 shrink-0" />
              {t.failed}
            </p>
            <button type="button" className={cn(cta.base, cta.secondary)} onClick={() => void latest.refetch()}>
              {t.retry}
            </button>
          </div>
        ) : latest.data ? (
          <Release release={latest.data} />
        ) : (
          <p className="text-lg">{t.none}</p>
        )}
      </section>

      <section aria-labelledby="download-steps-title" className="flex flex-col gap-4">
        <h2 id="download-steps-title" className={sectionTitle}>
          {t.stepsTitle}
        </h2>
        <ol className="flex max-w-3xl list-decimal flex-col gap-3 pl-6 text-lg leading-relaxed">
          {t.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </section>
    </PublicPage>
  );
}
