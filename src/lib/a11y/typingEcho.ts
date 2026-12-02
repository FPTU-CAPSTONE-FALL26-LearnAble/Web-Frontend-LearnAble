import { nameOf, kindOf } from "@/lib/a11y/actionFeedback";
import { playCue, speak, useFeedbackStore, type TypingEchoMode } from "@/lib/a11y/feedback";
import { onStudentFacingPage } from "@/lib/a11y/area";
import { asField, describeValue, isPassword, isText, sayChar, type Field } from "@/lib/a11y/spell";
import { vi } from "@/shared/strings/vi";

/**
 * Reads back what the student types, so they know the field holds "SE1237"
 * and not "SE1273", without seeing it.
 *
 * - Each character is said as it is typed ("S", "E", "1"…). Each one cuts off
 *   the one before, so fast typing never builds a queue.
 * - After a short pause, the whole entry is spelled once: "S E 1 2 3 7". Digits
 *   are always said one by one, so 1237 is never "one thousand two hundred…";
 *   longer runs of letters that make a word are said as a word, so an email
 *   reads "name at F P T dot E D U dot V N".
 * - In a sentence, a finished word is said when Space is typed, and the pause
 *   read-back is left out: spelling a paragraph would only get in the way.
 * - Deleting says what went: "7 deleted".
 * - A password is never read: each key plays a click, and the pause says how
 *   many characters there are.
 * - Alt+R reads the field you are in, at any time.
 *
 * Spoken only when "Read confirmations aloud" is on: a screen reader already
 * echoes typing by itself, and the two would talk over each other. Alt+R is
 * always answered, since the student asked for it. Nothing here runs on
 * lecturer, examiner, staff or admin pages (area.ts).
 */

const t = vi.app.feedback.typing;
const PAUSE_MS = 900;

/** The word that ends just before `end`, if the text there is a word. */
function wordBefore(value: string, end: number): string {
  const match = /[\p{L}\p{N}'-]+$/u.exec(value.slice(0, end));
  return match ? match[0] : "";
}

/** Starts reading back typing for the whole document. Mount once, near the root. */
export function listenForTyping(): () => void {
  const before = new WeakMap<Field, string>();
  let pauseTimer: number | undefined;

  const mode = (): TypingEchoMode => useFeedbackStore.getState().typingEcho;
  const optedOut = (field: Field) => field.closest("[data-feedback='self']") !== null;

  const onFocus = (event: FocusEvent) => {
    const field = asField(event.target);
    if (field) before.set(field, field.value);
  };

  const onInput = (event: Event) => {
    const field = asField(event.target);
    if (!field || !onStudentFacingPage()) return;
    const previous = before.get(field) ?? "";
    const current = field.value;
    before.set(field, current);
    // An input method still building a letter (Vietnamese Telex, for one) is not done yet.
    if ((event as InputEvent).isComposing) return;
    if (mode() === "off" || optedOut(field)) return;

    // What changed: the common start and end are cut away.
    let start = 0;
    while (start < previous.length && start < current.length && previous[start] === current[start]) start += 1;
    let end = 0;
    while (
      end < previous.length - start &&
      end < current.length - start &&
      previous[previous.length - 1 - end] === current[current.length - 1 - end]
    )
      end += 1;
    const added = current.slice(start, current.length - end);
    const removed = previous.slice(start, previous.length - end);

    window.clearTimeout(pauseTimer);
    const password = isPassword(field);
    const words = mode() === "both";

    if (password) {
      playCue("press");
    } else if (added.length === 1 && !removed) {
      // A finished word is more use than "space" in a sentence.
      const word = /\s/.test(added) && words ? wordBefore(current, start) : "";
      speak(word || sayChar(added), { interrupt: true });
    } else if (removed && !added) {
      speak(
        current === "" ? t.cleared : removed.length === 1 ? t.deleted(sayChar(removed)) : t.deletedMany(removed.length),
        { interrupt: true },
      );
    } else if (added) {
      // Pasted, filled in, or replaced: say the whole entry at once.
      speak(describeValue(field), { interrupt: true });
      return;
    }

    if (!words || !current) return;
    if (!password && isText(current)) return;
    pauseTimer = window.setTimeout(() => speak(describeValue(field)), PAUSE_MS);
  };

  // Alt+R: read the field you are in. The physical key, since Option+R types "®" on a Mac.
  const onKeyDown = (event: KeyboardEvent) => {
    if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.code !== "KeyR" || !onStudentFacingPage()) return;
    const field = asField(document.activeElement);
    if (!field) return;
    event.preventDefault();
    window.clearTimeout(pauseTimer);
    const name = nameOf(field);
    speak([name, kindOf(field), describeValue(field)].filter(Boolean).join(", "), { interrupt: true, force: true });
  };

  // Leaving the field ends its read-back.
  const onBlur = () => window.clearTimeout(pauseTimer);

  document.addEventListener("focusin", onFocus, true);
  document.addEventListener("focusout", onBlur, true);
  document.addEventListener("input", onInput, true);
  document.addEventListener("keydown", onKeyDown, true);
  return () => {
    window.clearTimeout(pauseTimer);
    document.removeEventListener("focusin", onFocus, true);
    document.removeEventListener("focusout", onBlur, true);
    document.removeEventListener("input", onInput, true);
    document.removeEventListener("keydown", onKeyDown, true);
  };
}
