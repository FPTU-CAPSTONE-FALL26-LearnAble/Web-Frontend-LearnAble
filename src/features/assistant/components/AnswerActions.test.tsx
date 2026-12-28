import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import type { AssistantMessage } from "@/api/learningAssistant";
import { AnswerActions } from "@/features/assistant/components/AnswerActions";

const announce = vi.hoisted(() => vi.fn());
vi.mock("@/shared/a11y/announcer", () => ({ announce }));

const message = { messageId: "a1", role: "assistant", text: "A tree is a graph.", sources: [], limitations: [] } as unknown as AssistantMessage;

it("copies the answer and says so, or says how to copy it by hand", async () => {
  const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("denied"));
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  render(<AnswerActions message={message} />);
  const copy = screen.getByRole("button", { name: "Copy answer" });
  await userEvent.click(copy);
  expect(writeText).toHaveBeenCalledWith("A tree is a graph.");
  await waitFor(() => expect(announce).toHaveBeenCalledWith("Answer copied"));
  await userEvent.click(copy);
  await waitFor(() => expect(announce).toHaveBeenLastCalledWith(expect.stringMatching(/Could not copy/), { assertive: true }));
});

it("offers a simpler explanation only where it is given the action", async () => {
  const onSimpler = vi.fn();
  const { rerender } = render(<AnswerActions message={message} />);
  expect(screen.queryByRole("button", { name: "Simpler explanation" })).not.toBeInTheDocument();
  rerender(<AnswerActions message={message} onSimpler={onSimpler} />);
  await userEvent.click(screen.getByRole("button", { name: "Simpler explanation" }));
  expect(onSimpler).toHaveBeenCalled();
});
