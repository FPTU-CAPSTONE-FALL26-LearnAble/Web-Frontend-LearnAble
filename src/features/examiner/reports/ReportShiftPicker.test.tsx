import { render, screen, fireEvent } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ReportShiftPicker } from "./ReportShiftPicker";
it("opens all shifts and searches by name with keyboard selection", () => {
  const onChange = vi.fn();
  render(
    <ReportShiftPicker
      value="a"
      onChange={onChange}
      shifts={[
        {
          id: "a",
          examName: "CSD201 Final",
          startsAt: "2026-12-05T01:00:00Z",
          examSubjectId: "e",
          shiftId: "s",
          rooms: 1,
        },
        {
          id: "b",
          examName: "SWP490 Final",
          startsAt: "2026-12-06T01:00:00Z",
          examSubjectId: "e2",
          shiftId: "s2",
          rooms: 2,
        },
      ]}
    />,
  );
  const input = screen.getByRole("combobox", { name: "Graded shift" });
  fireEvent.focus(input);
  expect(screen.getAllByRole("option")).toHaveLength(2);
  fireEvent.change(input, { target: { value: "swp" } });
  expect(screen.getAllByRole("option")).toHaveLength(1);
  fireEvent.keyDown(input, { key: "Enter" });
  expect(onChange).toHaveBeenCalledWith("b");
  expect(input).toHaveAttribute("aria-expanded", "false");
});
