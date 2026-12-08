import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";
import { ReadingSelect } from "./ReadingSelect";

const subjects = [
  "All subjects (12)",
  "CSD201 — Data Structures (2)",
  "ENG111 — Elementary English (1)",
  "GDQ101 — Giáo dục quốc phòng (1)",
  "MAD101 — Discrete Mathematics (3)",
  "PRO192 — Object-Oriented Programming (2)",
  "SWR302 — Software Testing (1)",
  "SWT301 — Software Requirements (2)",
].map((label, index) => ({ value: `s${index}`, label }));

function Field({ options, onChange = () => {} }: { options: typeof subjects; onChange?: (value: string) => void }) {
  const [value, setValue] = useState("s0");
  return (
    <main>
      <label htmlFor="subject">Subject</label>
      <ReadingSelect
        id="subject"
        label="Subject"
        value={value}
        options={options}
        fieldClassName="min-h-14 w-full"
        aria-describedby="subject-hint"
        onChange={(next) => {
          setValue(next);
          onChange(next);
        }}
      />
      <p id="subject-hint">Pick the subject to read.</p>
    </main>
  );
}

beforeAll(() => {
  HTMLElement.prototype.scrollIntoView = () => {};
});

describe("ReadingSelect", () => {
  it("stays the browser's own select while the list is short", async () => {
    const onChange = vi.fn();
    render(<Field options={subjects.slice(0, 4)} onChange={onChange} />);
    const field = screen.getByRole("combobox", { name: "Subject" });
    expect(field.tagName).toBe("SELECT");
    expect(field).toHaveAccessibleDescription("Pick the subject to read.");
    await userEvent.selectOptions(field, "s2");
    expect(onChange).toHaveBeenCalledWith("s2");
  });

  it("opens a long list on a labelled search box and reads the active option as the student moves", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    const { baseElement } = render(<Field options={subjects} onChange={onChange} />);
    const field = screen.getByRole("combobox", { name: "Subject" });
    expect(field).toHaveTextContent("All subjects (12)");
    expect(field).toHaveAccessibleDescription("Pick the subject to read.");

    // Opened from the keyboard, with the focus put in the search box.
    field.focus();
    await user.keyboard("{Enter}");
    const search = screen.getByRole("combobox", { name: "Search Subject" });
    expect(search).toHaveFocus();
    expect(screen.getAllByRole("option")).toHaveLength(subjects.length);
    await expectNoAxeViolations(baseElement);

    await user.type(search, "software");
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
      "SWR302 — Software Testing (1)",
      "SWT301 — Software Requirements (2)",
    ]);
    expect(screen.getByRole("status")).toHaveTextContent("2 options");
    expect(search).toHaveAttribute("aria-activedescendant", screen.getAllByRole("option")[0].id);
    await user.keyboard("{ArrowDown}");
    expect(search).toHaveFocus();
    expect(search).toHaveAttribute("aria-activedescendant", screen.getAllByRole("option")[1].id);

    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenCalledWith("s7");
    expect(field).toHaveTextContent("SWT301 — Software Requirements (2)");
    expect(field).toHaveFocus();
  });

  it("says when nothing matches and gives the focus back on Escape", async () => {
    const user = userEvent.setup();
    render(<Field options={subjects} />);
    const field = screen.getByRole("combobox", { name: "Subject" });
    await user.click(field);
    await user.type(screen.getByRole("combobox", { name: "Search Subject" }), "zzz");
    expect(screen.getByRole("status")).toHaveTextContent("Nothing matches “zzz”.");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(field).toHaveFocus();
    expect(field).toHaveTextContent("All subjects (12)");
  });
});
