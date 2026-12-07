import { create } from "zustand";
import { persist } from "zustand/middleware";

type Settings = { language: "en" | "vi" };
export const useQuestionTtsPreferences = create<Settings & { set: (value: Partial<Settings>) => void }>()(persist((set) => ({ language: "en", set }), { name: "learnable:question-tts-preferences", partialize: ({ language }) => ({ language }) }));
export function questionTtsInput() {
  const { language } = useQuestionTtsPreferences.getState();
  return { language };
}
