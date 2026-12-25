import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import type { AssistantConversation } from "@/api/learningAssistant";
import { AssistantSidebar } from "@/features/assistant/components/AssistantSidebar";

const conversation = (id: string, title: string) =>
  ({ conversationId: id, courseId: "c1", courseName: null, title, updatedAt: "2026-12-01T10:00:00Z" }) as AssistantConversation;

function setup(overrides: Partial<Parameters<typeof AssistantSidebar>[0]> = {}) {
  const handlers = {
    onNewConversation: vi.fn(),
    onRetry: vi.fn(),
    onSelect: vi.fn(),
    onDelete: vi.fn(),
    onDeleteAll: vi.fn(),
    onOpenShortcuts: vi.fn(),
  };
  render(
    <AssistantSidebar
      conversations={[conversation("a", "Trees"), conversation("b", "Graphs")]}
      courses={[{ courseId: "c1", name: "Data Structures" }]}
      courseId="c1"
      isPending={false}
      isError={false}
      selectedId="a"
      {...handlers}
      {...overrides}
    />,
  );
  return handlers;
}

it("starts a conversation and opens the shortcuts", async () => {
  const h = setup();
  await userEvent.click(screen.getByRole("button", { name: "New conversation" }));
  expect(h.onNewConversation).toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: /Keyboard shortcuts/ }));
  expect(h.onOpenShortcuts).toHaveBeenCalled();
});

it("opens and deletes conversations with buttons that are always shown", async () => {
  const h = setup();
  const history = screen.getByRole("navigation", { name: "Conversation history" });
  expect(within(history).getByRole("button", { name: "Open conversation: Trees" })).toHaveAttribute("aria-current", "true");
  await userEvent.click(within(history).getByRole("button", { name: "Open conversation: Graphs" }));
  expect(h.onSelect).toHaveBeenCalledWith("b");
  await userEvent.click(within(history).getByRole("button", { name: "Delete conversation: Trees" }));
  expect(h.onDelete).toHaveBeenCalledWith(expect.objectContaining({ conversationId: "a" }));
  await userEvent.click(within(history).getByRole("button", { name: "Delete all conversations" }));
  expect(h.onDeleteAll).toHaveBeenCalled();
});

it("says when there are no conversations, without Delete all", () => {
  setup({ conversations: [] });
  expect(screen.getByText("No conversations yet")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Delete all conversations" })).not.toBeInTheDocument();
});
