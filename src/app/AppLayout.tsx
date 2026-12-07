import { useCallback, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, NavLink, Outlet, useNavigate } from "react-router";
import { AccessibilityCard } from "@/features/accessibility/components/AccessibilityCard";
import { useKeepVoiceOffered } from "@/features/accessibility/hooks/useKeepVoiceOffered";
import { AudioGuide, AudioGuideButton } from "@/lib/a11y/AudioGuide";
import { LanguageSwitch } from "@/lib/i18n/LanguageSwitch";
import { getUnreadNotificationCount } from "@/api/notifications";
import { KeyHints, PAGE_KEYS_SLOT, PAGE_NAV_SLOT } from "@/lib/a11y/PageKeys";
import { useArrowKeyNavigation } from "@/lib/a11y/useArrowKeyNavigation";
import { SkipLink } from "@/shared/a11y/SkipLink";
import { cn } from "@/shared/ui/cn";
import { vi } from "@/shared/strings/vi";
import { useAuthStore } from "@/features/auth/store/authStore";

/** Built on each render, so the names follow the chosen language. */
const navItems = () => [
  { to: "/home", label: vi.app.nav.home },
  { to: "/learn", label: vi.app.nav.learn },
  { to: "/practice", label: vi.app.nav.practice },
  { to: "/assistant", label: vi.app.nav.assistant },
  { to: "/progress", label: vi.app.nav.progress },
  { to: "/schedule", label: vi.app.nav.schedule },
  { to: "/results", label: vi.app.nav.results },
  { to: "/notifications", label: vi.app.nav.notifications },
  { to: "/profile", label: vi.app.nav.profile },
  { to: "/settings/accessibility", label: vi.app.nav.settings },
];

/** Layout chung (trừ màn làm bài — màn đó full-screen qua ExamShell). */
export function AppLayout() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  const unread = useQuery({
    queryKey: ["my-notifications", "unread-count"],
    queryFn: getUnreadNotificationCount,
    staleTime: 30_000,
  });
  const unreadCount = unread.data?.unreadCount ?? 0;
  // ↑ ↓ travel the controls of whichever page is open.
  useArrowKeyNavigation("main");
  // A voice LearnAble no longer offers moves to the default one (UC-62).
  useKeepVoiceOffered();

  // Signing out returns to the public home page. Leave the student area first and
  // sign out once that page is showing: signing out while a student page is still
  // mounted would let the sign-in guard send the student to the sign-in page instead.
  const signOut = useCallback(() => {
    void Promise.resolve(navigate("/", { replace: true, flushSync: true })).then(logout);
  }, [logout, navigate]);

  // Alt+H returns to the main menu from any student page.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.code !== "KeyH" && event.key.toLowerCase() !== "h") return;
      event.preventDefault();
      navigate("/home");
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigate]);

  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />
      <header role="banner" className="border-b-4 border-foreground bg-background">
        <div className="mx-auto flex max-w-[88rem] flex-wrap items-center gap-x-6 gap-y-3 px-4 py-4 sm:px-6 md:px-8">
          <Link to="/home" className="text-3xl font-extrabold tracking-tight">
            {vi.app.name}
          </Link>
          <div className="ms-auto flex flex-wrap items-center gap-3">
            {/* The name opens the student's own profile. */}
            {user ? (
              <Link
                to="/profile"
                aria-label={`${user.fullName}, ${vi.profile.title}`}
                className="inline-flex min-h-12 items-center text-lg font-bold underline-offset-4 hover:underline"
              >
                {user.fullName}
              </Link>
            ) : null}
            <button
              type="button"
              onClick={signOut}
              className="min-h-12 rounded-md border-2 border-foreground px-4 text-lg font-bold hover:bg-foreground hover:text-background"
            >
              {vi.common.logout}
            </button>
            <LanguageSwitch />
            <AudioGuideButton />
            <AccessibilityCard />
          </div>
        </div>
        {/* The page that is open is marked by a thick bar under its name, not by colour alone. */}
        <nav aria-label={vi.app.name} className="border-t-2 border-border">
          <div className="mx-auto flex max-w-[88rem] flex-wrap gap-x-1 px-1 sm:px-3 md:px-5">
            {navItems().map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    "relative flex min-h-14 items-center gap-2 px-3 text-lg font-bold underline-offset-8 hover:underline",
                    isActive && "after:absolute after:inset-x-3 after:bottom-0 after:h-1.5 after:rounded-t after:bg-foreground",
                  )
                }
              >
                {item.label}
                {item.to === "/notifications" && unreadCount > 0 ? (
                  <span className="rounded-full border-2 border-foreground px-2 text-base font-extrabold">
                    <span aria-hidden>{unreadCount > 99 ? "99+" : unreadCount}</span>
                    <span className="sr-only">{vi.notifications.navUnread(unreadCount)}</span>
                  </span>
                ) : null}
              </NavLink>
            ))}
          </div>
        </nav>
      </header>
      <main
        id="main"
        className="mx-auto w-full max-w-[88rem] flex-1 px-4 py-8 sm:px-6 md:px-8"
      >
        <Outlet context={{ signOut }} />
      </main>
      <AudioGuide area="student" />
      {/* Always in view. Two labelled groups: keys that open another page, and keys that move within this one. */}
      <footer
        role="contentinfo"
        className="sticky bottom-0 flex flex-wrap items-center gap-x-8 gap-y-2 border-t-2 border-border bg-background px-6 py-3"
      >
        <p className="font-bold">{vi.app.name}</p>
        <div
          role="group"
          aria-label={vi.app.keys.barLabel}
          className="ms-auto grid gap-x-8 gap-y-2 sm:grid-cols-[auto_auto]"
        >
          <div role="group" aria-label={vi.app.keys.changePage} className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <p aria-hidden className="font-bold">{vi.app.keys.changePage}:</p>
            <KeyHints keys={[[vi.app.keys.backToMenuKey, vi.app.keys.backToMenu]]} />
            <div id={PAGE_NAV_SLOT} />
          </div>
          <div
            role="group"
            aria-label={vi.app.keys.withinPage}
            className="flex flex-wrap items-center gap-x-4 gap-y-2 sm:border-s-2 sm:border-border sm:ps-8"
          >
            <p aria-hidden className="font-bold">{vi.app.keys.withinPage}:</p>
            <KeyHints keys={[["↑ ↓", vi.app.keys.moveControls]]} />
            <div id={PAGE_KEYS_SLOT} />
          </div>
        </div>
      </footer>
    </div>
  );
}
