import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createCodingTestCase, type CodingTestCaseDraft } from "../model";
import { CodingTestCases } from "./CodingTestCases";

function Editor({ initial = [createCodingTestCase(true), createCodingTestCase(false)] }: { initial?: CodingTestCaseDraft[] }) {
  const [cases, setCases] = useState(initial);
  return <CodingTestCases cases={cases} maximum="4" onChange={setCases} />;
}

it("starts compact and opens only the newly added case", async () => {
  const user = userEvent.setup();
  render(<Editor />);
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: /Test case 1 Public/ }));
  await user.type(screen.getByLabelText("Test case 1 input"), "1 2");
  await user.click(screen.getByRole("button", { name: "Add test case" }));
  expect(screen.getByRole("button", { name: /Test case 1 Public/ })).toHaveAttribute("aria-expanded", "false");
  expect(screen.getByLabelText("Test case 3 input")).toBeVisible();
  expect(screen.getAllByRole("textbox")).toHaveLength(2);
  await user.click(screen.getByRole("button", { name: /Test case 1 Public/ }));
  expect(screen.getByLabelText("Test case 1 input")).toHaveValue("1 2");
});

it("edits actual points, flags an invalid total and keeps at least two cases", async () => {
  const user = userEvent.setup();
  render(<Editor />);
  await user.click(screen.getByRole("button", { name: /Test case 2 Hidden/ }));
  const points = screen.getByLabelText("Test case 2 points");
  expect(points).toHaveValue(2);
  await user.clear(points);
  expect(screen.getByText("Enter at least 0.01 points, using at most 2 decimal places.")).toBeInTheDocument();
  await user.type(points, "3");
  expect(screen.getByRole("alert")).toHaveTextContent("must add up to 4 question points");
  await user.click(screen.getByRole("button", { name: /Test case 1 Public/ }));
  await user.clear(screen.getByLabelText("Test case 1 points"));
  await user.type(screen.getByLabelText("Test case 1 points"), "1");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.getByText("1 point")).toBeInTheDocument();
  expect(screen.getByText("3 points")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Remove test case 2" })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Add test case" }));
  expect(screen.getByLabelText("Test case 3 points")).toHaveValue(0);
  await user.click(screen.getByRole("button", { name: "Remove test case 3" }));
  expect(within(screen.getByRole("list")).getAllByRole("listitem")).toHaveLength(2);
});

it("can distribute the question points after adding a case", async () => {
  render(<Editor />);
  await userEvent.click(screen.getByRole("button", { name: "Add test case" }));
  await userEvent.click(screen.getByRole("button", { name: "Distribute equally" }));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.getByText("1.34 points")).toBeInTheDocument();
  expect(screen.getAllByText("1.33 points")).toHaveLength(2);
});

it("stops adding at twenty cases", () => {
  render(<Editor initial={Array.from({ length: 20 }, (_, index) => createCodingTestCase(index === 0))} />);
  expect(screen.getByRole("button", { name: "Add test case" })).toBeDisabled();
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
});
