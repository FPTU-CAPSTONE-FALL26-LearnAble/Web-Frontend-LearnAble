import { describe, expect, it } from "vitest";
import {
  INSTRUCTION_HOLD_MS,
  INSTRUCTION_MIN_GAP_MS,
  INSTRUCTION_REPEAT_GAP_MS,
  evaluateFraming,
  initialPacerState,
  stepInstructionPacer,
} from "./framing";

const centered = { x: 0.35, y: 0.3, width: 0.3, height: 0.4 };

describe("evaluateFraming", () => {
  it("reports noImage when the camera has no picture", () => {
    expect(evaluateFraming({ hasImage: false, faces: [centered] })).toBe("noImage");
  });

  it("reports noFace when there are no faces", () => {
    expect(evaluateFraming({ hasImage: true, faces: [] })).toBe("noFace");
  });

  it("reports multipleFaces when more than one face is visible", () => {
    expect(evaluateFraming({ hasImage: true, faces: [centered, centered] })).toBe("multipleFaces");
  });

  it("reports tooSmall when the face width is under 20%", () => {
    expect(evaluateFraming({ hasImage: true, faces: [{ x: 0.42, y: 0.3, width: 0.15, height: 0.3 }] })).toBe("tooSmall");
  });

  it("reports tooLarge when the face width is over 60%", () => {
    expect(evaluateFraming({ hasImage: true, faces: [{ x: 0.15, y: 0.2, width: 0.7, height: 0.6 }] })).toBe("tooLarge");
  });

  it("maps unmirrored left edge of image to moveLeft", () => {
    // Center X = 0.05 + 0.15 = 0.20 < 0.25 -> student is to their own right -> move left
    expect(evaluateFraming({ hasImage: true, faces: [{ x: 0.05, y: 0.3, width: 0.3, height: 0.4 }] })).toBe("moveLeft");
  });

  it("maps unmirrored right edge of image to moveRight", () => {
    // Center X = 0.65 + 0.15 = 0.80 > 0.75 -> student is to their own left -> move right
    expect(evaluateFraming({ hasImage: true, faces: [{ x: 0.65, y: 0.3, width: 0.3, height: 0.4 }] })).toBe("moveRight");
  });

  it("reports lowerHead when face center is too high", () => {
    expect(evaluateFraming({ hasImage: true, faces: [{ x: 0.35, y: 0.0, width: 0.3, height: 0.4 }] })).toBe("lowerHead");
  });

  it("reports raiseHead when face center is too low", () => {
    expect(evaluateFraming({ hasImage: true, faces: [{ x: 0.35, y: 0.6, width: 0.3, height: 0.4 }] })).toBe("raiseHead");
  });

  it("reports good when one face is well-sized and centered", () => {
    expect(evaluateFraming({ hasImage: true, faces: [centered] })).toBe("good");
  });
});

describe("stepInstructionPacer", () => {
  it("speaks only after a status holds for 1 second", () => {
    let state = initialPacerState();
    let res = stepInstructionPacer(state, "noFace", 0);
    expect(res.speak).toBeNull();
    state = res.state;

    res = stepInstructionPacer(state, "noFace", INSTRUCTION_HOLD_MS - 1);
    expect(res.speak).toBeNull();
    state = res.state;

    res = stepInstructionPacer(state, "noFace", INSTRUCTION_HOLD_MS);
    expect(res.speak).toBe("noFace");
  });

  it("enforces a 3 second gap between different instructions", () => {
    let state = initialPacerState();
    state = stepInstructionPacer(state, "noFace", 0).state;
    const first = stepInstructionPacer(state, "noFace", 1_000);
    expect(first.speak).toBe("noFace");
    state = first.state;

    state = stepInstructionPacer(state, "tooSmall", 2_000).state;
    expect(stepInstructionPacer(state, "tooSmall", 3_500).speak).toBeNull();
    expect(stepInstructionPacer(state, "tooSmall", 1_000 + INSTRUCTION_MIN_GAP_MS).speak).toBe("tooSmall");
  });

  it("enforces a 6 second gap before repeating the same instruction", () => {
    let state = initialPacerState();
    state = stepInstructionPacer(state, "tooSmall", 0).state;
    state = stepInstructionPacer(state, "tooSmall", 1_000).state;

    state = stepInstructionPacer(state, "tooSmall", 5_000).state;
    expect(stepInstructionPacer(state, "tooSmall", 6_500).speak).toBeNull();
    expect(stepInstructionPacer(state, "tooSmall", 1_000 + INSTRUCTION_REPEAT_GAP_MS).speak).toBe("tooSmall");
  });
});
