import type { QuestionDraft } from "./index";

const publicDetailsHeading = "Programming language and public example:";

export function questionPromptWithoutGeneratedDetails(content: string) {
  const normalizedContent = content.replace(/\r\n?/g, "\n");
  const markerIndex = normalizedContent.lastIndexOf(publicDetailsHeading);
  const details = normalizedContent.slice(markerIndex + publicDetailsHeading.length);
  return (markerIndex >= 0 && /^\s*Language\s*:/i.test(details)
    ? normalizedContent.slice(0, markerIndex)
    : normalizedContent).trim();
}

/** Keep generated speech details out of compact question lists. */
export function questionListPrompt(content: string | null | undefined, questionType: string | null | undefined) {
  if (!content?.trim()) return "Question content unavailable";
  return questionType === "Coding"
    ? questionPromptWithoutGeneratedDetails(content).replace(/\s+/g, " ").trim() || "Question content unavailable"
    : content;
}

export function codingSpokenContent(draft: Extract<QuestionDraft, { type: "code" }>) {
  const prompt = questionPromptWithoutGeneratedDetails(draft.content);
  const language = draft.language === "python3" ? "Python 3" : draft.language;
  const examples = draft.testCases.filter((test) => test.isPublic).map((test, index) => `${index > 0 ? `Example ${index + 1}:\n` : ""}Sample input:\n${test.input}\nSample expected output:\n${test.expectedOutput}`).join("\n\n");
  const starterCode = draft.starterCode.trim();
  return [
    prompt,
    `${publicDetailsHeading}\nLanguage: ${language}.\nInput: ${draft.inputDescription ?? "Read from standard input."}\nOutput: ${draft.outputDescription ?? "Print to standard output."}\nConstraints: ${draft.constraints.trim()}${starterCode ? `\nStarter code:\n${starterCode}` : ""}\n${examples}`,
  ].join("\n\n");
}
