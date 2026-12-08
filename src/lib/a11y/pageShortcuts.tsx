import { useEffect, useRef, useState } from "react";

/**
 * The keys of a student page, one rule on every page:
 *
 *   1–9         choose the thing with that number on the page (a paper, an attempt, an action)
 *   a letter    press the control that shows that letter (the reader's K, J, L…)
 *   Backspace   go back one level
 *   other keys  the page's own (`/` to search, N and P to change page)
 *
 * A number or letter chooses the element marked `data-shortcut`, by pressing it as
 * Enter would, so a key never does anything a visible control does not.
 * No key fires while typing, with a modifier held, or with a dialog open.
 */

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

/** The attributes of a control a number key chooses. */
export const shortcut = (key: number | string | null) =>
  key === null ? {} : { "data-shortcut": String(key), "aria-keyshortcuts": String(key) };

export function usePageShortcuts(bindings: Record<string, (() => void) | undefined> = {}) {
  const latest = useRef(bindings);
  useEffect(() => {
    latest.current = bindings;
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTyping(event.target)) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;

      const run = latest.current[event.key.length === 1 ? event.key.toLowerCase() : event.key];
      if (run) {
        event.preventDefault();
        run();
        return;
      }
      // A number or a letter a control carries presses that control.
      if (!/^[a-z0-9]$/i.test(event.key)) return;
      const target = document.querySelector<HTMLElement>(`[data-shortcut="${event.key.toUpperCase()}"]`);
      if (!target) return;
      event.preventDefault();
      // A control that is switched off says so itself when reached; the key does not press it.
      if (target.matches(":disabled, [aria-disabled='true']")) return;
      target.focus();
      target.click();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}

/** The key of a control, drawn in front of its name. Screen readers get it from `aria-keyshortcuts`. */
export function KeyBadge({ value }: { value: number | string }) {
  return (
    <kbd
      aria-hidden
      className="flex size-10 shrink-0 items-center justify-center rounded-md border-2 border-current font-mono text-xl font-extrabold"
    >
      {value}
    </kbd>
  );
}

/**
 * Whether anything on the page carries a number key right now, so the key bar
 * only promises "1–9" on a page that has something to choose.
 */
export function useNumberedItems(): boolean {
  const [present, setPresent] = useState(false);
  // Watched, not read once: what is numbered depends on data that arrives later.
  useEffect(() => {
    const read = () => setPresent(document.querySelector("[data-shortcut]") !== null);
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-shortcut"] });
    return () => observer.disconnect();
  }, []);
  return present;
}
