import { questionTtsInput } from "@/features/lecturer/questions/model/questionTtsPreferences";
import { ApiFailure } from "@/api/client";
import { generateLocalQuestionAudio, queueQuestionAudioGeneration } from "@/api/lecturer";

/** Prefer the paired Local TTS Agent; retain the older worker as an API fallback. */
export async function requestQuestionAudio(questionId: string) {
  try {
    await generateLocalQuestionAudio(questionId, { includeOptions: true, force: false, ...questionTtsInput() });
    return "local" as const;
  } catch (error) {
    if (!(error instanceof ApiFailure) || error.detail.kind !== "not_found") throw error;
    await queueQuestionAudioGeneration(questionId);
    return "server" as const;
  }
}
