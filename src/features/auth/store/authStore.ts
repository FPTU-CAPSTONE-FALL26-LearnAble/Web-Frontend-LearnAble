import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { User } from "@/api/auth";
import { TOKEN_KEY, tokenStore } from "@/lib/auth/tokenStore";
import { clearPracticeAnswerDrafts } from "@/lib/practiceAnswerDrafts";

const USER_KEY = "learnable.auth.user";

interface AuthState {
  user: User | null;
  setUser: (user: User) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      setUser: (user) => {
        if (get().user?.id && get().user?.id !== user.id) clearPracticeAnswerDrafts();
        set({ user });
      },
      logout: () => {
        clearPracticeAnswerDrafts();
        tokenStore.clear();
        set({ user: null });
      },
    }),
    { name: USER_KEY },
  ),
);

/**
 * Signing in as someone else in another tab replaces the tokens this tab sends
 * (they are shared through localStorage) while this tab still shows the
 * previous person's pages, which then call endpoints the new role may not use.
 * Follow the other tab: adopt its user, so the role guards move this tab to
 * the right area, and tell the caller to drop the previous person's data.
 *
 * A tab signed in without "remember me" keeps its own tokens in sessionStorage
 * and is left alone.
 */
export function followSessionFromOtherTabs(onUserChanged: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.storageArea !== localStorage || event.key !== USER_KEY) return;
    if (sessionStorage.getItem(TOKEN_KEY) !== null) return;
    const before = useAuthStore.getState().user?.id ?? null;
    void Promise.resolve(useAuthStore.persist.rehydrate()).then(() => {
      if ((useAuthStore.getState().user?.id ?? null) !== before) {
        clearPracticeAnswerDrafts();
        onUserChanged();
      }
    });
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

export function isAuthenticated(): boolean {
  return tokenStore.get() !== null;
}
