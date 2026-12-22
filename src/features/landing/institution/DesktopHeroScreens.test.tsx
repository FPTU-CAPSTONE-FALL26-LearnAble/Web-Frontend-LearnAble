import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DesktopHeroScreens } from "./DesktopHeroScreens";

afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

it("exchanges real cards on pointer movement, focus and touch without a zoom copy", () => {
  const { container } = render(<DesktopHeroScreens language="en" />);
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
  expect(container.querySelectorAll(".desktop-hero-card")).toHaveLength(3);
  expect(container.querySelector(".desktop-hero-geometry")).not.toBeInTheDocument();
  const keyboard = screen.getByRole("button", { name: /^Keyboard controls/ });
  fireEvent.mouseEnter(container.querySelector(".desktop-hero-stage")!);
  fireEvent.mouseMove(keyboard, { clientX: 100, clientY: 100 });
  expect(keyboard).toHaveAttribute("aria-pressed", "true");
  expect(container.querySelector(".desktop-hero-stage")).toHaveAttribute("data-front", "keyboard");
  expect(container.querySelector(".desktop-hero-inspector")).not.toBeInTheDocument();
  expect(keyboard).toHaveTextContent("Hear the question");
  fireEvent.mouseLeave(container.querySelector(".desktop-hero-stage")!);
  expect(keyboard).toHaveAttribute("aria-pressed", "true");
  const light = screen.getByRole("button", { name: /^Light exam view/ });
  fireEvent.mouseMove(light, { clientX: 200, clientY: 100 });
  expect(light).toHaveAttribute("aria-pressed", "true");
  act(() => keyboard.focus());
  expect(keyboard).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(light);
  expect(light).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(keyboard);
  expect(keyboard).toHaveAttribute("aria-pressed", "true");
  // Layout-generated mouseenter events alone must not reshuffle the stack.
  fireEvent.mouseEnter(light);
  expect(keyboard).toHaveAttribute("aria-pressed", "true");
  fireEvent.mouseMove(light, { clientX: 202, clientY: 101 });
  expect(keyboard).toHaveAttribute("aria-pressed", "true");
});

it("cycles every six seconds, pauses during interaction and supports explicit pause", () => {
  vi.useFakeTimers();
  const { container } = render(<DesktopHeroScreens language="en" />);
  const stage = container.querySelector(".desktop-hero-stage")!;
  act(() => vi.advanceTimersByTime(6000));
  expect(stage).toHaveAttribute("data-front", "exam");
  fireEvent.mouseEnter(stage);
  act(() => vi.advanceTimersByTime(12000));
  expect(stage).toHaveAttribute("data-front", "exam");
  fireEvent.mouseLeave(stage);
  act(() => vi.advanceTimersByTime(6000));
  expect(stage).toHaveAttribute("data-front", "keyboard");
  fireEvent.click(screen.getByRole("button", { name: "Pause screen rotation" }));
  act(() => vi.advanceTimersByTime(12000));
  expect(stage).toHaveAttribute("data-front", "keyboard");
  fireEvent.click(screen.getByRole("button", { name: "Resume screen rotation" }));
  act(() => vi.advanceTimersByTime(6000));
  expect(stage).toHaveAttribute("data-front", "contrast");
});

it("does not auto-rotate with reduced motion and retains Vietnamese labels", () => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  const { container } = render(<DesktopHeroScreens language="vi" />);
  act(() => vi.advanceTimersByTime(18000));
  expect(container.querySelector(".desktop-hero-stage")).toHaveAttribute("data-front", "contrast");
  expect(screen.getByRole("button", { name: "Dừng tự chuyển màn hình" })).toBeDisabled();
  expect(screen.getByRole("button", { name: /^Hướng dẫn bàn phím/ })).toHaveTextContent("Nghe câu hỏi");
});
