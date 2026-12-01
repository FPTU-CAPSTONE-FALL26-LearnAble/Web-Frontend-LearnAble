import { create } from "zustand";
import { persist } from "zustand/middleware";
import { isStudentFacingPath } from "@/lib/a11y/area";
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
 * Pages that follow the chosen language: the student-facing ones (area.ts).
 * Lecturer, examiner, staff and admin pages, and the staff sign-in and
 * password recovery, stay in English, so no page mixes the two.
 */
export const isLocalizedPath = isStudentFacingPath;
