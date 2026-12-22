import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";
import { DesktopHeroScreens } from "./DesktopHeroScreens";

afterEach(cleanup);

it("shows the ten main exam shortcuts only, traps focus and restores the trigger on Escape", async () => {
  const user = userEvent.setup();
  render(<DesktopHeroScreens language="en" />);
  const trigger = screen.getByRole("button", { name: "Main keyboard controls" });
  await user.click(trigger);
  const dialog = screen.getByRole("dialog", { name: "Desktop keyboard controls" });
  expect(within(dialog).getAllByRole("definition")).toHaveLength(10);
  expect(within(dialog).getByText("Hear the remaining time")).toBeVisible();
  expect(within(dialog).getByText("Hear option A–D without selecting it")).toBeVisible();
  expect(within(dialog).getByText("Choose the option being read")).toBeVisible();
  expect(within(dialog).getByText("Open submission confirmation")).toBeVisible();
  expect(within(dialog).queryByText("Run code or draw the diagram")).not.toBeInTheDocument();
  expect(within(dialog).queryByText("Hear essay word and character counts")).not.toBeInTheDocument();
  expect(within(dialog).queryByText("F8")).not.toBeInTheDocument();
  await user.tab(); await user.tab(); await user.tab({ shift: true });
  expect(dialog.contains(document.activeElement)).toBe(true);
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
});

it("uses Vietnamese explanations and closes by its labelled control", async () => {
  const user = userEvent.setup();
  render(<DesktopHeroScreens language="vi" />);
  await user.click(screen.getByRole("button", { name: "Phím điều khiển chính" }));
  const dialog = screen.getByRole("dialog", { name: "Phím điều khiển desktop" });
  expect(within(dialog).getByText("Nghe thời gian còn lại")).toBeVisible();
  expect(within(dialog).getByText("Đọc câu hỏi và toàn bộ đáp án")).toBeVisible();
  await user.click(within(dialog).getByRole("button", { name: "Đóng hướng dẫn bàn phím" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
