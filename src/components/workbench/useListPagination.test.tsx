import { fireEvent, render, screen } from "@testing-library/react";
import { useListPagination } from "./useListPagination";

function List({ rows, filter = "" }: { rows: string[]; filter?: string }) {
  const list = useListPagination(rows, filter, "Test list pages");
  return <><ul>{list.items.map(row => <li key={row}>{row}</li>)}</ul>{list.pagination}</>;
}

it("pages the filtered list and resets when filters change", () => {
  const rows = Array.from({ length: 23 }, (_, i) => `Row ${i + 1}`);
  const { rerender } = render(<List rows={rows} />);
  expect(screen.getAllByRole("listitem")).toHaveLength(10);
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(screen.getByText("Row 11")).toBeInTheDocument();
  expect(screen.queryByText("Row 1")).not.toBeInTheDocument();
  rerender(<List rows={rows} filter="new filter" />);
  expect(screen.getByText("Row 1")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
});

it("clamps after refreshed results shrink and hides controls for a short list", () => {
  const rows = Array.from({ length: 23 }, (_, i) => `Row ${i + 1}`);
  const { rerender } = render(<List rows={rows} />);
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  rerender(<List rows={rows.slice(0, 11)} />);
  expect(screen.getByText("Row 11")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  rerender(<List rows={rows.slice(0, 3)} />);
  expect(screen.getAllByRole("listitem")).toHaveLength(3);
  expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
});
