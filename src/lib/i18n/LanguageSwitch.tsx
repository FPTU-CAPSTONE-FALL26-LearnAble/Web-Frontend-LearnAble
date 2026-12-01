import { Languages } from "lucide-react";
import { useLocaleStore } from "@/lib/i18n/localeStore";
import type { Locale } from "@/shared/strings/catalog";
import { vi } from "@/shared/strings/vi";
import { cn } from "@/shared/ui/cn";

/** Each language is named in itself, so a student who reads only one of them can still find it. */
const LANGUAGES: { locale: Locale; name: string; short: string }[] = [
  { locale: "en", name: "English", short: "EN" },
  { locale: "vi", name: "Tiếng Việt", short: "VI" },
];

/**
 * Two buttons, English and Tiếng Việt; the pressed one is the language in use.
 * Alt+L does the same from anywhere (LocaleRoot).
 */
export function LanguageSwitch({ className }: { className?: string }) {
  const locale = useLocaleStore((state) => state.locale);
  const setLocale = useLocaleStore((state) => state.setLocale);
  const t = vi.app.language;
  return (
    <div
      role="group"
      aria-label={t.label}
      // The new page confirms the language itself (LocaleRoot).
      data-feedback="self"
      className={cn("inline-flex items-center gap-2", className)}
    >
      <Languages aria-hidden className="size-6 shrink-0" strokeWidth={2.5} />
      <span className="sr-only">{t.label}</span>
      <div className="inline-flex rounded-md border-2 border-foreground">
        {LANGUAGES.map((language) => {
          const active = language.locale === locale;
          return (
            <button
              key={language.locale}
              type="button"
              lang={language.locale}
              aria-pressed={active}
              aria-keyshortcuts="Alt+L"
              onClick={() => setLocale(language.locale)}
              className={cn(
                "inline-flex min-h-12 min-w-12 items-center justify-center px-3 text-lg font-bold focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-ring",
                active ? "bg-foreground text-background" : "hover:bg-muted",
              )}
            >
              <span aria-hidden className="sm:hidden">
                {language.short}
              </span>
              <span className="max-sm:sr-only">{language.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
