import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";
import { ChoiceField, RequiredFieldsNote, SEARCHABLE_CHOICES_FROM, TextField } from "./Fields";

const subjects = [
  { value: "all", label: "All subjects" },
  { value: "s1", label: "AAL301 · Advanced Algorithms" },
  { value: "s2", label: "ACC101 · Financial Accounting" },
  { value: "s3", label: "CHN111 · Elementary Chinese" },
  { value: "s4", label: "CSD201 · Data Structures and Algorithms" },
  { value: "s5", label: "ENG111 · Elementary English" },
  { value: "s6", label: "GDQ101 · Giáo dục quốc phòng" },
  { value: "s7", label: "SWR302 · Software Testing" },
];

function Field({ onChange = () => {}, options = subjects }: { onChange?: (value: string) => void; options?: typeof subjects }) {
  const [value, setValue] = useState("all");
  return (
    <ChoiceField
      label="Subject"
      value={value}
      options={options}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = () => false;
  HTMLElement.prototype.setPointerCapture = () => {};
  HTMLElement.prototype.releasePointerCapture = () => {};
  HTMLElement.prototype.scrollIntoView = () => {};
});

describe("ChoiceField", () => {
  it("opens a long list on a search box, narrows it as the user types, and chooses with the keyboard", async () => {
    expect(subjects.length).toBeGreaterThanOrEqual(SEARCHABLE_CHOICES_FROM);
    const onChange = vi.fn();
    const user = userEvent.setup();
    const { baseElement } = render(<Field onChange={onChange} />);
    const field = screen.getByRole("combobox", { name: "Subject" });
    expect(field).toHaveTextContent("All subjects");

    await user.click(field);
    const search = screen.getByRole("combobox", { name: "Search Subject" });
    expect(search).toHaveFocus();
    expect(screen.getAllByRole("option")).toHaveLength(subjects.length);
    expect(screen.getByRole("option", { name: "All subjects" })).toHaveAttribute("aria-selected", "true");
    await expectNoAxeViolations(baseElement);

    // Accents and case are ignored, and the code is searched as well as the name.
    await user.type(search, "giao duc");
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["GDQ101 · Giáo dục quốc phòng"]);
    await user.clear(search);
    await user.type(search, "algorithms");
    expect(screen.getAllByRole("option")).toHaveLength(2);

    await user.keyboard("{ArrowDown}");
    expect(search).toHaveFocus();
    expect(search).toHaveAttribute("aria-activedescendant", screen.getAllByRole("option")[1].id);
    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenCalledWith("s4");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(field).toHaveTextContent("CSD201 · Data Structures and Algorithms");
    expect(field).toHaveFocus();
  });

  it("chooses with a click, says when nothing matches, and closes on Escape without changing the value", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Field onChange={onChange} />);
    const field = screen.getByRole("combobox", { name: "Subject" });
    await user.click(field);
    await user.type(screen.getByRole("combobox", { name: "Search Subject" }), "zzz");
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("No option matches “zzz”.");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();

    // The search starts empty again each time the list opens.
    await user.click(field);
    expect(screen.getByRole("combobox", { name: "Search Subject" })).toHaveValue("");
    await user.click(within(screen.getByRole("listbox", { name: "Subject" })).getByRole("option", { name: "SWR302 · Software Testing" }));
    expect(onChange).toHaveBeenCalledWith("s7");
    expect(field).toHaveTextContent("SWR302 · Software Testing");
  });

  it("keeps a short list as a plain select, with no search box", async () => {
    const user = userEvent.setup();
    render(<Field options={subjects.slice(0, 3)} />);
    await user.click(screen.getByRole("combobox", { name: "Subject" }));
    expect(screen.getAllByRole("option")).toHaveLength(3);
    expect(screen.queryByRole("combobox", { name: "Search Subject" })).not.toBeInTheDocument();
  });
});

describe("required fields", () => {
  it("shows a red asterisk that screen readers skip, and marks the field aria-required", async () => {
    const { container } = render(
      <form>
        <RequiredFieldsNote />
        <TextField label="Topic name" required value="" onChange={() => {}} />
        <ChoiceField label="Subject" required value="" options={["A", "B"]} onChange={() => {}} />
        <TextField label="Description" value="" onChange={() => {}} />
      </form>,
    );
    // The asterisk is not part of the accessible name.
    expect(screen.getByLabelText("Topic name")).toHaveAttribute("aria-required", "true");
    expect(screen.getByRole("combobox", { name: "Subject" })).toHaveAttribute("aria-required", "true");
    expect(screen.getByLabelText("Description")).not.toHaveAttribute("aria-required");
    const marks = container.querySelectorAll("[data-required-mark]");
    expect(marks).toHaveLength(2);
    for (const mark of marks) {
      expect(mark).toHaveAttribute("aria-hidden", "true");
      expect(mark).toHaveClass("text-destructive", "after:content-['*']");
    }
    expect(screen.getByText(/are required/)).toHaveTextContent("Fields marked *with an asterisk are required.");
    await expectNoAxeViolations(container);
  });
});
