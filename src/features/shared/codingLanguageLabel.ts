/** Display names only; compiler identifiers remain unchanged in API payloads. */
export function codingLanguageLabel(value: string): string {
  const code = value.trim().toLowerCase();
  if (/^(csharp|c#|cs)(?:$|[\s(-])/.test(code)) return "C#";
  if (/^(cpp|c\+\+)(?:$|[\s(-])/.test(code)) return "C++";
  if (/^c(?:$|[\s(-])/.test(code)) return "C";
  if (/^(python\d*|pypy\d*)(?:$|[\s(-])/.test(code)) return "Python";
  if (/^java(?:$|[\s(-]|\d)/.test(code)) return "Java";
  if (/^(javascript|nodejs|node)(?:$|[\s(-])/.test(code)) return "JavaScript";
  if (/^(typescript|ts)(?:$|[\s(-])/.test(code)) return "TypeScript";
  return value;
}
