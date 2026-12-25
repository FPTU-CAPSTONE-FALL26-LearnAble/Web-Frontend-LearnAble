import { useMutation } from "@tanstack/react-query";
import { confirmFace, getCurrentUser, login, type User } from "@/api/auth";
import { tokenStore, type AuthTokens } from "@/lib/auth/tokenStore";
import { useAuthStore } from "@/features/auth/store/authStore";

/** Keeps the tokens of a sign-in that succeeded and finds out whose they are; without an answer they are dropped again. */
async function openSession(tokens: AuthTokens, remember: boolean): Promise<User> {
  tokenStore.set(tokens, remember);
  try {
    return await getCurrentUser();
  } catch (error) {
    tokenStore.clear();
    throw error;
  }
}

/** Signs in the student a face match found, for this tab only, as the student password form does. */
export async function signInWithFace(ticket: string): Promise<User> {
  const user = await openSession(await confirmFace(ticket), false);
  useAuthStore.getState().setUser(user);
  return user;
}

export function useLogin() {
  const setUser = useAuthStore((s) => s.setUser);
  return useMutation({
    mutationFn: async ({ remember, ...credentials }: { identifier: string; password: string; remember: boolean }) =>
      openSession(await login(credentials), remember),
    onSuccess: (user) => {
      setUser(user);
    },
  });
}
