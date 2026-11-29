import { describe, expect, it } from "vitest";
import { createDraft, essayLoadFields, essaySaveFields, type QuestionDraft } from "./index";

type EssayDraft = Extract<QuestionDraft, { type: "essay" }>;
const essay = (fields: Partial<EssayDraft> = {}) => ({ ...(createDraft("essay") as EssayDraft), ...fields });

describe("essay save fields", () => {
  it("gives a new essay the Text format and the default word limit", () => {
    expect(essaySaveFields(essay())).toEqual({ answerFormat: "Text", maxWords: 1000, gradingCriteria: null });
  });

  it("keeps a PlantUml essay as PlantUml with no word limit", () => {
    const loaded = essay(essayLoadFields({ answerFormat: "PlantUml", maxWords: null, gradingCriteria: "Actors and use cases" }));
    expect(essaySaveFields(loaded)).toEqual({ answerFormat: "PlantUml", maxWords: null, gradingCriteria: "Actors and use cases" });
  });

  it("never sends a word limit with PlantUml", () => {
    expect(essaySaveFields(essay({ answerFormat: "PlantUml", maxWords: 300 })).maxWords).toBeNull();
  });

  it("keeps a Text essay's own word limit, including none", () => {
    expect(essaySaveFields(essay(essayLoadFields({ answerFormat: "Text", maxWords: 250 }))).maxWords).toBe(250);
    expect(essaySaveFields(essay(essayLoadFields({ answerFormat: "Text", maxWords: null }))).maxWords).toBeNull();
  });

  it("reads a missing or unknown format as Text", () => {
    expect(essayLoadFields({}).answerFormat).toBe("Text");
    expect(essayLoadFields({ answerFormat: "Html" }).answerFormat).toBe("Text");
  });
});
