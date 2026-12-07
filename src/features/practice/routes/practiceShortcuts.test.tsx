import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { createMemoryRouter, RouterProvider } from "react-router";
import { studentPracticeHandlers } from "@/mocks/studentPractice";
import { LiveRegion } from "@/shared/a11y/LiveRegion";
import { PracticeAttemptRoute } from "./PracticeAttemptRoute";

Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect ??= () => new DOMRect();

/** The student's own shortcuts, as the deployed /me/shortcuts spells them. */
const saved = [
  { actionCode: "NEXT_QUESTION", keyCombination: "Ctrl+Alt+KeyN" },
  { actionCode: "PREVIOUS_QUESTION", keyCombination: "Ctrl+Alt+KeyP" },
  { actionCode: "TOGGLE_OPTION_A", keyCombination: "Alt+Digit1" },
  { actionCode: "TOGGLE_OPTION_B", keyCombination: "Alt+Digit2" },
].map((item, index) => ({
  shortcutId: `s-${index}`,
  ...item,
  isEnabled: true,
  createdAt: null,
  updatedAt: null,
  eTag: `"${index}"`,
}));

const server = setupServer(
  ...studentPracticeHandlers,
  http.get("*/me/shortcuts", () => HttpResponse.json({ success: true, message: null, data: saved, errors: null })),
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterAll(() => server.close());

const OPEN = "7b000000-0000-4000-8000-000000000001";

function renderAttempt() {
  const router = createMemoryRouter([{ path: "/practice/:sessionId", element: <PracticeAttemptRoute /> }], {
    initialEntries: [`/practice/${OPEN}`],
  });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
      <LiveRegion />
    </QueryClientProvider>,
  );
}

describe("student shortcuts in practice", { timeout: 30000 }, () => {
  beforeEach(() => sessionStorage.clear());

  it("moves between questions and answers with the student's own keys", async () => {
    const user = userEvent.setup();
    renderAttempt();
    await screen.findByRole("button", { name: /Question 1/ }, { timeout: 3000 });
    // Wait for the shortcuts to arrive before pressing them.
    await vi.waitFor(async () => {
      await user.keyboard("{Control>}{Alt>}n{/Alt}{/Control}");
      expect(screen.getByRole("heading", { level: 2, name: /Question 1/ })).toBeInTheDocument();
    });

    // Single choice: Alt+1 selects option A.
    await user.keyboard("{Alt>}1{/Alt}");
    expect(await screen.findByRole("radio", { name: /new/ })).toBeChecked();
    expect(await screen.findByText("Saved", {}, { timeout: 3000 })).toBeInTheDocument();

    // Multiple response: Alt+1 and Alt+2 toggle options A and B.
    await user.keyboard("{Control>}{Alt>}n{/Alt}{/Control}");
    expect(await screen.findByRole("heading", { level: 2, name: /Question 2/ })).toBeInTheDocument();
    await user.keyboard("{Alt>}1{/Alt}{Alt>}2{/Alt}{Alt>}1{/Alt}");
    expect(screen.getByRole("checkbox", { name: /public/ })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: /private/ })).toBeChecked();

    await user.keyboard("{Control>}{Alt>}p{/Alt}{/Control}");
    expect(await screen.findByRole("heading", { level: 2, name: /Question 1/ })).toBeInTheDocument();
  });

  it("lists the student's shortcuts under Keyboard and gestures, opened with F1", async () => {
    const user = userEvent.setup();
    renderAttempt();
    await screen.findByRole("button", { name: /Question 1/ }, { timeout: 3000 });
    await vi.waitFor(async () => {
      await user.keyboard("{F1}");
      const list = await screen.findByRole("table", { name: /Keyboard shortcuts/ }, { timeout: 200 });
      expect(within(list).getByRole("row", { name: /Next question/ })).toHaveTextContent(/Ctrl.*Alt.*N/);
    });
    const list = screen.getByRole("table", { name: /Keyboard shortcuts/ });
    expect(within(list).getByRole("row", { name: /Choose option A/ })).toHaveTextContent(/Alt.*1/);
    expect(within(list).getByRole("row", { name: /Show or hide this list/ })).toHaveTextContent("F1");

    // F1 again closes the list.
    await user.keyboard("{F1}");
    expect(screen.queryByRole("table", { name: /Keyboard shortcuts/ })).not.toBeInTheDocument();
  });

  it("pauses answering while the submit confirmation is open", async () => {
    const user = userEvent.setup();
    renderAttempt();
    await user.click(await screen.findByRole("button", { name: /Question 1/ }, { timeout: 3000 }));
    await user.click(screen.getByRole("button", { name: "Open options" }));
    await user.click(await screen.findByRole("button", { name: /Go to submission page/ }));
    await screen.findByRole("dialog", { name: "Submit this practice attempt?" });
    // Option B: the mock server keeps the answer an earlier test gave (option A).
    await user.keyboard("{Alt>}2{/Alt}");
    await user.keyboard("{Escape}");
    expect(screen.getByRole("radio", { name: /create/ })).not.toBeChecked();
    // Once it is closed, the same keys answer again.
    await user.keyboard("{Alt>}2{/Alt}");
    expect(screen.getByRole("radio", { name: /create/ })).toBeChecked();
  });
});
