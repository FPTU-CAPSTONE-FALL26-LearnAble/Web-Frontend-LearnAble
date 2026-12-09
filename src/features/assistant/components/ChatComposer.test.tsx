import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ChatComposer } from "@/features/assistant/components/ChatComposer";

const webSearch = () =>
  screen.getByRole("checkbox", { name: "Also search the web when the course materials are not enough" });

it("keeps to the course materials unless the student allows a web search", async () => {
  const onSend = vi.fn();
  render(<ChatComposer pending={false} enabled onSend={onSend} />);
  expect(webSearch()).not.toBeChecked();
  expect(webSearch()).toHaveAccessibleDescription(/course materials are always searched first/);
  expect(screen.queryByLabelText(/Web search topic/)).not.toBeInTheDocument();
  await userEvent.type(screen.getByLabelText("Your question"), "What is a tree?{Enter}");
  expect(onSend).toHaveBeenCalledWith("What is a tree?", false);
});

it("sends the web search choice with every question until it is turned off", async () => {
  const onSend = vi.fn();
  render(<ChatComposer pending={false} enabled onSend={onSend} />);
  // The label is part of the target, not only the small box.
  await userEvent.click(screen.getByText("Also search the web when the course materials are not enough"));
  expect(webSearch()).toBeChecked();
  await userEvent.type(screen.getByLabelText("Your question"), "What is Marxist philosophy?{Enter}");
  expect(onSend).toHaveBeenLastCalledWith("What is Marxist philosophy?", true);
  await userEvent.type(screen.getByLabelText("Your question"), "And dialectics?{Enter}");
  expect(onSend).toHaveBeenLastCalledWith("And dialectics?", true);
  await userEvent.click(webSearch());
  await userEvent.type(screen.getByLabelText("Your question"), "Thanks{Enter}");
  expect(onSend).toHaveBeenLastCalledWith("Thanks", false);
});
