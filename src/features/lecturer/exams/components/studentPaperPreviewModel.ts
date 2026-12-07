import type { ExamPaperPreview } from "@/api/exams";
import type { PlayerQuestion } from "@/shared/ui/patterns/exam/assessment-player-types";
import { questionPromptWithoutGeneratedDetails } from "@/features/lecturer/questions/model/codingSpokenContent";

export type StudentPreviewQuestion = Pick<ExamPaperPreview["questions"][number], "questionId" | "content" | "questionType" | "maxScore"> & Partial<Omit<ExamPaperPreview["questions"][number], "options">> & {
  options: { optionId: string; content?: string | null; isCorrect: boolean }[];
};

/** Older snapshots stored public Coding details in their narrated text rather than a structured field. */
function legacyCoding(content: string) {
  const text = content.replace(/\r\n?/g, "\n");
  const start = text.lastIndexOf("Programming language and public example:");
  const details = start < 0 ? "" : text.slice(start);
  const field = (name: string, next: string) => details.match(new RegExp(`${name}:\\s*([\\s\\S]*?)(?=\\n(?:${next}):|$)`))?.[1]?.trim();
  const samples = [...details.matchAll(/Sample input:\s*([\s\S]*?)\nSample expected output:\s*([\s\S]*?)(?=\n\s*Example \d+:|$)/g)]
    .map((match) => ({ input: match[1].trim(), output: match[2].trim() }));
  return { starterCode: field("Starter code", "Sample input"), samples,
    inputDescription: field("Input", "Output"), outputDescription: field("Output", "Constraints"), constraints: field("Constraints", "Starter code|Sample input") };
}

export function toStudentPreviewQuestion(question: StudentPreviewQuestion): PlayerQuestion | null {
  const base = { id: question.questionId, prompt: question.content ?? "Question content unavailable" };
  if (question.questionType === "Single" || question.questionType === "Multiple") return {
    ...base, kind: question.questionType === "Multiple" ? "multi" : "single",
    title: "Multiple choice",
    options: question.options.map((option) => ({ id: option.optionId, text: option.content ?? "Answer option" })),
  };
  if (question.questionType === "Essay") return {
    ...base, kind: "essay", title: question.answerFormat === "PlantUml" ? "Diagram (PlantUML)" : "Essay",
    prompt: question.maxWords ? `${base.prompt}\n\nMaximum ${question.maxWords} words.` : base.prompt,
    essay: { format: question.answerFormat === "PlantUml" ? "PlantUml" : "Text" },
  };
  if (question.questionType !== "Coding") return null;
  const legacy = legacyCoding(base.prompt);
  const spec = question.coding;
  const runtimes = Object.keys(spec?.starterCodes ?? {});
  const runtime = runtimes.find((code) => code.startsWith("c-"));
  if (runtimes.length && !runtime) return null;
  const sections = [["Input", spec?.inputDescription ?? legacy.inputDescription], ["Output", spec?.outputDescription ?? legacy.outputDescription], ["Constraints", spec?.constraints ?? legacy.constraints]];
  const limits = spec?.cpuSeconds && spec.memoryKb ? `Limits: ${spec.cpuSeconds}s CPU, ${Math.round(spec.memoryKb / 1024)} MB memory.` : "";
  return {
    ...base, kind: "coding", title: "Coding",
    prompt: [questionPromptWithoutGeneratedDetails(base.prompt), ...sections.filter(([, value]) => value).map(([label, value]) => `**${label}**\n\n${value}`), limits].filter(Boolean).join("\n\n"),
    coding: {
      language: "c", starterCode: (runtime ? spec?.starterCodes?.[runtime] : undefined) ?? spec?.starterCode ?? legacy.starterCode,
      samples: spec?.testCases?.length ? spec.testCases.filter((test) => test.isPublic).map((test) => ({ input: test.input, output: test.expectedOutput }))
        : spec?.examples ? spec.examples.map((test) => ({ input: test.input, output: test.expectedOutput })) : legacy.samples,
    },
  };
}
