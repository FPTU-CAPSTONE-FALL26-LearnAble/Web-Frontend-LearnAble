import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SubjectSearchSelect } from "./SubjectSearchSelect";

const subjects = [
  { subjectId: "csd", subjectCode: "CSD201", subjectNameEn: "Data Structures and Algorithms" },
  { subjectId: "vn", subjectCode: "VIE101", subjectNameEn: "Tiếng Việt" },
];

it("opens all subjects, searches without accents and chooses a subject", async () => {
  const change = vi.fn();
  const user = userEvent.setup();
  render(<SubjectSearchSelect subjects={subjects} value="csd" onChange={change} />);
  const trigger = screen.getByRole("combobox", { name: "Subject" });
  expect(trigger).toHaveTextContent("CSD201");
  await user.click(trigger);
  expect(screen.getAllByRole("option")).toHaveLength(2);
  await user.type(screen.getByRole("textbox", { name: "Search subjects by code or name" }), "tieng viet");
  expect(screen.getAllByRole("option")).toHaveLength(1);
  await user.keyboard("{ArrowDown}{Enter}");
  expect(change).toHaveBeenCalledWith("vn");
  expect(trigger).toHaveAttribute("aria-expanded", "false");
  expect(trigger).toHaveFocus();
});

it("shows an empty search and preserves the selected subject when dismissed", async () => {
  const change = vi.fn();
  const user = userEvent.setup();
  render(<SubjectSearchSelect subjects={subjects} value="csd" onChange={change} />);
  const trigger = screen.getByRole("combobox", { name: "Subject" });
  await user.click(trigger);
  await user.type(screen.getByRole("textbox", { name: "Search subjects by code or name" }), "missing");
  expect(screen.getByRole("status")).toHaveTextContent("No matching subjects.");
  await user.keyboard("{Escape}");
  expect(trigger).toHaveTextContent("CSD201");
  expect(change).not.toHaveBeenCalled();
});

it("keeps the saved subject locked when editing", () => {
  render(<SubjectSearchSelect subjects={subjects} value="csd" onChange={vi.fn()} disabled />);
  expect(screen.getByRole("combobox", { name: "Subject" })).toBeDisabled();
});

it("selects a search match with Enter without submitting the exam form", async () => {
  const submit = vi.fn((event: React.FormEvent) => event.preventDefault());
  const change = vi.fn();
  const user = userEvent.setup();
  render(<form onSubmit={submit}><SubjectSearchSelect subjects={subjects} value="" onChange={change} /></form>);
  await user.click(screen.getByRole("combobox", { name: "Subject" }));
  await user.type(screen.getByRole("textbox", { name: "Search subjects by code or name" }), "CSD201{Enter}");
  expect(change).toHaveBeenCalledWith("csd");
  expect(submit).not.toHaveBeenCalled();
});
