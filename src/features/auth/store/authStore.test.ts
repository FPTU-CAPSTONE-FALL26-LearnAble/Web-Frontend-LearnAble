import { afterEach, describe, expect, it, vi } from "vitest";
import { practiceDraftKey } from "@/lib/practiceAnswerDrafts";
import { followSessionFromOtherTabs, useAuthStore } from "@/features/auth/store/authStore";

const lecturer = { id: "l1", fullName: "Lecturer One", email: "l@x.vn", role: "Lecturer" };
const student = { id: "s1", fullName: "Student One", email: "s@x.vn", role: "Student" };

/** What another tab leaves behind when someone signs in there. */
function signInElsewhere(user: typeof student) {
  localStorage.setItem("learnable.auth.user", JSON.stringify({ state: { user }, version: 0 }));
  window.dispatchEvent(
    new StorageEvent("storage", { key: "learnable.auth.user", storageArea: localStorage }),
  );
}

describe("followSessionFromOtherTabs", () => {
  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    useAuthStore.setState({ user: null });
  });

  it("adopts the user another tab signed in as and reports the change", async () => {
    useAuthStore.setState({ user: lecturer });
    const changed = vi.fn();
    const stop = followSessionFromOtherTabs(changed);
    signInElsewhere(student);
    await vi.waitFor(() => expect(changed).toHaveBeenCalledTimes(1));
    expect(useAuthStore.getState().user?.role).toBe("Student");
    stop();
  });

  it("purges unsent practice drafts on sign-out or an account change", () => {
    useAuthStore.setState({ user: student });
    const key = practiceDraftKey(student.id, "attempt-1")!;
    sessionStorage.setItem(key, "private draft");
    useAuthStore.getState().logout();
    expect(sessionStorage.getItem(key)).toBeNull();
    useAuthStore.setState({ user: student });
    sessionStorage.setItem(key, "private draft");
    useAuthStore.getState().setUser(lecturer as unknown as NonNullable<ReturnType<typeof useAuthStore.getState>["user"]>);
    expect(sessionStorage.getItem(key)).toBeNull();
  });

  it("leaves a tab with its own session tokens alone", async () => {
    useAuthStore.setState({ user: lecturer });
    sessionStorage.setItem("learnable.auth.tokens", "{}");
    const changed = vi.fn();
    const stop = followSessionFromOtherTabs(changed);
    signInElsewhere(student);
    await Promise.resolve();
    expect(changed).not.toHaveBeenCalled();
    expect(useAuthStore.getState().user?.role).toBe("Lecturer");
    stop();
  });
});
