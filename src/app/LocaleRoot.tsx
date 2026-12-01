import { Fragment, useEffect } from "react";
import { Outlet, useLocation } from "react-router";
import { confirmAction } from "@/lib/a11y/feedback";
import { isLocalizedPath, useLocaleStore } from "@/lib/i18n/localeStore";
import { setLocale } from "@/shared/strings/catalog";
import { vi } from "@/shared/strings/vi";

/**
 * The root of every route: puts the copy in the chosen language before the
 * page renders, and renders the page again from scratch when the language
 * changes, so every word on it is in the new language.
 *
 * Alt+L switches between English and Tiếng Việt on any page that follows the
 * chosen language.
 */
export function LocaleRoot() {
  const { pathname } = useLocation();
  const chosen = useLocaleStore((state) => state.locale);
  const choose = useLocaleStore((state) => state.setLocale);
  const localized = isLocalizedPath(pathname);
  const locale = localized ? chosen : "en";
  // Before the page renders, so its first render is already in the right language.
  setLocale(locale);

  useEffect(() => {
    if (!localized) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.code !== "KeyL") return;
      event.preventDefault();
      choose(chosen === "en" ? "vi" : "en");
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [localized, chosen, choose]);

  // Say the new language once it is in place. The page also says its own name again.
  useEffect(() => {
    if (!localized) return;
    if (announced === null) {
      announced = locale;
      return;
    }
    if (announced === locale) return;
    announced = locale;
    confirmAction(vi.app.language.changed, { cue: "done" });
  }, [localized, locale]);

  return (
    <Fragment key={locale}>
      <Outlet />
    </Fragment>
  );
}

/** The language last confirmed; null until the first page has opened. */
let announced: string | null = null;
