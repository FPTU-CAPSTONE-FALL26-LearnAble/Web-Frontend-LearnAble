import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ChatComposer, type Dictation } from "@/features/assistant/components/ChatComposer";

const base = { pending: false, enabled: true, onVoice: () => {} };

it("sends the question without asking the student about a web search", async () => {
  const onSend = vi.fn();
  render(<ChatComposer {...base} onSend={onSend} />);
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  expect(screen.queryByLabelText(/Web search topic/)).not.toBeInTheDocument();
  await userEvent.type(screen.getByLabelText("Your question"), "What is a tree?{Enter}");
  expect(onSend).toHaveBeenCalledWith("What is a tree?");
  expect(screen.getByLabelText("Your question")).toHaveValue("");
});

it("puts dictated words in the box for the student to check, without sending them", async () => {
  const onSend = vi.fn();
  let deliver: (text: string) => void = () => {};
  const dictation: Dictation = { listening: false, start: vi.fn((onText) => (deliver = onText)), stop: vi.fn() };
  render(<ChatComposer {...base} onSend={onSend} dictation={dictation} />);
  await userEvent.type(screen.getByLabelText("Your question"), "Explain");
  await userEvent.click(screen.getByRole("button", { name: "Dictate" }));
  expect(dictation.start).toHaveBeenCalled();
  deliver("binary trees");
  expect(await screen.findByDisplayValue("Explain binary trees")).toBeInTheDocument();
  expect(onSend).not.toHaveBeenCalled();
});

it("opens voice, or says why voice is not available", async () => {
  const onVoice = vi.fn();
  const { rerender } = render(<ChatComposer {...base} onSend={() => {}} onVoice={onVoice} />);
  await userEvent.click(screen.getByRole("button", { name: "Voice" }));
  expect(onVoice).toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "Dictate" })).not.toBeInTheDocument();

  rerender(<ChatComposer {...base} onSend={() => {}} onVoice={onVoice} voiceUnavailable="No voice here." />);
  expect(screen.getByRole("button", { name: "Voice" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Voice" })).toHaveAccessibleDescription("No voice here.");
});
