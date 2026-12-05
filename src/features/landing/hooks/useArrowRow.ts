import { useEffect, type RefObject } from "react";

/** Laid out on screen; jsdom has no layout, so there every element counts. */
const isShown = (element: HTMLElement) =>
  !element.closest("[hidden]") &&
  (element.getClientRects().length > 0 || typeof element.checkVisibility !== "function");

/** Controls in a row that ← and → step between: buttons and links, but not a field or an open panel's contents. */
function rowControls(row: HTMLElement) {
  return [...row.querySelectorAll<HTMLElement>("a[href], button:not([disabled])")].filter(
    (control) => !control.closest("section") && isShown(control),
  );
}

/**
 * ← and → move focus along a row of controls, Home and End to its ends, so the
 * header and the page menu can be crossed without Tab or a mouse. Keys pressed
 * in a field, a select, a radio group or an open panel keep their own meaning.
 */
export function useArrowRow(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const row = ref.current;
    if (!row) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      const target = event.target as HTMLElement;
      const controls = rowControls(row);
      const index = controls.indexOf(target);
      if (index === -1) return;
      const next =
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? controls.length - 1
            : (index + (event.key === "ArrowRight" ? 1 : -1) + controls.length) % controls.length;
      event.preventDefault();
      controls[next].focus();
    };
    row.addEventListener("keydown", onKeyDown);
    return () => row.removeEventListener("keydown", onKeyDown);
  }, [ref]);
}
