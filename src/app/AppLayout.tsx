import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, NavLink, Outlet, useNavigate } from "react-router";
import { AccessibilityCard } from "@/features/accessibility/components/AccessibilityCard";
import { useKeepVoiceOffered } from "@/features/accessibility/hooks/useKeepVoiceOffered";
import { AudioGuide, AudioGuideButton } from "@/lib/a11y/AudioGuide";
import { SpeechToggleButton } from "@/lib/a11y/SpeechToggle";
import { speak } from "@/lib/a11y/feedback";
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
  { to: "/input-practice", label: vi.app.nav.inputPractice },
  { to: "/assistant", label: vi.app.nav.assistant },
  { to: "/progress", label: vi.app.nav.progress },
  { to: "/schedule", label: vi.app.nav.schedule },
  { to: "/results", label: vi.app.nav.results },
  { to: "/notifications", label: vi.app.nav.notifications },
  { to: "/profile", label: vi.app.nav.profile },
  { to: "/settings/accessibility", label: vi.app.nav.settings },
];

/** Layout chung (trừ màn làm bài — màn đó full-screen qua ExamShell). */
/** One group of the key bar: its name, then its keys; both groups share the name column. */
const KEY_GROUP = "grid grid-cols-subgrid items-start gap-y-1 sm:col-span-2";
/** The keys of a group sit in even columns, so every key starts under the one above it. */
const KEY_LIST = "grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] items-center gap-x-6 gap-y-1";
const KEYS_SHOWN = "learnable.keyBar";
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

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
      if (event.code !== "KeyH" && event.key?.toLowerCase() !== "h") return;
      event.preventDefault();
      navigate("/home");
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigate]);

  // The key bar can be folded away with Shift+/ and stays that way on the next visit.
  const [keysShown, setKeysShown] = useState(() => localStorage.getItem(KEYS_SHOWN) !== "hidden");
  const toggleKeys = useCallback(() => {
    setKeysShown((shown) => {
      localStorage.setItem(KEYS_SHOWN, shown ? "hidden" : "shown");
      speak(shown ? vi.app.keys.hidden : vi.app.keys.shown, { interrupt: true });
      return !shown;
    });
  }, []);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Shift+/ by the key pressed, or the ? it types on another layout.
      const pressed = event.key === "?" || (event.shiftKey && event.code === "Slash");
      if (!pressed || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
      if (isTyping(event.target) || document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      event.preventDefault();
      toggleKeys();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleKeys]);

  // The row of pages stays at the top while the page scrolls; the brand row above it scrolls away.
  const header = useRef<HTMLElement>(null);
  const brandRow = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = header.current;
    const brand = brandRow.current;
    if (!bar || !brand) return undefined;
    const root = document.documentElement;
    const measure = () => {
      // The header sticks this far above the window, which leaves only its second row in view.
      bar.style.setProperty("--brand-row", `${brand.offsetHeight}px`);
      // Focus and in-page jumps stop below the pinned row instead of under it.
      const pinned = getComputedStyle(bar).position === "sticky" ? bar.offsetHeight - brand.offsetHeight : 0;
      root.style.scrollPaddingTop = pinned ? `${pinned + 8}px` : "";
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    observer.observe(brand);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      root.style.scrollPaddingTop = "";
    };
  }, []);

  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />
      {/* Pinned from a tablet up; on a phone or at high zoom the row wraps and would cover the page. */}
      <header
        ref={header}
        role="banner"
        className="z-30 border-b-4 border-foreground bg-background md:sticky md:top-[calc(-1*var(--brand-row,0px))]"
      >
        <div ref={brandRow} className="mx-auto flex max-w-[88rem] flex-wrap items-center gap-x-6 gap-y-3 px-4 py-4 sm:px-6 md:px-8">
          <Link to="/home" className="text-3xl font-extrabold tracking-tight">
            {vi.app.name}
          </Link>
          <div className="ms-auto flex flex-wrap items-center gap-3">
            {/* Top row: the tools for reading and hearing the page, each with its own key. */}
            <LanguageSwitch />
            <AudioGuideButton />
            <SpeechToggleButton />
            <AccessibilityCard />
          </div>
        </div>
        {/* The page that is open is marked by a thick bar under its name, not by colour alone. */}
        {/* Second row: the pages on the left, the student's own account on the right. */}
        <div className="border-t-2 border-border">
        <div className="mx-auto flex max-w-[88rem] flex-wrap items-center gap-x-6 px-1 sm:px-3 md:px-5">
        <nav aria-label={vi.app.name} className="min-w-0">
          <div className="flex flex-wrap gap-x-1">
            {navItems().map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    "relative flex min-h-14 items-center gap-2 px-3 text-lg font-bold decoration-primary decoration-4 underline-offset-8 hover:underline",
                    isActive && "after:absolute after:inset-x-3 after:bottom-0 after:h-1.5 after:rounded-t after:bg-primary",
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
          <div className="ms-auto flex flex-wrap items-center gap-3 px-3 py-1">
            {/* The name opens the student's own profile. */}
            {user ? (
              <Link
                to="/profile"
                aria-label={`${user.fullName}, ${vi.profile.title}`}
                className="inline-flex min-h-12 items-center text-lg font-bold underline decoration-primary decoration-4 underline-offset-4"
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
          </div>
        </div>
        </div>
      </header>
      <main
        id="main"
        className="mx-auto w-full max-w-[88rem] flex-1 px-4 py-8 sm:px-6 md:px-8"
      >
        <Outlet context={{ signOut }} />
      </main>
      <AudioGuide area="student" />
      {/*
        Always in view: a row of keys that open another page, then a row of keys that move within
        this one, both in the same even columns. Shift+/ (or the button) folds the bar down to that button alone; the
        groups stay mounted while folded so each page can still fill its slots.
      */}
      <footer role="contentinfo" className="sticky bottom-0 border-t-2 border-foreground bg-background px-4 py-1 text-base sm:px-6">
        <div className="mx-auto flex max-w-[88rem] items-start gap-x-6">
          <div
            role="group"
            aria-label={vi.app.keys.barLabel}
            hidden={!keysShown}
            className={cn("min-w-0 flex-1 gap-x-6 gap-y-1 sm:grid-cols-[max-content_minmax(0,1fr)] [&_ul]:contents", keysShown && "grid")}
          >
            <div role="group" aria-label={vi.app.keys.changePage} className={KEY_GROUP}>
              <p aria-hidden className="font-bold">{vi.app.keys.changePage}</p>
              <div className={KEY_LIST}>
                <KeyHints keys={[[vi.app.keys.backToMenuKey, vi.app.keys.backToMenu]]} />
                <div id={PAGE_NAV_SLOT} className="contents" />
              </div>
            </div>
            <div role="group" aria-label={vi.app.keys.withinPage} className={cn(KEY_GROUP, "border-t-2 border-border pt-1")}>
              <p aria-hidden className="font-bold">{vi.app.keys.withinPage}</p>
              <div className={KEY_LIST}>
                <KeyHints keys={[["↑ ↓", vi.app.keys.moveControls]]} />
                <div id={PAGE_KEYS_SLOT} className="contents" />
              </div>
            </div>
          </div>
          <button
            type="button"
            aria-expanded={keysShown}
            aria-keyshortcuts="Shift+/"
            onClick={toggleKeys}
            className="ms-auto inline-flex min-h-11 shrink-0 items-center gap-2 font-bold underline-offset-4 hover:underline"
          >
            <kbd aria-hidden className="rounded-md border-2 border-current px-2 font-mono font-bold">Shift+/</kbd>
            {keysShown ? vi.app.keys.hide : vi.app.keys.show}
          </button>
        </div>
      </footer>
    </div>
  );
}
