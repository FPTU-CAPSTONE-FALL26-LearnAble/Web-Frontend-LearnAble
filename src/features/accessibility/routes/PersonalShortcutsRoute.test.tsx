import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiFailure } from "@/api/client";
import {
  createShortcut,
  deleteShortcut,
  getShortcutCatalog,
  getShortcuts,
  updateShortcut,
  type Shortcut,
  type ShortcutCatalog,
} from "@/api/shortcuts";
import { expectNoAxeViolations } from "@/shared/ui/testing/expectNoAxeViolations";
import { PersonalShortcutsRoute } from "./PersonalShortcutsRoute";

/** The deployed catalog spells keys as KeyboardEvent.code values. */
const catalog: ShortcutCatalog = {
  actions: [
    { code: "NEXT_QUESTION", name: "Next question", description: "Moves on." },
    { code: "PREVIOUS_QUESTION", name: "Previous question", description: "Moves back." },
    { code: "READ_FOCUSED_CONTENT", name: "Read focused content", description: null },
  ],
  keyCodes: ["KeyN", "KeyM", "KeyB", "KeyR", "Digit1", "Enter"],
  modifierOrder: ["Ctrl", "Alt", "Shift", "Meta"],
  reservedCombinations: [],
  requiresControlAltOrMeta: true,
};

const shortcut = (overrides: Partial<Shortcut>): Shortcut => ({
  shortcutId: "s-next",
  actionCode: "NEXT_QUESTION",
  keyCombination: "Ctrl+Alt+KeyN",
  isEnabled: true,
  updatedAt: "2026-12-01T09:00:00Z",
  eTag: '"1"',
  ...overrides,
});

vi.mock("@/api/shortcuts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/shortcuts")>();
  return {
    ...actual,
    getShortcutCatalog: vi.fn(),
    getShortcuts: vi.fn(),
    createShortcut: vi.fn(),
    updateShortcut: vi.fn(),
    deleteShortcut: vi.fn(),
  };
});

function view() {
  const router = createMemoryRouter([{ path: "/", element: <PersonalShortcutsRoute /> }]);
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

const rowOf = async (action: string) =>
  (await screen.findByRole("heading", { name: action })).closest("li")!;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getShortcutCatalog).mockResolvedValue(catalog);
  vi.mocked(getShortcuts).mockResolvedValue([
    shortcut({}),
    shortcut({ shortcutId: "s-prev", actionCode: "PREVIOUS_QUESTION", keyCombination: "Ctrl+KeyB", eTag: '"2"' }),
  ]);
  vi.mocked(createShortcut).mockImplementation(async (body) => shortcut({ shortcutId: "s-new", ...body }));
  vi.mocked(updateShortcut).mockImplementation(async (id, body) => shortcut({ shortcutId: id, ...body }));
  vi.mocked(deleteShortcut).mockResolvedValue(undefined);
});

describe("Personal keyboard shortcuts", { timeout: 30000 }, () => {
  it("lists every action with its current shortcut", async () => {
    const result = view();
    const next = await rowOf("Next question");
    expect(within(next).getByText("Ctrl+Alt+KeyN", { selector: ".sr-only" })).toBeInTheDocument();
    const read = await rowOf("Read focused content");
    expect(within(read).getByText("Not set")).toBeInTheDocument();
    expect(within(read).queryByRole("button", { name: "Reset" })).not.toBeInTheDocument();
    await expectNoAxeViolations(result.container);
  });

  it("records a key press in the backend's spelling and saves a new shortcut", async () => {
    const user = userEvent.setup();
    view();
    const read = await rowOf("Read focused content");
    const field = within(read).getByLabelText("New shortcut for Read focused content");
    await user.click(field);
    await user.keyboard("{Control>}{Alt>}r{/Alt}{/Control}");
    expect(field).toHaveValue("Ctrl+Alt+KeyR");
    expect(within(read).getByRole("status")).toHaveTextContent("Ctrl+Alt+KeyR is free.");
    await user.click(within(read).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(createShortcut).toHaveBeenCalledWith({
        actionCode: "READ_FOCUSED_CONTENT",
        keyCombination: "Ctrl+Alt+KeyR",
        isEnabled: true,
      }),
    );
  });

  it("explains a combination that cannot be used, next to the field", async () => {
    const user = userEvent.setup();
    const result = view();
    const next = await rowOf("Next question");
    const field = within(next).getByLabelText("New shortcut for Next question");
    const save = within(next).getByRole("button", { name: "Save" });

    await user.click(field);
    await user.keyboard("{Alt>}m{/Alt}");
    expect(within(next).getByRole("alert")).toHaveTextContent(/Hold Ctrl together with the key/);
    expect(field).toHaveAccessibleDescription(/Hold Ctrl together with the key/);

    await user.keyboard("{Control>}b{/Control}");
    expect(within(next).getByRole("alert")).toHaveTextContent("Ctrl+KeyB is already used by “Previous question”.");

    await user.keyboard("{Control>}{Alt>}n{/Alt}{/Control}");
    expect(within(next).queryByRole("alert")).not.toBeInTheDocument();
    expect(within(next).getByRole("status")).toHaveTextContent("is the current shortcut");

    await user.click(save);
    expect(updateShortcut).not.toHaveBeenCalled();
    await expectNoAxeViolations(result.container);
  });

  it("updates with the ETag and shows a refused save next to the field", async () => {
    const user = userEvent.setup();
    vi.mocked(updateShortcut).mockRejectedValueOnce(
      new ApiFailure({ kind: "server", status: 409 }, "Shortcuts cannot be changed while an exam session is running."),
    );
    view();
    const next = await rowOf("Next question");
    await user.click(within(next).getByLabelText("New shortcut for Next question"));
    await user.keyboard("{Control>}m{/Control}");
    await user.click(within(next).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(updateShortcut).toHaveBeenCalledWith(
        "s-next",
        { actionCode: "NEXT_QUESTION", keyCombination: "Ctrl+KeyM", isEnabled: true },
        '"1"',
      ),
    );
    expect(await within(next).findByRole("alert")).toHaveTextContent(/The shortcut could not be saved/);
  });

  it("turns a shortcut off without changing its keys, and resets it", async () => {
    const user = userEvent.setup();
    view();
    const next = await rowOf("Next question");
    await user.click(within(next).getByRole("checkbox", { name: "Turned on" }));
    await user.click(within(next).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(updateShortcut).toHaveBeenCalledWith(
        "s-next",
        { actionCode: "NEXT_QUESTION", keyCombination: "Ctrl+Alt+KeyN", isEnabled: false },
        '"1"',
      ),
    );
    await user.click(within(next).getByRole("button", { name: "Reset" }));
    await waitFor(() => expect(deleteShortcut).toHaveBeenCalledWith("s-next", '"1"'));
  });
});
