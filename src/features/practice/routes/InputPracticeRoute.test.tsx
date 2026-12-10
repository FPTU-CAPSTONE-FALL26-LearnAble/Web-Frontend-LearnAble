import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { onAnnounce } from "@/shared/a11y/announcer";
import { InputPracticeRoute } from "./InputPracticeRoute";

const settings = vi.hoisted(() => ({
  shortcuts: [] as { actionCode: string; keyCombination: string; isEnabled: boolean }[],
  gesturesEnabled: true,
}));
vi.mock("@/api/shortcuts", () => ({ getShortcuts: () => Promise.resolve(settings.shortcuts) }));
vi.mock("@/api/gestureConfig", () => ({
  getGestureConfig: () =>
    Promise.resolve({
      isEnabled: settings.gesturesEnabled,
      preferredHand: "Either",
      confidenceThreshold: 0.7,
      holdDurationMs: 0,
      cooldownMs: 1200,
      requireRelease: false,
      settingId: "s",
      version: 1,
      updatedAt: null,
      eTag: "e",
      bindings: [
        { gestureCode: "OPEN_PALM", actionCode: "NEXT_ITEM", isEnabled: true },
        { gestureCode: "THUMB_DOWN", actionCode: "PREVIOUS_ITEM", isEnabled: true },
        { gestureCode: "TWO_FINGERS", actionCode: "TOGGLE_OPTION_B", isEnabled: true },
      ],
    }),
}));

let spoken: string[] = [];
let stopListening = () => {};
beforeEach(() => {
  spoken = [];
  stopListening = onAnnounce((message) => spoken.push(message));
  settings.shortcuts = [
    { actionCode: "NEXT_QUESTION", keyCombination: "Ctrl+ArrowRight", isEnabled: true },
    { actionCode: "PREVIOUS_QUESTION", keyCombination: "Ctrl+ArrowLeft", isEnabled: true },
    { actionCode: "TOGGLE_OPTION_C", keyCombination: "Ctrl+Digit3", isEnabled: true },
    { actionCode: "READ_FOCUSED_CONTENT", keyCombination: "Alt+KeyR", isEnabled: true },
  ];
  settings.gesturesEnabled = true;
});
afterEach(() => stopListening());

async function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <main>
        <InputPracticeRoute studentId={`student-${Math.random()}`} />
      </main>
    </QueryClientProvider>,
  );
  await screen.findByRole("table", { name: "Actions and their controls" });
}

const feedback = () => screen.getByRole("region", { name: "Last action recognised" });
const lastAnnouncement = () => spoken[spoken.length - 1];
const press = (code: string, modifiers: Partial<Record<"ctrlKey" | "altKey" | "shiftKey", boolean>> = {}) =>
  fireEvent.keyDown(document.body, { code, ...modifiers });
const rowOf = (action: string) => screen.getByRole("rowheader", { name: new RegExp(`^${action}`) }).closest("tr") as HTMLElement;

describe("InputPracticeRoute", () => {
  it("lists each action with its keyboard keys and hand gesture", async () => {
    await renderPage();

    expect(within(rowOf("Next question")).getByText("Ctrl + Right arrow")).toBeInTheDocument();
    expect(within(rowOf("Next question")).getByText("Open palm")).toBeInTheDocument();
    expect(within(rowOf("Choose option B")).getByText("Not set")).toBeInTheDocument();
    expect(within(rowOf("Choose option B")).getByText("Two fingers")).toBeInTheDocument();
    expect(within(rowOf("Submit the practice")).getByText("Ctrl + Shift + Enter")).toBeInTheDocument();
    expect(within(rowOf("Submit the practice")).getByText("Closed fist held for 5 seconds")).toBeInTheDocument();
    expect(within(feedback()).getByText(/No action yet/)).toBeInTheDocument();
  });

  it("moves between the mock questions with the student's keys and announces each action", async () => {
    await renderPage();
    expect(screen.getByText("Which planet is closest to the Sun?")).toBeInTheDocument();

    press("ArrowRight", { ctrlKey: true });

    expect(await screen.findByText("What is 7 × 6?")).toBeInTheDocument();
    expect(within(feedback()).getByText("Next question")).toBeInTheDocument();
    expect(within(feedback()).getByText("Keyboard")).toBeInTheDocument();
    expect(within(feedback()).getByText("(Ctrl + Right arrow)")).toBeInTheDocument();
    expect(lastAnnouncement()).toBe("Next question, by Keyboard. Now on question 2 of 3.");
    expect(within(rowOf("Next question")).getByText("Last used")).toBeInTheDocument();

    press("ArrowLeft", { ctrlKey: true });
    expect(await screen.findByText("Which planet is closest to the Sun?")).toBeInTheDocument();
    expect(lastAnnouncement()).toBe("Previous question, by Keyboard. Now on question 1 of 3.");
    // The earlier action moves to the recent list.
    const recent = within(feedback()).getByRole("list");
    expect(within(recent).getByText("Next question")).toBeInTheDocument();
  });

  it("selects an answer with an option key", async () => {
    await renderPage();

    press("Digit3", { ctrlKey: true });

    expect(screen.getByRole("radio", { name: /Earth/ })).toBeChecked();
    expect(lastAnnouncement()).toBe("Choose option C, by Keyboard. Selected C.");
  });

  it("reads the open question with the read key", async () => {
    await renderPage();

    press("KeyR", { altKey: true });

    expect(lastAnnouncement()).toBe(
      "Read what has focus, by Keyboard. Now on question 1 of 3. Which planet is closest to the Sun? No answer selected.",
    );
  });

  it("carries out an action from its Try button", async () => {
    await renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Try Choose option A" }));

    expect(screen.getByRole("radio", { name: /Mercury/ })).toBeChecked();
    expect(within(feedback()).getByText("On-screen button")).toBeInTheDocument();
    expect(lastAnnouncement()).toBe("Choose option A, by On-screen button. Selected A.");
  });

  it("does what a gesture does when it is simulated", async () => {
    await renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Two fingers" }));
    expect(screen.getByRole("radio", { name: /Venus/ })).toBeChecked();
    expect(within(feedback()).getByText("Simulated gesture")).toBeInTheDocument();
    expect(lastAnnouncement()).toBe("Choose option B, by Simulated gesture. Selected B.");

    fireEvent.click(screen.getByRole("button", { name: "Thumb down" }));
    expect(await screen.findByRole("heading", { name: "List of questions" })).toBeInTheDocument();
    expect(lastAnnouncement()).toBe("Previous question, by Simulated gesture. Now on the list of questions.");

    fireEvent.click(screen.getByRole("button", { name: "Thumb down" }));
    expect(lastAnnouncement()).toBe("Previous question, by Simulated gesture. Already at the list of questions.");
  });

  it("moves focus through the practice questions and presses the focused control", async () => {
    // jsdom lays nothing out; give every control a box so it counts as reachable.
    const rects = vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
    onTestFinished(() => rects.mockRestore());
    await renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Try Move to the next control" }));
    const question = screen.getByRole("region", { name: "Practice questions" });
    expect(question).toContainElement(document.activeElement as HTMLElement);
    expect(lastAnnouncement()).toMatch(/^Move to the next control, by On-screen button\. Focus is on /);

    within(question).getByRole("button", { name: "Next question" }).focus();
    fireEvent.click(screen.getByRole("button", { name: "Try Activate the control that has focus" }));
    expect(await screen.findByText("What is 7 × 6?")).toBeInTheDocument();
    expect(lastAnnouncement()).toBe("Activate the control that has focus, by On-screen button. Pressed Next question.");
  });

  it("explains that submitting is only practised here", async () => {
    await renderPage();

    press("Enter", { ctrlKey: true, shiftKey: true });

    expect(within(feedback()).getByText("Submit the practice")).toBeInTheDocument();
    expect(lastAnnouncement()).toBe(
      "Submit the practice, by Keyboard. In an exam this opens the submit confirmation. Nothing is submitted here.",
    );
  });

  it("says when the student has no shortcuts and gestures are switched off", async () => {
    settings.shortcuts = [];
    settings.gesturesEnabled = false;
    await renderPage();

    expect(screen.getByText(/You have no keyboard shortcuts of your own yet/)).toBeInTheDocument();
    expect(within(rowOf("Next question")).getByText("Not set")).toBeInTheDocument();
    expect(within(rowOf("Next question")).getByText("No gesture")).toBeInTheDocument();
    expect(screen.getByText(/Your university has switched gesture input off/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Gesture input" })).not.toBeInTheDocument();

    // Keys the student has not bound do nothing; the fixed submit key still works.
    press("ArrowRight", { ctrlKey: true });
    expect(within(feedback()).getByText(/No action yet/)).toBeInTheDocument();
    press("Enter", { ctrlKey: true, shiftKey: true });
    expect(within(feedback()).getByText("Submit the practice")).toBeInTheDocument();
  });
});
