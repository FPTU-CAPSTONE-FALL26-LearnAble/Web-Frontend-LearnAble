import { DEFAULT_GESTURE_SETTINGS, type GestureSettings } from "@/features/practice/input/gestureSettings";
import { inputControls, PRACTICE_ACTIONS, simulatedGestures } from "./inputControls";

const row = (rows: ReturnType<typeof inputControls>, action: string) => rows.find((item) => item.action === action);

describe("inputControls", () => {
  it("lists every practice action with the student's own keys and the gestures in force", () => {
    const rows = inputControls({
      shortcuts: [
        { actionCode: "NEXT_QUESTION", keyCombination: "Ctrl+ArrowRight", isEnabled: true },
        { actionCode: "TOGGLE_OPTION_B", keyCombination: "Alt+Digit2", isEnabled: true },
        { actionCode: "PREVIOUS_QUESTION", keyCombination: "Ctrl+ArrowLeft", isEnabled: false },
        { actionCode: "TOGGLE_AUDIO_PLAYBACK", keyCombination: "Ctrl+KeyM", isEnabled: true },
      ],
      gestures: DEFAULT_GESTURE_SETTINGS,
    });

    expect(rows.map((item) => item.action)).toEqual(PRACTICE_ACTIONS);
    expect(row(rows, "next")).toMatchObject({ label: "Next question", keys: ["Ctrl", "Right arrow"], gestures: ["OPEN_PALM"] });
    expect(row(rows, "optionB")).toMatchObject({ keys: ["Alt", "2"], gestures: [] });
    // A disabled shortcut does nothing in an attempt, so none is listed.
    expect(row(rows, "prev")).toMatchObject({ keys: null, gestures: ["THUMB_DOWN"] });
    expect(row(rows, "confirm")).toMatchObject({ label: "Choose the next option", keys: null, gestures: ["THUMB_UP"] });
    expect(row(rows, "submit")).toMatchObject({ keys: ["Ctrl", "Shift", "Enter"], holdGesture: true });
  });

  it("drops the fixed submit key when a shortcut of the student's took it", () => {
    const rows = inputControls({
      shortcuts: [{ actionCode: "READ_FOCUSED_CONTENT", keyCombination: "Ctrl+Shift+Enter", isEnabled: true }],
      gestures: DEFAULT_GESTURE_SETTINGS,
    });
    expect(row(rows, "read")?.keys).toEqual(["Ctrl", "Shift", "Enter"]);
    expect(row(rows, "submit")?.keys).toBeNull();
  });

  it("offers no gestures when the university switched them off", () => {
    const off: GestureSettings = { ...DEFAULT_GESTURE_SETTINGS, enabled: false };
    const rows = inputControls({ shortcuts: [], gestures: off });
    expect(rows.every((item) => item.gestures.length === 0 && !item.holdGesture)).toBe(true);
    expect(simulatedGestures(off)).toEqual([]);
  });

  it("simulates each bound gesture, then the submit hold", () => {
    expect(simulatedGestures(DEFAULT_GESTURE_SETTINGS)).toEqual([
      { gesture: "OPEN_PALM", action: "next", hold: false },
      { gesture: "THUMB_DOWN", action: "prev", hold: false },
      { gesture: "THUMB_UP", action: "confirm", hold: false },
      { gesture: "CLOSED_FIST", action: "submit", hold: true },
    ]);
  });
});
