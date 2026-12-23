/** Tab-scoped, unsent practice answers. Never stored in localStorage. */
const PREFIX = "learnable.practice.answer-draft.v1:";
let epoch = 0;

export const practiceDraftEpoch = () => epoch;
export const practiceDraftKey = (studentId: string, attemptId: string) =>
  studentId && attemptId ? `${PREFIX}${encodeURIComponent(studentId)}:${encodeURIComponent(attemptId)}` : null;

export function clearPracticeAnswerDraft(studentId: string, attemptId: string) {
  const key = practiceDraftKey(studentId, attemptId);
  if (!key) return;
  try { sessionStorage.removeItem(key); } catch { /* unavailable */ }
}

/** Called on account changes/sign-out; invalidates any in-flight writer too. */
export function clearPracticeAnswerDrafts() {
  epoch += 1;
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const key = sessionStorage.key(i);
      if (key?.startsWith(PREFIX)) sessionStorage.removeItem(key);
    }
  } catch { /* unavailable */ }
}
