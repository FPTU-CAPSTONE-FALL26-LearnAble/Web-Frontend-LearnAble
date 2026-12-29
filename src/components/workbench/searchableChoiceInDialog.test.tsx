import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import { ChoiceField } from "@/components/workbench/Fields";
import { FormDialog } from "@/features/admin/components/AdminSurfaces";

const departments = ["AI", "BA", "CS", "DM", "DS", "GD", "IB", "SE"].map((code) => ({
  value: code,
  label: `${code} department`,
}));

function DepartmentForm() {
  const [value, setValue] = useState("");
  return (
    <FormDialog
      open
      onOpenChange={vi.fn()}
      title="New account"
      description="Create an account"
      submitLabel="Create account"
      pending={false}
      errors={[]}
      onSubmit={vi.fn()}
    >
      <ChoiceField label="Department" value={value} options={departments} onChange={setValue} />
    </FormDialog>
  );
}

// The dialog and the list must share one copy of Radix's layer and focus code. With two copies
// installed (see package-lock.json) the dialog blocks the mouse on the list and takes focus back.
it("lets a long list inside a dialog be searched and chosen from with the mouse", async () => {
  const user = userEvent.setup();
  render(<DepartmentForm />);

  await user.click(screen.getByRole("combobox", { name: "Department" }));
  const search = await screen.findByRole("combobox", { name: "Search Department" });
  await waitFor(() => expect(search).toHaveFocus());

  await user.keyboard("cs");
  await user.click(screen.getByRole("option", { name: "CS department" }));
  expect(screen.getByRole("combobox", { name: "Department" })).toHaveTextContent("CS department");
});
