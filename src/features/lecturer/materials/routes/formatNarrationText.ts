/** Add reading breaks to flat PDF extraction without changing the spoken characters. */
export function formatNarrationText(text: string): string {
  const normalized = text.replace(/\r\n?/g, "\n").trim();
  if (!normalized || normalized.includes("\n")) return normalized;

  return normalized
    .replace(/(?<=\p{Ll})(?=Page\s+\d+\s+of\s+\d+)/gu, "\n\n")
    .replace(/(Page\s+\d+\s+of\s+\d+)(?=\S)/giu, "$1\n\n")
    .replace(/([\p{Lu}]{3,})(?=\p{Lu}\p{Ll}{2,})/gu, "$1\n\n")
    .replace(/(?<=\p{Ll})(?=\p{Lu}\p{Ll}+-page\b)/gu, "\n\n")
    .replace(/(Learning goals|Objectives|Contents|Summary)(?=\p{Lu})/gu, "$1\n\n")
    .replace(/([.!?。！？])\s*(?=\p{Lu})/gu, "$1\n")
    .replace(/([.!?。！？])(?=\d+\.\s)/gu, "$1\n\n")
    .replace(/\n{3,}/g, "\n\n");
}
