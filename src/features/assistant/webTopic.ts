/**
 * What the Backend accepts as `publicSearchQuery`: 3 to 240 letters, digits,
 * spaces and `,?'()+-`, with no run of five digits and no credential words.
 */
export function isPublicSearchTopic(topic: string): boolean {
  const value = topic.trim();
  return (
    value.length >= 3 &&
    value.length <= 240 &&
    /^[\p{L}\p{M}0-9 ,?'()+-]+$/u.test(value) &&
    !/\d{5,}|bearer|password|token|secret/i.test(value)
  );
}
