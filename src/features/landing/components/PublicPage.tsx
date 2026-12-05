import { useEffect, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router";
import { site } from "@/features/landing/content";
import { container, cta } from "@/features/landing/components/publicStyles";
import { cn } from "@/shared/ui/cn";

type PublicPageProps = {
  /** Short page name for the browser tab. */
  title: string;
  eyebrow: string;
  heading: string;
  intro: string;
  image?: { src: string; alt: string };
  children: ReactNode;
  next?: { to: string; title: string };
  actions?: ReactNode;
};

/**
 * One public page: its own tab title, a heading and a link to the next page.
 * Opening a page does not move focus onto its content: the layout says only
 * the page's key and name, and ↓ or Tab then enters the page.
 */
export function PublicPage({
  title,
  heading,
  intro,
  image,
  children,
  next,
  actions,
}: PublicPageProps) {
  useEffect(() => {
    document.title = `${title}${site.titleSuffix}`;
  }, [title]);

  return (
    <>
      <div className="public-hero">
        <div
          className={cn(
            container,
            "public-hero-grid",
            !image && "public-hero-text-only",
          )}
        >
          <div className="public-hero-copy">
            <h1
              tabIndex={-1}
              className="text-4xl font-semibold tracking-tight md:text-5xl"
            >
              {heading}
            </h1>
            <p className="max-w-3xl text-xl leading-relaxed">{intro}</p>
            {actions ? (
              <div className="public-hero-actions">{actions}</div>
            ) : null}
          </div>
          {image ? (
            <img
              src={image.src}
              alt={image.alt}
              width={1200}
              height={800}
              fetchPriority="high"
              className="public-hero-image"
            />
          ) : null}
        </div>
      </div>

      <div className={cn(container, "public-page-content")}>{children}</div>

      {next ? (
        <div className="border-t border-border bg-secondary">
          <div className={cn(container, "py-10")}>
            <Link to={next.to} className={cn(cta.base, cta.primary)}>
              <span>
                <span className="sr-only">{site.next}: </span>
                {next.title}
              </span>
              <ArrowRight aria-hidden className="size-6" strokeWidth={3} />
            </Link>
          </div>
        </div>
      ) : null}
    </>
  );
}
