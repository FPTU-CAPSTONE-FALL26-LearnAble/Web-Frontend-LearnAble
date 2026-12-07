import { questionTtsInput } from "./questionTtsPreferences";

afterEach(() => localStorage.removeItem("learnable:question-tts-preferences"));
it("always requests Vietnamese audio", () => {
 expect(questionTtsInput()).toEqual({ language: "vi" });
});
it("ignores English and custom voice preferences saved by older versions", () => {
 localStorage.setItem("learnable:question-tts-preferences", JSON.stringify({ state: { language: "en", voiceId: "old-voice" }, version: 0 }));
 expect(questionTtsInput()).toEqual({ language: "vi" });
});
