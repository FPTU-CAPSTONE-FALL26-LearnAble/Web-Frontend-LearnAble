import type { PlayerNavigation, PlayerQuestion } from "@/shared/ui/patterns/exam/assessment-player-types";
import { applyPlayerAction, type ActionTarget } from "./actions";
import {
  createGestureGate,
  createHandPresenceTracker,
  createSubmitHold,
  DEFAULT_GESTURE_SETTINGS,
  gestureSettingsFrom,
} from "./gestureSettings";
import { keyNames, playerControls } from "./playerControls";
import { matchShortcut, parseKeyCombination, userShortcutBindings } from "./userShortcuts";

const key = (code: string, mods: Partial<{ ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean }> = {}, target: EventTarget | null = document.body) => ({
  code, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, target, ...mods,
});

describe("student shortcuts", () => {
  it("reads only combinations the exam service would have saved", () => {
    expect(parseKeyCombination("Ctrl+Shift+KeyN")).toEqual({ ctrl: true, alt: false, shift: true, meta: false, code: "KeyN" });
    expect(parseKeyCombination("Shift+KeyN")).toBeNull();
    expect(parseKeyCombination("Ctrl+Ctrl+KeyN")).toBeNull();
    expect(parseKeyCombination("Ctrl+KeyN+KeyM")).toBeNull();
    expect(parseKeyCombination("Ctrl+F5")).toBeNull();
  });

  it("keeps enabled, known shortcuts and lets the first of two equal combinations win", () => {
    const bindings = userShortcutBindings([
      { actionCode: "NEXT_QUESTION", keyCombination: "Ctrl+KeyN", isEnabled: true },
      { actionCode: "TOGGLE_OPTION_A", keyCombination: "Ctrl+KeyN", isEnabled: true },
      { actionCode: "PREVIOUS_QUESTION", keyCombination: "Ctrl+KeyP", isEnabled: false },
      { actionCode: "SOMETHING_ELSE", keyCombination: "Ctrl+KeyQ", isEnabled: true },
    ]);
    expect(bindings.map((binding) => binding.action)).toEqual(["nextQuestion"]);
  });

  it("matches the physical key and leaves Ctrl+C in a text field alone", () => {
    const bindings = userShortcutBindings([
      { actionCode: "TOGGLE_OPTION_A", keyCombination: "Ctrl+KeyC", isEnabled: true },
    ]);
    expect(matchShortcut(bindings, key("KeyC", { ctrlKey: true }))?.action).toBe("optionA");
    expect(matchShortcut(bindings, key("KeyC", { ctrlKey: true, shiftKey: true }))).toBeNull();
    const field = document.createElement("textarea");
    expect(matchShortcut(bindings, key("KeyC", { ctrlKey: true }, field))).toBeNull();
  });
});

describe("player actions", () => {
  const questions: PlayerQuestion[] = [
    { id: "q1", kind: "single", title: "Single", prompt: "One", options: [{ id: "a", text: "A" }, { id: "b", text: "B" }] },
    { id: "q2", kind: "multi", title: "Multiple", prompt: "Two", options: [{ id: "x", text: "X" }, { id: "y", text: "Y" }, { id: "z", text: "Z" }] },
    { id: "q3", kind: "essay", title: "Essay", prompt: "Three" },
  ];
  const setup = (navigation: PlayerNavigation, answers: ActionTarget["answers"] = {}) => {
    const navigate = vi.fn();
    const change = vi.fn();
    return { navigate, change, target: { questions, navigation, navigate, answers, change } };
  };
  const at = (questionId: string | null, view: PlayerNavigation["view"] = "question"): PlayerNavigation => ({ questionId, view, filter: "all" });

  it("moves through Contents, the questions and Review", () => {
    let s = setup(at(null, "contents"));
    applyPlayerAction("next", s.target);
    expect(s.navigate).toHaveBeenCalledWith(at("q1"));
    s = setup(at("q3"));
    applyPlayerAction("next", s.target);
    expect(s.navigate).toHaveBeenCalledWith(at("q3", "review"));
    s = setup(at("q1"));
    applyPlayerAction("prev", s.target);
    expect(s.navigate).toHaveBeenCalledWith(at("q1", "contents"));
    s = setup(at(null, "review"));
    applyPlayerAction("prev", s.target);
    expect(s.navigate).toHaveBeenCalledWith(at("q3"));
  });

  it("selects in a single choice, toggles in displayed order in a multiple response, and ignores essays", () => {
    let s = setup(at("q1"));
    applyPlayerAction("optionB", s.target);
    expect(s.change).toHaveBeenCalledWith("q1", "b");
    s = setup(at("q1"));
    applyPlayerAction("optionC", s.target);
    expect(s.change).not.toHaveBeenCalled();
    s = setup(at("q2"), { q2: ["z"] });
    applyPlayerAction("optionA", s.target);
    expect(s.change).toHaveBeenCalledWith("q2", ["x", "z"]);
    s = setup(at("q2"), { q2: ["x", "z"] });
    applyPlayerAction("optionC", s.target);
    expect(s.change).toHaveBeenCalledWith("q2", ["x"]);
    s = setup(at("q3"));
    applyPlayerAction("optionA", s.target);
    expect(s.change).not.toHaveBeenCalled();
  });

  it("moves to the next option with the built-in confirm gesture, wrapping round", () => {
    const s = setup(at("q1"), { q1: "b" });
    applyPlayerAction("confirm", s.target);
    expect(s.change).toHaveBeenCalledWith("q1", "a");
  });
});

describe("gesture settings", () => {
  const configuration = {
    isEnabled: true,
    confidenceThreshold: 0.8,
    holdDurationMs: 200,
    cooldownMs: 1000,
    requireRelease: true,
    bindings: [
      { gestureCode: "OPEN_PALM", actionCode: "NEXT_ITEM", isEnabled: true },
      { gestureCode: "CLOSED_FIST", actionCode: "PREVIOUS_ITEM", isEnabled: true },
      { gestureCode: "THUMB_UP", actionCode: "TOGGLE_OPTION_A", isEnabled: false },
      { gestureCode: "ONE_FINGER", actionCode: "UNKNOWN", isEnabled: true },
    ],
  };

  it("keeps the fist for submitting and drops disabled or unknown bindings", () => {
    const settings = gestureSettingsFrom(configuration);
    expect(settings).toMatchObject({ enabled: true, minScore: 0.8, bindings: { OPEN_PALM: "next" } });
    expect(Object.keys(settings.bindings)).toEqual(["OPEN_PALM"]);
    expect(gestureSettingsFrom({ ...configuration, isEnabled: false }).enabled).toBe(false);
  });

  it("acts after the hold, waits for the cooldown and, with release required, a new gesture", () => {
    const gate = createGestureGate(gestureSettingsFrom(configuration));
    expect(gate("OPEN_PALM", 0.9, 0)).toBeNull();
    expect(gate("OPEN_PALM", 0.9, 250)).toBe("next");
    expect(gate("OPEN_PALM", 0.9, 1500)).toBeNull();
    expect(gate(null, 0, 1600)).toBeNull();
    expect(gate("OPEN_PALM", 0.9, 1700)).toBeNull();
    expect(gate("OPEN_PALM", 0.9, 1950)).toBe("next");
    expect(gate("OPEN_PALM", 0.5, 4000)).toBeNull();
  });

  it("completes a fist held five seconds once, and cancels one let go early", () => {
    const hold = createSubmitHold({ minScore: 0.7 });
    expect(hold("CLOSED_FIST", 0.9, 0)).toBe("start");
    expect(hold(null, 0, 100)).toBeNull();
    expect(hold(null, 0, 500)).toBe("cancel");
    expect(hold("CLOSED_FIST", 0.9, 1000)).toBe("start");
    expect(hold("CLOSED_FIST", 0.9, 6000)).toBe("complete");
    expect(hold("CLOSED_FIST", 0.9, 12000)).toBeNull();
  });

  it("reports the hand lost after five seconds, or a covered camera after two, once", () => {
    let track = createHandPresenceTracker();
    expect(track({ handVisible: false, occluded: false, now: 0 })).toBe(false);
    expect(track({ handVisible: false, occluded: false, now: 5000 })).toBe(true);
    expect(track({ handVisible: false, occluded: false, now: 9000 })).toBe(false);
    track = createHandPresenceTracker();
    expect(track({ handVisible: true, occluded: true, now: 0 })).toBe(false);
    expect(track({ handVisible: true, occluded: true, now: 2000 })).toBe(true);
  });
});

describe("controls list", () => {
  it("names keys as the student holds them", () => {
    expect(keyNames({ ctrl: true, alt: false, shift: true, meta: false, code: "KeyN" })).toEqual(["Ctrl", "Shift", "N"]);
    expect(keyNames({ ctrl: false, alt: true, shift: false, meta: false, code: "ArrowUp" })).toEqual(["Alt", "Up arrow"]);
  });

  it("lists own shortcuts, the fixed keys they did not take, and the gestures in force", () => {
    const controls = playerControls({
      shortcuts: [{ actionCode: "TOGGLE_OPTION_A", keyCombination: "Alt+KeyG", isEnabled: true }],
      gestures: DEFAULT_GESTURE_SETTINGS,
      gestureMode: "keyboard",
    });
    expect(controls.keyboard).toEqual([
      { action: "Choose option A", keys: ["Alt", "G"] },
      { action: "Submit the practice", keys: ["Ctrl", "Shift", "Enter"] },
      { action: "Show or hide this list", keys: ["F1"] },
    ]);
    expect(controls.gestures).toContainEqual({ action: "Next question", gesture: "Open palm" });
    expect(controls.gestures?.at(-1)).toEqual({
      action: "Submit the practice (opens the confirmation)",
      gesture: "Closed fist held for 5 seconds",
    });
    expect(controls.notes).toHaveLength(1);
  });

  it("lists no gestures where the university turned them off", () => {
    const controls = playerControls({ shortcuts: [], gestures: { ...DEFAULT_GESTURE_SETTINGS, enabled: false }, gestureMode: "keyboard" });
    expect(controls.gestures).toBeNull();
    expect(controls.keyboard.map((item) => item.keys.join("+"))).toEqual(["Ctrl+Shift+Enter", "F1"]);
  });
});
