import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SubjectSearchPicker } from "./SubjectSearchPicker";
import { useState } from "react";
import { Field } from "../workflow/PreparationShell";
it("shows the selected subject immediately inside a form label without reopening search", async () => {
  function Picker() {
    const [value, setValue] = useState("");
    return <Field label="Subject"><SubjectSearchPicker subjects={[{ subjectId: "csd", subjectCode: "CSD201", subjectNameEn: "Data Structures" }]} value={value} disabled={false} onChange={setValue} /></Field>;
  }
  const user = userEvent.setup();
  render(<Picker />);
  const input = screen.getByRole("combobox", { name: "Subject" });
  await user.click(input);
  await user.click(screen.getByRole("option", { name: /CSD201/ }));
  expect(input).toHaveValue("CSD201 · Data Structures");
  expect(input).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
});
it("filters subjects by typing and selects a matching subject with Enter", async () => {
  const user = userEvent.setup(); const change = vi.fn();
  render(<SubjectSearchPicker subjects={[{ subjectId: "csd", subjectCode: "CSD201", subjectNameEn: "Data Structures" }, { subjectId: "db", subjectCode: "DBI202", subjectNameEn: "Databases" }]} value="" disabled={false} onChange={change} />);
  await user.type(screen.getByRole("combobox", { name: "Subject" }), "structures");
  expect(screen.getByRole("option", { name: "CSD201 · Data Structures" })).toBeInTheDocument();
  expect(screen.queryByRole("option", { name: /DBI202/ })).not.toBeInTheDocument();
  await user.keyboard("{Enter}");
  expect(change).toHaveBeenCalledWith("csd");
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
});
