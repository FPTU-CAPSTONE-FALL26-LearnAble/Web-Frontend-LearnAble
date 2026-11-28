import type { CodingConfigurationInput } from "@/api/coding";
import { createCodingTestCase, type QuestionDraft } from "./index";
import { codingPointErrors, pointWeights } from "./codingPoints";

type CodingDraft = Extract<QuestionDraft, { type: "code" }>;
type Definition = Partial<Omit<CodingConfigurationInput, "testCases">> & {
  testCases?: Array<{ input?: string | null; expectedOutput?: string | null; weight: number; isPublic: boolean }> | null;
};

export function loadCodingConfiguration(base: CodingDraft, definition?: Definition | null): CodingDraft {
  const language = Object.keys(definition?.starterCodes ?? {})[0] ?? base.language;
  return {
    ...base, language,
    starterCode: definition?.starterCodes?.[language] ?? definition?.starterCode ?? "",
    constraints: definition?.constraints ?? "",
    inputDescription: definition?.inputDescription ?? undefined,
    outputDescription: definition?.outputDescription ?? undefined,
    cpuSeconds: definition?.cpuSeconds,
    wallSeconds: definition?.wallSeconds,
    memoryKb: definition?.memoryKb,
    testCases: definition?.testCases?.map((test) => ({ ...createCodingTestCase(test.isPublic), input: test.input ?? "", expectedOutput: test.expectedOutput ?? "", weight: test.weight })) ?? base.testCases,
  };
}

export function codingConfiguration(draft: CodingDraft): CodingConfigurationInput {
  const pointErrors = codingPointErrors(draft.testCases, draft.points);
  if (pointErrors.length) throw new Error(pointErrors[0]);
  const weights = draft.testCases.some((test) => test.points !== undefined) ? pointWeights(draft.testCases) : draft.testCases.map((test) => test.weight);
  return {
    inputDescription: draft.inputDescription ?? "Input is supplied through standard input.",
    outputDescription: draft.outputDescription ?? "Write the expected value to standard output.",
    constraints: draft.constraints,
    starterCode: draft.starterCode,
    starterCodes: { [draft.language]: draft.starterCode },
    cpuSeconds: draft.cpuSeconds ?? 2,
    wallSeconds: draft.wallSeconds ?? 5,
    memoryKb: draft.memoryKb ?? 128000,
    testCases: draft.testCases.map(({ input, expectedOutput, isPublic }, index) => ({ input, expectedOutput, weight: weights[index], isPublic })),
  };
}
