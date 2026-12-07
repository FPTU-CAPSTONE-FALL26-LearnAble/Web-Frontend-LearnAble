import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QuestionTtsSettings } from "./QuestionTtsSettings";
import { questionTtsInput, useQuestionTtsPreferences } from "../model/questionTtsPreferences";

beforeAll(() => {
 HTMLElement.prototype.hasPointerCapture = () => false;
 HTMLElement.prototype.setPointerCapture = () => {};
 HTMLElement.prototype.releasePointerCapture = () => {};
 HTMLElement.prototype.scrollIntoView = () => {};
});
beforeEach(() => useQuestionTtsPreferences.setState({ language: "en" }));
afterEach(() => useQuestionTtsPreferences.setState({ language: "en" }));
it("uses English by default and keeps the selected language and uses the default voice for subsequent requests", async () => {
 const first = render(<QuestionTtsSettings />);
 expect(questionTtsInput()).toEqual({ language: "en" });
 expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
 await userEvent.click(screen.getByRole("combobox", { name: "Audio language" }));
 await userEvent.click(screen.getByRole("option", { name: "Vietnamese" }));
 expect(questionTtsInput()).toEqual({ language: "vi" });
 first.unmount(); render(<QuestionTtsSettings />);
 expect(screen.getByRole("combobox", { name: "Audio language" })).toHaveTextContent("Vietnamese");
});

it("ignores a custom voice saved by an earlier frontend version", async () => {
 localStorage.setItem("learnable:question-tts-preferences", JSON.stringify({ state: { language: "vi", voiceId: "old-custom-voice" }, version: 0 }));
 await useQuestionTtsPreferences.persist.rehydrate();
 expect(questionTtsInput()).toEqual({ language: "vi" });
});
