import type { QuestionDraft } from "./index";

const publicDetailsHeading = "Programming language and public example:";
const publicDetailsMarker = `\n\n${publicDetailsHeading}\n`;

export function questionPromptWithoutGeneratedDetails(content: string) {
  const markerIndex = content.lastIndexOf(publicDetailsMarker);
  return (markerIndex < 0 ? content : content.slice(0, markerIndex)).trim();
}

export function codingSpokenContent(draft: Extract<QuestionDraft, { type: "code" }>) {
  const prompt = questionPromptWithoutGeneratedDetails(draft.content);
  const language = draft.language === "python3" ? "Python 3" : draft.language;
  const examples = draft.testCases.filter((test) => test.isPublic).map((test, index) => `${index > 0 ? `Example ${index + 1}:\n` : ""}Sample input:\n${test.input}\nSample expected output:\n${test.expectedOutput}`).join("\n\n");
  return [
    prompt,
    `${publicDetailsHeading}\nLanguage: ${language}.\nInput: ${draft.inputDescription ?? "Read from standard input."}\nOutput: ${draft.outputDescription ?? "Print to standard output."}\nConstraints: ${draft.constraints.trim()}\n${examples}`,
  ].join("\n\n");
}
