/** Audio generation uses Vietnamese; legacy persisted language settings are ignored. */
export function questionTtsInput() {
  return { language: "vi" as const };
}
