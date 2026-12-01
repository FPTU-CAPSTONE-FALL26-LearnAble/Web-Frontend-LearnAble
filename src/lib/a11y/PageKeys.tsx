import { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { vi } from "@/shared/strings/vi";

/** Where the layout shows the current page's keys, next to the keys that work everywhere. */
export const PAGE_KEYS_SLOT = "page-keys";
/** Where the layout shows the current page's keys that open another page. */
export const PAGE_NAV_SLOT = "page-nav-keys";

export type KeyHint = readonly [key: string, label: string];

export function KeyHints({ keys }: { keys: readonly KeyHint[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-6 gap-y-2">
      {keys.map(([key, label]) => (
        <li key={label} className="flex items-center gap-2">
          <kbd className="rounded-md bg-primary px-2 py-1 font-mono font-bold text-primary-foreground">
            {key}
          </kbd>
          {label}
        </li>
      ))}
    </ul>
  );
}

/**
 * The current page's own keys, shown in the layout's bottom bar. Keys that
 * move or act within the page go under "Move on this page"; keys that open
 * another page (`navigation`) go under "Change page", so a student can tell
 * the two kinds apart. Without that bar (a page rendered on its own) they are
 * shown in place.
 */
export function PageKeys({
  keys,
  navigation = [],
}: {
  keys: readonly KeyHint[];
  navigation?: readonly KeyHint[];
}) {
  const [slots, setSlots] = useState<{ page: HTMLElement | null; nav: HTMLElement | null } | undefined>(undefined);
  useLayoutEffect(
    () =>
      setSlots({
        page: document.getElementById(PAGE_KEYS_SLOT),
        nav: document.getElementById(PAGE_NAV_SLOT),
      }),
    [],
  );
  if (slots === undefined) return null;
  if (slots.page) {
    return (
      <>
        {createPortal(<KeyHints keys={keys} />, slots.page)}
        {navigation.length && slots.nav ? createPortal(<KeyHints keys={navigation} />, slots.nav) : null}
      </>
    );
  }
  return (
    <aside aria-label={vi.app.keys.label} className="border-t-2 border-border pt-3 text-base">
      <KeyHints keys={[...navigation, ...keys]} />
    </aside>
  );
}
