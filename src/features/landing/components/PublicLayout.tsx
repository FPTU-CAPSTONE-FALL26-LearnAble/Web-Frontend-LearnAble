import { useEffect, useRef, useState } from "react";
import { Menu, X, ArrowRight } from "lucide-react";
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from "react-router";
import { BrandIdentity } from "@/components/BrandIdentity";
import { AccessibilityCard } from "@/features/accessibility/components/AccessibilityCard";
import { normalizeSupportedRole } from "@/features/auth/roleRouting";
import { useAuthStore } from "@/features/auth/store/authStore";
import {
  publicKeyActions,
  publicPages,
  site,
} from "@/features/landing/content";
import { landing as t } from "@/features/landing/redesignContent";
import "@/features/landing/public-site.css";
import { cta } from "@/features/landing/components/publicStyles";
import { useArrowRow } from "@/features/landing/hooks/useArrowRow";
import {
  GUEST,
  useDisplayPreferenceScope,
} from "@/lib/a11y/displayPreferences";
import { AudioGuide, AudioGuideButton } from "@/lib/a11y/AudioGuide";
import { SpeechToggleButton } from "@/lib/a11y/SpeechToggle";
import { LanguageSwitch } from "@/lib/i18n/LanguageSwitch";
import { KeyNavBar } from "@/lib/a11y/KeyNavBar";
import { announce } from "@/shared/a11y/announcer";
import { SkipLink } from "@/shared/a11y/SkipLink";
import { cn } from "@/shared/ui/cn";

/**
 * The frame of every public page: brand, sign-in, the Accessibility card and
 * one navigation bar that names each page. Visitors set the text size and
 * colours before signing in: a guest's choice stays in this browser, while a
 * signed-in student sees and edits their account's own.
 */
export function PublicLayout() {
  const { pathname } = useLocation();
  return pathname === "/" ? <Outlet /> : <LegacyPublicLayout />;
}

function LegacyPublicLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const tools = useRef<HTMLDivElement>(null);
  const actions = useRef<HTMLDivElement>(null);
  const pageMenu = useRef<HTMLUListElement>(null);
  useArrowRow(tools);
  useArrowRow(actions);
  useArrowRow(pageMenu);
  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [menuOpen]);
  const user = useAuthStore((state) => state.user);
  const studentId =
    normalizeSupportedRole(user?.role) === "student"
      ? (user?.id ?? null)
      : null;
  useDisplayPreferenceScope(studentId ?? GUEST);
  usePageArrival();

  return (
    <>
      {/* A new page starts at its top, not where the last one was scrolled to. */}
      <ScrollRestoration />
      <SkipLink />
      {/* Each page is named only by its key and name on arrival (usePageArrival). */}
      <div data-page-arrival="self" className="public-site flex min-h-screen flex-col bg-background text-foreground">
        <header className="public-header bg-background">
          <div className="public-utility">
            <div>
              <span>{t.utility}</span>
              {/* The language sits above the brand, so the tools below fit on one row. */}
              <div ref={tools} className="public-tools">
                <LanguageSwitch />
              </div>
            </div>
          </div>
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-4 px-4 py-5 sm:px-6 md:px-8">
            <Link to="/" aria-label={site.homeLabel} className="shrink-0">
              <BrandIdentity prominent />
            </Link>
            {/* One row of tools: ← and → move between them, each also has its own key. */}
            <div ref={actions} className="public-actions flex flex-wrap items-center gap-2">
              <AudioGuideButton />
              <SpeechToggleButton />
              <Link to="/student/login" aria-keyshortcuts="0" className={cn(cta.base, cta.primary)}>
                {site.signIn}{" "}
                <ArrowRight aria-hidden className="size-6" strokeWidth={3} />
              </Link>
              {/* Text size and colours sit in the header, next to sign-in, on every public page. */}
              <div className="public-accessibility">
                <AccessibilityCard />
              </div>
              <button
                type="button"
                ref={menuButton}
                aria-expanded={menuOpen}
                aria-controls="public-navigation"
                className="public-menu-toggle"
                onClick={() => setMenuOpen(!menuOpen)}
              >
                {menuOpen ? <X aria-hidden /> : <Menu aria-hidden />}
                {menuOpen ? t.closeMenu : t.menu}
              </button>
            </div>
          </div>
          <nav
            id="public-navigation"
            aria-label={site.navLabel}
            className="public-navigation"
            data-open={menuOpen}
          >
            <ul ref={pageMenu} className="mx-auto flex max-w-7xl flex-wrap gap-x-2 px-4 sm:px-6 md:px-8">
              {publicPages.map((page) => (
                <li key={page.to}>
                  <NavLink
                    onClick={() => setMenuOpen(false)}
                    to={page.to}
                    end={"end" in page}
                    className={({ isActive }) =>
                      cn(
                        "public-nav-link relative flex min-h-14 items-center px-4 text-xl font-extrabold underline-offset-8 hover:underline",
                        // The current page is a filled ink block with the colours swapped:
                        // a shape, not a hue, so it reads the same in every theme.
                        isActive && "bg-foreground text-background",
                      )
                    }
                  >
                    {page.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </header>

        <main id="main" className="flex-1">
          <Outlet />
        </main>

        <footer className="public-footer bg-secondary text-foreground">
          <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 sm:px-6 md:flex-row md:items-start md:justify-between md:px-8">
            <div className="flex flex-col gap-2">
              <p className="text-3xl font-semibold tracking-tight">
                {site.name}
              </p>
              <p className="max-w-md text-lg">{site.tagline}</p>
              <p className="public-image-note">{t.footerNote}</p>
            </div>
            <div>
              <h2 className="text-lg font-semibold">{t.footerExplore}</h2>
              <ul className="public-footer-links">
                {publicPages.slice(1, 5).map((page) => (
                  <li key={page.to}>
                    <Link to={page.to}>{page.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="text-lg font-semibold">{t.footerStart}</h2>
              <ul className="public-footer-links">
                <li>
                  <Link to="/register-university">{t.partner}</Link>
                </li>
                <li>
                  <Link to="/student/login">{t.student}</Link>
                </li>
              </ul>
            </div>
          </div>
        </footer>

        {/* Every page is one button away, each with its own key. */}
        <KeyNavBar actions={publicKeyActions()} className="public-key-nav" />
        <AudioGuide area="public" />
      </div>
    </>
  );
}

/**
 * On every page, say only its key and name ("Page 3: Our solution"), so a
 * visitor learns which number opens which page. Nothing on the page is read
 * until the visitor moves to it, points at it or selects it.
 */
function usePageArrival() {
  const { pathname } = useLocation();
  useEffect(() => {
    const index = publicPages.findIndex((page) => page.to === pathname);
    if (index === -1) return;
    announce(
      site.pageArrival
        .replace("{key}", String(index + 1))
        .replace("{label}", publicPages[index].label),
    );
  }, [pathname]);
}
