import { renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useAssistantShortcuts } from "@/features/assistant/hooks/useAssistantShortcuts";

it("ignores a key event that carries no key, as browser autofill sends", () => {
  const handler = vi.fn();
  renderHook(() =>
    useAssistantShortcuts({
      newConversation: handler, toggleMode: handler, replay: handler, latestAnswer: handler, stop: handler, help: handler, talk: handler,
    }),
  );
  // No `key` and no `code`: a plain Event, with Ctrl held so the letter checks run.
  const event = Object.assign(new Event("keydown"), { ctrlKey: true, shiftKey: true });
  const errors: unknown[] = [];
  const onError = (e: ErrorEvent) => { errors.push(e.error); e.preventDefault(); };
  window.addEventListener("error", onError);
  window.dispatchEvent(event);
  window.removeEventListener("error", onError);
  expect(errors).toEqual([]);
  expect(handler).not.toHaveBeenCalled();
});
