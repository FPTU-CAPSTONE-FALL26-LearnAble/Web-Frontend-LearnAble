import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PersonAvatar, PersonOption } from "./PersonAvatar";
import { ChoiceField } from "./Fields";

function images(load: boolean) {
  vi.stubGlobal("Image", class extends EventTarget {
    complete = true;
    naturalWidth = load ? 100 : 0;
    crossOrigin: string | null = null;
    src = "";
  });
}

beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = () => false;
  HTMLElement.prototype.scrollIntoView = () => {};
});
afterEach(() => vi.unstubAllGlobals());

it("displays a supplied photo without duplicating the visible person's name for screen readers", async () => {
  images(true);
  const { container } = render(<PersonOption name="Tran Thi Lan" code="GV1" avatarUrl="/photos/lan.png" />);
  await waitFor(() => expect(container.querySelector("img")).toHaveAttribute("src", "/photos/lan.png"));
  expect(container.querySelector("img")).toHaveAttribute("alt", "");
  expect(container.querySelector('[data-slot="avatar"]')).toHaveAttribute("aria-hidden", "true");
  expect(screen.getByText("Tran Thi Lan · GV1")).toBeInTheDocument();
});

it("keeps initials for a missing or failed photo", () => {
  images(false);
  const { rerender, container } = render(<PersonAvatar name="  Nguyễn   Thị Lan " />);
  expect(screen.getByText("TL")).toBeInTheDocument();
  rerender(<PersonAvatar name="Nguyễn Thị Lan" avatarUrl="/broken.png" />);
  expect(screen.getByText("TL")).toBeInTheDocument();
  expect(container.querySelector("img")).toBeNull();
});

it("keeps the photo both in the choice list and in the selected value without changing the selected ID", async () => {
  images(true);
  const user = userEvent.setup();
  const onChange = vi.fn();
  const options = [{ value: "lec-1", label: "GV1 · Tran Thi Lan", leading: <PersonAvatar name="Tran Thi Lan" avatarUrl="/lan.png" /> }];
  const { rerender } = render(<ChoiceField label="Lecturer account" value="" options={options} onChange={onChange} />);
  await user.click(screen.getByRole("combobox", { name: "Lecturer account" }));
  const option = await screen.findByRole("option", { name: "GV1 · Tran Thi Lan" });
  await waitFor(() => expect(option.querySelector("img")).toHaveAttribute("src", "/lan.png"));
  await user.click(option);
  expect(onChange).toHaveBeenCalledWith("lec-1");
  rerender(<ChoiceField label="Lecturer account" value="lec-1" options={options} onChange={onChange} />);
  await waitFor(() => expect(screen.getByRole("combobox", { name: "Lecturer account" }).querySelector("img")).toHaveAttribute("src", "/lan.png"));
});
