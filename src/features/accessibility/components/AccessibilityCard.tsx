import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Eye, X } from "lucide-react";
import { Link } from "react-router";
import {
  TextSizeSelect,
  ThemeSwatches,
  useSaveStatus,
} from "@/features/accessibility/components/DisplayControls";
import { useIsAccountOwner } from "@/lib/a11y/displayPreferences";
import { vi } from "@/shared/strings/vi";
import { cn } from "@/shared/ui/cn";

const t = vi.a11ySettings;

/** Laid out on screen; jsdom has no layout, so there every element counts. */
const isShown = (element: HTMLElement) =>
  element.getClientRects().length > 0 || typeof element.checkVisibility !== "function";

/** Remembers whether this viewer left the card open — a convenience only. */
const OPEN_KEY = "learnable.a11yCard.open";
function wasOpen() {
  try {
    return localStorage.getItem(OPEN_KEY) === "true";
  } catch {
    return false;
  }
}
function rememberOpen(open: boolean) {
  try {
    localStorage.setItem(OPEN_KEY, String(open));
  } catch {
    // Without storage the card simply starts closed.
  }
}

/**
 * The "Accessibility" button at the end of a header and the card it opens:
 * text size and colour theme, changed in place on any page that has it.
 *
 * It is a disclosure, not a dialog: the page stays usable while it is open, so
 * a reader judges each option by reading the page with it. Escape closes it
 * and returns to the button; so does a click outside.
 *
 * Where a choice is kept follows `displayPreferences`: the account when a
 * student is signed in, this browser otherwise. The card says which, in words.
 */
export function AccessibilityCard({
  settingsHref,
  floating = false,
}: {
  settingsHref?: string;
  floating?: boolean;
}) {
  const [open, setOpen] = useState(wasOpen);
  const wrapper = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const { failed, track } = useSaveStatus();
  const account = useIsAccountOwner();

  const toggle = (next: boolean) => {
    setOpen(next);
    rememberOpen(next);
  };
  const panel = useRef<HTMLElement>(null);
  /** Opens the card with the keyboard and puts focus on its first control, ready to change. */
  const openAndEnter = () => {
    toggle(true);
    requestAnimationFrame(() => {
      // Skips the hidden native select a custom select keeps for forms.
      const first = [...(panel.current?.querySelectorAll<HTMLElement>("button, select, input, a[href]") ?? [])].find(
        (control) => control.tabIndex >= 0 && !control.closest('[aria-hidden="true"]') && isShown(control),
      );
      first?.focus();
    });
  };

  // A opens the card from anywhere, but never while typing or over a dialog.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.defaultPrevented) return;
      if (event.key?.toLowerCase() !== "a") return;
      const target = event.target as HTMLElement | null;
      if (target?.isContentEditable || (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      // Only the visible card answers, when a page has more than one.
      if (!button.current || !isShown(button.current)) return;
      event.preventDefault();
      openAndEnter();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (wrapper.current?.contains(event.target as Node)) return;
      setOpen(false);
      rememberOpen(false);
    };
    // Escape closes the card when the keyboard is inside it, and returns to the button.
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        !wrapper.current?.contains(document.activeElement)
      )
        return;
      event.stopPropagation();
      setOpen(false);
      rememberOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={wrapper}
      className={floating ? "public-accessibility-float" : "relative"}
    >
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-keyshortcuts="A"
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown") return;
          event.preventDefault();
          openAndEnter();
        }}
        aria-label={floating ? t.card.toggle : undefined}
        title={floating ? t.card.toggle : undefined}
        onClick={() => toggle(!open)}
        className={
          floating
            ? "public-accessibility-toggle"
            : "flex min-h-12 items-center gap-3 rounded-md border-2 border-foreground bg-foreground px-4 text-lg font-bold text-background hover:bg-background hover:text-foreground"
        }
      >
        {floating ? (
          open ? (
            <X aria-hidden className="size-7" />
          ) : (
            <Eye aria-hidden className="size-8" />
          )
        ) : (
          <>
            <Eye aria-hidden className="size-6" />
            {t.card.toggle}
            <kbd aria-hidden className="rounded border-2 border-current px-1.5 font-mono text-base">
              A
            </kbd>
            <ChevronDown
              aria-hidden
              className={cn(
                "size-5 transition-transform",
                open && "rotate-180",
              )}
            />
          </>
        )}
      </button>

      <section
        ref={panel}
        id={panelId}
        aria-label={t.card.panelLabel}
        hidden={!open}
        className={
          floating
            ? "public-accessibility-panel bg-card text-card-foreground"
            : "absolute end-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-lg border-4 border-foreground bg-card text-card-foreground shadow-xl"
        }
      >
        <div className="flex flex-col gap-6 p-5">
          {floating ? (
            <h2 className="text-xl font-semibold">{t.card.toggle}</h2>
          ) : null}
          <TextSizeSelect idPrefix={`${panelId}-card`} onSave={track} />
          <hr className="border-t-2 border-foreground" />
          <ThemeSwatches idPrefix={`${panelId}-card`} onSave={track} />
          <hr className="border-t-2 border-foreground" />
          {failed ? (
            <p role="alert" className="font-semibold text-destructive">
              {t.card.saveFailed}
            </p>
          ) : (
            <p>{account ? t.card.savedAccount : t.card.savedGuest}</p>
          )}
          <Link
            to={
              account
                ? (settingsHref ?? "/settings/accessibility")
                : "/student/login"
            }
            className="flex min-h-12 items-center justify-center rounded-md border-4 border-foreground px-4 text-center text-lg font-bold underline-offset-4 hover:underline"
          >
            {account ? t.card.moreSettings : t.card.signIn}
          </Link>
        </div>
      </section>
    </div>
  );
}
