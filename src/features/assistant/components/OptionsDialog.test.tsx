import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { OptionsDialog } from "@/features/assistant/components/OptionsDialog";

const base = {
  open: true,
  onOpenChange: () => {},
  autoRead: false,
  onAutoReadChange: () => {},
  handsFree: false,
  onHandsFreeChange: () => {},
  language: "vi-VN" as const,
  onLanguageChange: () => {},
  liveSupported: false,
  speechSupported: true,
};

it("uses switches, not native checkboxes, and reports changes", async () => {
  const onAutoReadChange = vi.fn();
  const onHandsFreeChange = vi.fn();
  render(<OptionsDialog {...base} onAutoReadChange={onAutoReadChange} onHandsFreeChange={onHandsFreeChange} />);
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  const switches = screen.getAllByRole("switch");
  expect(switches).toHaveLength(2);
  await userEvent.click(switches[0]);
  expect(onAutoReadChange).toHaveBeenCalledWith(true);
  await userEvent.click(switches[1]);
  expect(onHandsFreeChange).toHaveBeenCalledWith(true);
  expect(screen.getByRole("combobox")).toBeInTheDocument();
});

it("hides turn-based voice options when live voice is supported", () => {
  render(<OptionsDialog {...base} liveSupported />);
  expect(screen.getAllByRole("switch")).toHaveLength(1);
  expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
});

it("explains when voice is not supported at all", () => {
  render(<OptionsDialog {...base} speechSupported={false} />);
  expect(document.getElementById("assistant-voice-unsupported")).toBeInTheDocument();
  expect(screen.getAllByRole("switch")).toHaveLength(1);
});
