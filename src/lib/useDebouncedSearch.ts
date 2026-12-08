import { useCallback, useEffect, useRef, useState } from "react";

/** How long a search box waits after the last keystroke before it searches. */
export const SEARCH_DEBOUNCE_MS = 350;

/** `value`, but only once it has stopped changing for `delayMs`. */
export function useDebouncedValue<T>(value: T, delayMs = SEARCH_DEBOUNCE_MS): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

/**
 * State for a search box that searches as the user types.
 *
 * `query` is what the box shows and follows every keystroke. `search` is the
 * trimmed keyword to filter or request with: it follows `query` after a pause,
 * at once on `searchNow()` (Enter or a Search button) and on `reset()`.
 * `onChange` runs each time `search` really changes, which is where a paged
 * list goes back to its first page.
 */
export function useDebouncedSearch(onChange?: (search: string) => void, delayMs = SEARCH_DEBOUNCE_MS) {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const applied = useRef("");
  const listener = useRef(onChange);
  useEffect(() => {
    listener.current = onChange;
  });

  const apply = useCallback((value: string) => {
    const next = value.trim();
    if (next === applied.current) return;
    applied.current = next;
    setSearch(next);
    listener.current?.(next);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => apply(query), delayMs);
    return () => clearTimeout(timer);
  }, [query, delayMs, apply]);

  const searchNow = useCallback(() => apply(query), [apply, query]);
  const reset = useCallback(() => {
    setQuery("");
    apply("");
  }, [apply]);

  return { query, setQuery, search, searchNow, reset };
}
