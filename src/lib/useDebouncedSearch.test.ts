import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SEARCH_DEBOUNCE_MS, useDebouncedSearch, useDebouncedValue } from "./useDebouncedSearch";

describe("useDebouncedValue", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("follows the value only after it has stopped changing", () => {
    const hook = renderHook(({ value }) => useDebouncedValue(value), { initialProps: { value: "" } });
    hook.rerender({ value: "a" });
    act(() => void vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1));
    hook.rerender({ value: "ab" });
    act(() => void vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1));
    expect(hook.result.current).toBe("");
    act(() => void vi.advanceTimersByTime(1));
    expect(hook.result.current).toBe("ab");
  });
});

describe("useDebouncedSearch", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("searches once, with the trimmed final keyword, after the typing pauses", () => {
    const onChange = vi.fn();
    const hook = renderHook(() => useDebouncedSearch(onChange));
    for (const typed of ["s", "se", " sets "]) {
      act(() => hook.result.current.setQuery(typed));
      act(() => void vi.advanceTimersByTime(100));
    }
    expect(hook.result.current.query).toBe(" sets ");
    expect(hook.result.current.search).toBe("");
    expect(onChange).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS));
    expect(hook.result.current.search).toBe("sets");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("sets");
  });

  it("searches at once on searchNow, and the pending timer does not search again", () => {
    const onChange = vi.fn();
    const hook = renderHook(() => useDebouncedSearch(onChange));
    act(() => hook.result.current.setQuery("java"));
    act(() => hook.result.current.searchNow());
    expect(hook.result.current.search).toBe("java");
    act(() => void vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS * 2));
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("clears the keyword when the box is emptied, and at once on reset", () => {
    const onChange = vi.fn();
    const hook = renderHook(() => useDebouncedSearch(onChange));
    act(() => hook.result.current.setQuery("java"));
    act(() => void vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS));
    act(() => hook.result.current.setQuery("   "));
    act(() => void vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS));
    expect(hook.result.current.search).toBe("");
    expect(onChange).toHaveBeenLastCalledWith("");

    act(() => hook.result.current.setQuery("python"));
    act(() => void vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS));
    act(() => hook.result.current.reset());
    expect(hook.result.current.query).toBe("");
    expect(hook.result.current.search).toBe("");
    expect(onChange).toHaveBeenCalledTimes(4);
  });

  it("does not report a change when only spaces were added", () => {
    const onChange = vi.fn();
    const hook = renderHook(() => useDebouncedSearch(onChange));
    act(() => hook.result.current.setQuery("java"));
    act(() => void vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS));
    act(() => hook.result.current.setQuery("java "));
    act(() => void vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS));
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
