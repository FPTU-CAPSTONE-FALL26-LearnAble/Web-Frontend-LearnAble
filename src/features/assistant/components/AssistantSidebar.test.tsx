import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import type { AssistantConversation } from "@/api/learningAssistant";
import { AssistantSidebar } from "@/features/assistant/components/AssistantSidebar";
import { vi as strings } from "@/shared/strings/vi";

const conversation = (id: string, title: string) =>
  ({ conversationId: id, courseId: "c1", title, updatedAt: "2026-12-01T10:00:00Z" }) as AssistantConversation;

const setup = (overrides: Partial<React.ComponentProps<typeof AssistantSidebar>> = {}) => {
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
      newButton={null}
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
};

it("describes the title, starts a conversation and opens shortcuts", async () => {
  const h = setup();
  const title = screen.getByRole("heading", { level: 1, name: strings.assistant.title });
  expect(title).toHaveAccessibleDescription(strings.assistant.intro);
  await userEvent.click(screen.getByRole("button", { name: strings.assistant.newConversation }));
  expect(h.onNewConversation).toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: new RegExp(strings.assistant.shortcuts.open) }));
  expect(h.onOpenShortcuts).toHaveBeenCalled();
});

it("opens and deletes a conversation with always-visible icon buttons", async () => {
  const h = setup();
  await userEvent.click(screen.getByRole("button", { name: strings.assistant.openConversation("Graphs") }));
  expect(h.onSelect).toHaveBeenCalledWith("b");
  await userEvent.click(screen.getByRole("button", { name: strings.assistant.deleteConversationFor("Trees") }));
  expect(h.onDelete).toHaveBeenCalledWith(expect.objectContaining({ conversationId: "a" }));
  await userEvent.click(screen.getByRole("button", { name: strings.assistant.deleteAll }));
  expect(h.onDeleteAll).toHaveBeenCalled();
});

it("shows the empty state without Delete all", () => {
  setup({ conversations: [] });
  expect(screen.getByText(strings.assistant.historyEmpty)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: strings.assistant.deleteAll })).not.toBeInTheDocument();
});

it("shows loading and retries a failed load", async () => {
  const h = setup({ conversations: undefined, isError: true, isPending: true });
  expect(screen.getByRole("status")).toHaveTextContent(strings.assistant.historyLoading);
  await userEvent.click(screen.getByRole("button", { name: strings.common.retry }));
  expect(h.onRetry).toHaveBeenCalled();
});
