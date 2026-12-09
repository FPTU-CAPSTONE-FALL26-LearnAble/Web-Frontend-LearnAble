import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { StudentQuestion } from "@/api/assessmentAttempt";
import { PracticePlayer } from "./PracticePlayer";

const shortcuts = vi.hoisted(() => ({
  list: [] as { actionCode: string; keyCombination: string; isEnabled: boolean }[],
}));
vi.mock("@/api/shortcuts", () => ({ getShortcuts: () => Promise.resolve(shortcuts.list) }));
vi.mock("@/api/gestureConfig", () => ({
  getGestureConfig: () =>
    Promise.resolve({
      isEnabled: true,
      preferredHand: "Any",
      confidenceThreshold: 0.7,
      holdDurationMs: 0,
      cooldownMs: 1200,
      requireRelease: false,
      settingId: "s",
      version: 1,
      updatedAt: null,
      eTag: "e",
      bindings: [{ gestureCode: "OPEN_PALM", actionCode: "NEXT_ITEM", isEnabled: true }],
    }),
}));

const question = (id: string, position: number): StudentQuestion => ({
  attemptQuestionId: id,
  questionType: "Single",
  position,
  content: `Question ${position}`,
  maxWords: null,
  audio: null,
  images: [],
  answerFormat: null,
  options: [
    { optionId: `${id}-a`, position: 1, label: "A", content: "First", audio: null },
    { optionId: `${id}-b`, position: 2, label: "B", content: "Second", audio: null },
  ],
});

function renderPlayer() {
  const save = vi.fn().mockResolvedValue({ acceptedRevision: 1 });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <PracticePlayer
          title="Practice"
          candidate={{ id: "student-1", name: "Student" }}
          attemptId="attempt-1"
          storageScope={`input-${Math.random()}`}
          questions={[question("q1", 1), question("q2", 2)]}
          stored={[]}
          deadline={null}
          save={save}
          submit={vi.fn().mockResolvedValue(undefined)}
          onSubmitted={vi.fn()}
          codeRunSessionId={null}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { save };
}

const press = (code: string, mods: Partial<KeyboardEventInit> = {}) =>
  fireEvent.keyDown(window, { code, key: code, ...mods });

describe("practice player keyboard and gestures", () => {
  beforeEach(() => {
    shortcuts.list = [];
    sessionStorage.clear();
  });

  it("opens Options on Keyboard and gestures with F1, listing the gestures in force", async () => {
    renderPlayer();
    await screen.findByRole("button", { name: "Gesture input" });
    press("F1");
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Show or hide this list")).toBeInTheDocument();
    expect(within(dialog).getByText("Open palm")).toBeInTheDocument();
    expect(within(dialog).getByText("Closed fist held for 5 seconds")).toBeInTheDocument();
    press("F1");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("opens the submit confirmation with Ctrl+Shift+Enter", async () => {
    renderPlayer();
    await screen.findByRole("button", { name: "Gesture input" });
    press("Enter", { ctrlKey: true, shiftKey: true });
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("moves and answers with the student's own shortcuts", async () => {
    shortcuts.list = [
      { actionCode: "NEXT_QUESTION", keyCombination: "Ctrl+Alt+KeyN", isEnabled: true },
      { actionCode: "TOGGLE_OPTION_B", keyCombination: "Ctrl+Alt+KeyB", isEnabled: true },
    ];
    const { save } = renderPlayer();
    await screen.findByRole("button", { name: "Gesture input" });
    await waitFor(() => {
      press("KeyN", { ctrlKey: true, altKey: true });
      expect(screen.getByText("Question 1")).toBeInTheDocument();
    });
    press("KeyB", { ctrlKey: true, altKey: true });
    await waitFor(() => expect(screen.getByRole("radio", { name: /Second/ })).toBeChecked());
    await waitFor(() => expect(save).toHaveBeenCalled());
  });

  it("stays on the keyboard and says so when the camera cannot start", async () => {
    renderPlayer();
    const toggle = await screen.findByRole("button", { name: "Gesture input" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(toggle);
    expect(await screen.findByText("Camera recognition is unavailable. Use the keyboard.")).toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-pressed", "false");
  });
});
