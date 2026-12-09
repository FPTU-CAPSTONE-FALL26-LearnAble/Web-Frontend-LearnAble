import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ChatComposer } from "@/features/assistant/components/ChatComposer";

it("sends the question without asking the student about a web search", async () => {
  const onSend = vi.fn();
  render(<ChatComposer pending={false} enabled onSend={onSend} />);
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  expect(screen.queryByLabelText(/Web search topic/)).not.toBeInTheDocument();
  await userEvent.type(screen.getByLabelText("Your question"), "What is a tree?{Enter}");
  expect(onSend).toHaveBeenCalledWith("What is a tree?");
  expect(screen.getByLabelText("Your question")).toHaveValue("");
});
