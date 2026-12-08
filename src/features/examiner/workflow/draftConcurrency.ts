import { ApiFailure } from "@/api/client";

export type DraftSnapshot = Record<string, unknown>;
const subjectFields = ["subjectId", "semesterId", "examTypeId", "purpose", "name", "instructions", "durationMinutes", "passScore", "shuffleQuestions", "shuffleOptions", "scoringPolicy", "cameraRequired", "cameraUnavailablePolicy", "status"];
const paperFields = ["examSubjectId", "paperCode", "name", "scenario", "instructions", "preserveQuestionOrder", "status"];
const snapshot = (value: object, fields: string[]): DraftSnapshot => Object.fromEntries(fields.map((key) => [key, (value as DraftSnapshot)[key] ?? (key === "preserveQuestionOrder" ? false : "")]));
export const subjectSnapshot = (value: object) => snapshot(value, subjectFields);
export const paperSnapshot = (value: object) => snapshot(value, paperFields);
export function safeDraftETag(stored: string, latest: string | null | undefined, baseline: DraftSnapshot | undefined, current: DraftSnapshot) {
  if (!latest || (stored !== latest && (!baseline || JSON.stringify(baseline) !== JSON.stringify(current)))) {
    throw new ApiFailure({ kind: "server", status: 412 }, "This draft changed on the server. Your edits are kept. Load the latest saved data before trying again.");
  }
  return latest;
}
