import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ChatComposer } from "@/features/assistant/components/ChatComposer";

it("sends the question with the web topic the student typed", async () => {
  const onSend = vi.fn();
  render(<ChatComposer pending={false} enabled onSend={onSend} />);
  await userEvent.type(screen.getByLabelText("Your question"), "What is a tree?");
  await userEvent.type(screen.getByLabelText("Web search topic (optional)"), "tree data structure{Enter}");
  expect(onSend).toHaveBeenCalledWith("What is a tree?", "tree data structure");
  expect(screen.getByLabelText("Web search topic (optional)")).toHaveValue("");
});

it("sends no topic when the field is empty", async () => {
  const onSend = vi.fn();
  render(<ChatComposer pending={false} enabled onSend={onSend} />);
  await userEvent.type(screen.getByLabelText("Your question"), "What is a tree?{Enter}");
  expect(onSend).toHaveBeenCalledWith("What is a tree?", undefined);
});

it("refuses a topic the Backend would reject and says why", async () => {
  const onSend = vi.fn();
  render(<ChatComposer pending={false} enabled onSend={onSend} />);
  await userEvent.type(screen.getByLabelText("Your question"), "Who am I?");
  await userEvent.type(screen.getByLabelText("Web search topic (optional)"), "student 20231234{Enter}");
  expect(onSend).not.toHaveBeenCalled();
  expect(screen.getByRole("alert")).toHaveTextContent("Use 3 to 240 characters");
});
