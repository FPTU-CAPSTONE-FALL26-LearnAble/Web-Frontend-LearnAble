import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PlantUmlAnswer } from "./PlantUmlAnswer";
const renderer = vi.hoisted(() => vi.fn());
vi.mock("@/lib/plantUml", () => ({ plantUmlRenderer: renderer }));
const source = "@startuml\nAlice -> Bob: Hello\n@enduml";
function show(text = source) {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><PlantUmlAnswer source={text} /></QueryClientProvider>);
}
beforeEach(() => {
  renderer.mockReset();
  URL.createObjectURL = vi.fn(() => "blob:diagram-preview");
  URL.revokeObjectURL = vi.fn();
});
it("shows the diagram as an image and releases its URL on unmount", async () => {
  renderer.mockResolvedValue({ status: "ok", svg: new Blob(["<svg/>"], { type: "image/svg+xml" }) });
  const view = show();
  expect(await screen.findByRole("img", { name: "Submitted PlantUML diagram" })).toHaveAttribute("src", "blob:diagram-preview");
  expect(screen.getByRole("link", { name: "Open full-size diagram" })).toHaveAttribute("href", "blob:diagram-preview");
  expect(screen.getByText(/Alice -> Bob: Hello/)).not.toBeVisible();
  fireEvent.click(screen.getByText("View PlantUML code"));
  expect(screen.getByText(/Alice -> Bob: Hello/)).toBeVisible();
  view.unmount();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:diagram-preview");
});
it("shows submitted code for syntax errors without losing the answer", async () => {
  renderer.mockResolvedValue({ status: "error", line: 3, message: "Syntax error" });
  show();
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("line 3"));
  expect(screen.getByText(/Alice -> Bob: Hello/)).toBeVisible();
});
it("retries an unavailable preview", async () => {
  renderer.mockResolvedValueOnce({ status: "unavailable" }).mockResolvedValueOnce({ status: "ok", svg: new Blob(["<svg/>"]) });
  show();
  fireEvent.click(await screen.findByRole("button", { name: "Retry preview" }));
  expect(await screen.findByRole("img")).toBeInTheDocument();
  await waitFor(() => expect(renderer).toHaveBeenCalledTimes(2));
});
it("does not render an empty answer", () => {
  show(" ");
  expect(screen.getByText("No diagram was submitted.")).toBeInTheDocument();
  expect(renderer).not.toHaveBeenCalled();
});
