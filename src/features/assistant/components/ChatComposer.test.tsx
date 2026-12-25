import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ChatComposer, type Dictation } from "@/features/assistant/components/ChatComposer";

const base = { pending: false, enabled: true };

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

it("shows Call mode in Send's place until something is typed", async () => {
  const onCallMode = vi.fn();
  render(<ChatComposer {...base} onSend={() => {}} onCallMode={onCallMode} />);
  expect(screen.queryByRole("button", { name: "Send" })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Call mode" }));
  expect(onCallMode).toHaveBeenCalled();
  await userEvent.type(screen.getByLabelText("Your question"), "Why?");
  expect(screen.getByRole("button", { name: "Send" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Call mode" })).not.toBeInTheDocument();
  expect(screen.getByLabelText("Your question")).toHaveFocus();
});

it("keeps Send when there is no Call mode to offer", () => {
  render(<ChatComposer {...base} onSend={() => {}} />);
  expect(screen.getByRole("button", { name: "Send" })).toBeInTheDocument();
});

it("keeps Dictate in view, greyed out with the reason, when the browser cannot recognise speech", () => {
  render(<ChatComposer {...base} onSend={() => {}} />);
  const dictate = screen.getByRole("button", { name: "Dictate" });
  expect(dictate).toBeDisabled();
  expect(dictate).toHaveAccessibleDescription("Dictation needs a browser with speech recognition, such as Chrome or Edge.");
});

it("while dictating, shows Stop dictating and Send in place of Call mode", () => {
  const dictation: Dictation = { listening: true, start: vi.fn(), stop: vi.fn() };
  render(<ChatComposer {...base} onSend={() => {}} dictation={dictation} onCallMode={() => {}} />);
  expect(screen.getByRole("button", { name: "Stop dictating" })).toBeEnabled();
  expect(screen.queryByRole("button", { name: "Call mode" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
});
