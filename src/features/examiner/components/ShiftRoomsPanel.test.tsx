import { useState } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ShiftRoomsPanel, type ShiftRoomSummary } from "./ShiftRoomsPanel";
const rooms: ShiftRoomSummary[] = Array.from({ length: 20 }, (_, index) => ({ scheduleId: `r${index + 1}`, name: `Lab ${201 + index}`, status: index % 2 ? "Closed" : "Open", students: 10 + index, invigilators: 1, chief: index === 4 ? "Nguyễn Văn An" : `Lecturer ${index + 1}`, loading: false, failed: false }));
function view(items = rooms, initial = "r1") {
  const onSelect = vi.fn(); const onRetry = vi.fn();
  function Harness() { const [selected, setSelected] = useState(initial); return <ShiftRoomsPanel rooms={items} selectedId={selected} onSelect={(id) => { onSelect(id); setSelected(id); }} onRetry={onRetry} canAdd={false} onAdd={() => {}} isDraft={false} />; }
  render(<Harness />); return { onSelect, onRetry };
}
async function open() { await userEvent.click(screen.getByRole("button", { name: "Change room" })); return screen.getByRole("dialog", { name: "Choose an exam room" }); }
it("keeps all 20 room options hidden until the chooser is opened", async () => {
  view(); expect(screen.getByText("1 / 20")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /View room/ })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Previous room" })).toBeDisabled();
  const dialog = await open(); expect(within(dialog).getAllByRole("button", { name: /View room/ })).toHaveLength(20);
});
it("searches by room name and moves to the chosen room without keeping the long list open", async () => {
  const { onSelect } = view(); const dialog = await open();
  await userEvent.type(within(dialog).getByLabelText("Search rooms"), "220");
  expect(within(dialog).getAllByRole("button", { name: /View room/ })).toHaveLength(1);
  await userEvent.click(within(dialog).getByRole("button", { name: "View room Lab 220" }));
  expect(onSelect).toHaveBeenCalledWith("r20"); expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByText("20 / 20")).toBeInTheDocument(); expect(screen.getByRole("button", { name: "Next room" })).toBeDisabled();
  await userEvent.click(screen.getByRole("button", { name: "Previous room" }));
  expect(screen.getByText("19 / 20")).toBeInTheDocument();
});
it("finds a chief invigilator without Vietnamese accents", async () => {
  view(); const dialog = await open();
  await userEvent.type(within(dialog).getByLabelText("Search rooms"), "nguyen van an");
  expect(within(dialog).getAllByRole("button", { name: /View room/ })).toHaveLength(1);
  expect(within(dialog).getByRole("button", { name: "View room Lab 205" })).toBeInTheDocument();
});
it("filters status without changing the selected room and clears an empty result", async () => {
  const { onSelect } = view(); const dialog = await open();
  fireEvent.change(within(dialog).getByLabelText("Room status"), { target: { value: "Closed" } });
  expect(within(dialog).getByRole("status")).toHaveTextContent("10 of 20 rooms");
  await userEvent.type(within(dialog).getByLabelText("Search rooms"), "missing");
  expect(within(dialog).getByText("No rooms match your search.")).toBeInTheDocument(); expect(onSelect).not.toHaveBeenCalled();
  await userEvent.click(within(dialog).getByRole("button", { name: "Clear filters" }));
  expect(within(dialog).getByRole("status")).toHaveTextContent("20 of 20 rooms");
});
it("supports keyboard search, selection and focus return", async () => {
  view(); const user = userEvent.setup(); await open();
  const search = screen.getByLabelText("Search rooms"); await waitFor(() => expect(search).toHaveFocus());
  await user.type(search, "220"); await user.tab(); await user.tab();
  expect(screen.getByRole("button", { name: "View room Lab 220" })).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(screen.getByRole("heading", { name: "Lab 220" })).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole("button", { name: "Change room" })).toHaveFocus());
});
it("closes with Escape without changing rooms and resets search on reopening", async () => {
  const { onSelect } = view(); const user = userEvent.setup(); await open();
  await user.type(screen.getByLabelText("Search rooms"), "missing"); await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument(); expect(onSelect).not.toHaveBeenCalled();
  await open(); expect(screen.getByLabelText("Search rooms")).toHaveValue("");
});
it("shows failed rooms and allows retry without changing selection", async () => {
  const failed = rooms.map((room, index) => index === 3 ? { ...room, failed: true, students: null } : room);
  const { onRetry, onSelect } = view(failed); const dialog = await open();
  fireEvent.change(screen.getByLabelText("Room status"), { target: { value: "retry" } });
  expect(within(dialog).getByRole("status")).toHaveTextContent("1 of 20 rooms");
  await userEvent.click(within(dialog).getByRole("button", { name: "Retry room Lab 204" }));
  expect(onRetry).toHaveBeenCalledWith("r4"); expect(onSelect).not.toHaveBeenCalled();
});
it("keeps a single room simple without unnecessary selection controls", () => {
  view([rooms[0]]); expect(screen.getByRole("heading", { name: "Lab 201" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Change room" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Next room" })).not.toBeInTheDocument();
});
