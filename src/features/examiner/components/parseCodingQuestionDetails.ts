const heading = "Programming language and public example:";
const sampleInput = "\nSample input:\n";
const sampleOutput = "\nSample expected output:\n";
const starterHeading = "\nStarter code:\n";

/** Read only the generated authoring format; unfamiliar content stays verbatim. */
export function parseCodingQuestionDetails(content: string) {
  const normalized = content.replace(/\r\n?/g, "\n");
  const marker = normalized.lastIndexOf(heading);
  if (marker < 0 || marker > 0 && normalized[marker - 1] !== "\n") return null;
  const match = /^\s*Language:[ \t]*([^\n]+)\nInput:[ \t]*([\s\S]*?)\nOutput:[ \t]*([\s\S]*?)\nConstraints:[ \t]*([\s\S]*)$/.exec(normalized.slice(marker + heading.length));
  if (!match) return null;
  const [, language, input, output, remainder] = match;
  const sampleStart = remainder.indexOf(sampleInput);
  const configuration = sampleStart < 0 ? remainder : remainder.slice(0, sampleStart);
  const codeStart = configuration.indexOf(starterHeading);
  const constraints = codeStart < 0 ? configuration : configuration.slice(0, codeStart);
  const starterCode = codeStart < 0 ? null : configuration.slice(codeStart + starterHeading.length);
  const examples: Array<{ input: string; output: string }> = [];
  if (sampleStart >= 0) {
    const blocks = remainder.slice(sampleStart + sampleInput.length).split(/\n\nExample \d+:\nSample input:\n/);
    for (const block of blocks) {
      const separator = block.indexOf(sampleOutput);
      // Labels in sample data can be ambiguous: preserve the original instead.
      if (separator < 0 || block.indexOf(sampleOutput, separator + sampleOutput.length) >= 0 || block.includes(sampleInput)) return null;
      examples.push({ input: block.slice(0, separator), output: block.slice(separator + sampleOutput.length) });
    }
  }
  return {
    statement: normalized.slice(0, marker).trim(),
    language: language.trim(), input: input.trim(), output: output.trim(),
    constraints: constraints.trim(), starterCode, examples,
  };
}
