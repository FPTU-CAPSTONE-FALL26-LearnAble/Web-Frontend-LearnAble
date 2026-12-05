import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SubjectSearchPicker } from "./SubjectSearchPicker";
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
