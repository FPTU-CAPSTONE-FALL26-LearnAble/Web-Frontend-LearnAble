import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Locale } from "@/shared/strings/catalog";

/** The language the student chose. English until they choose Tiếng Việt; kept in this browser. */
export const useLocaleStore = create<{ locale: Locale; setLocale: (locale: Locale) => void }>()(
  persist(
    (set) => ({
      locale: "en",
      setLocale: (locale) => set({ locale }),
    }),
    { name: "learnable.locale" },
  ),
);

/**
 * Pages that follow the chosen language: the public site, sign-in, and every
 * student page. Lecturer, examiner, staff and admin pages, and the staff sign-in and password recovery, stay in English, so
 * no page mixes the two.
 */
export function isLocalizedPath(pathname: string): boolean {
  return !/^\/(lecturer|examiner|staff|admin|demo|login|forgot-password)(\/|$)/.test(pathname);
}
