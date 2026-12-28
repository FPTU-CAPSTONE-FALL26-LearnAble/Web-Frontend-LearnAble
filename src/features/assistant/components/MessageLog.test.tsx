import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import type { AssistantMessage } from "@/api/learningAssistant";
import { LATEST_ANSWER_ID, MessageLog } from "@/features/assistant/components/MessageLog";

const message = (overrides: Partial<AssistantMessage>): AssistantMessage => ({
  messageId: "m1",
  role: "assistant",
  text: "A tree is a graph.",
  sources: [],
  limitations: [],
  ...overrides,
}) as AssistantMessage;

const base = { pendingQuestion: null, emptyText: "Ask something", playingId: null };

it("shows the empty text before the first question", () => {
  render(<MessageLog {...base} messages={[]} />);
  expect(screen.getByText("Ask something")).toBeInTheDocument();
});

it("renders actions under answers only, and marks the latest answer", () => {
  render(
    <MessageLog
      {...base}
      messages={[
        message({ messageId: "q1", role: "user", text: "What is a tree?" }),
        message({ messageId: "a1" }),
      ]}
      renderActions={(m) => <button type="button">Actions for {m.messageId}</button>}
    />,
  );
  expect(screen.getByRole("button", { name: "Actions for a1" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Actions for q1" })).not.toBeInTheDocument();
  expect(document.getElementById(LATEST_ANSWER_ID)).not.toBeNull();
});

it("moves between messages with the arrow keys", async () => {
  render(
    <MessageLog
      {...base}
      messages={[message({ messageId: "q1", role: "user", text: "Q" }), message({ messageId: "a1" })]}
    />,
  );
  const articles = screen.getAllByRole("article");
  articles[0].focus();
  await userEvent.keyboard("{ArrowDown}");
  expect(articles[1]).toHaveFocus();
});

it("shows a waiting placeholder with a Stop button", async () => {
  const onStop = vi.fn();
  render(<MessageLog {...base} messages={[]} waiting onStop={onStop} />);
  expect(screen.getByText(/Searching your course materials/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Stop waiting for the answer" }));
  expect(onStop).toHaveBeenCalled();
});

it("shows a failed question as an alert with Retry", async () => {
  const onRetry = vi.fn();
  render(<MessageLog {...base} messages={[]} failure={{ message: "No answer came.", onRetry }} />);
  expect(screen.getByRole("alert")).toHaveTextContent("No answer came.");
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(onRetry).toHaveBeenCalled();
});
