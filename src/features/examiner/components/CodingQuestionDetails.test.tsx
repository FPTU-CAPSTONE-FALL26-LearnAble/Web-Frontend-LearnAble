import { render, screen } from "@testing-library/react";
import { CodingQuestionDetails } from "./CodingQuestionDetails";
import { parseCodingQuestionDetails } from "./parseCodingQuestionDetails";

Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect ??= () => new DOMRect();

const source = `#include <stdio.h>
int main(void) {
    int q;
    scanf("%d", &q);
    return 0;
}`;
const content = `Implement a first-in, first-out queue.

Programming language and public example:
Language: C (GCC 9.2.0).
Input: First line: q, the number of operations.
Each following line contains ENQ x or DEQ.
Output: Print the removed integer or EMPTY on its own line.
Constraints: 1 <= q <= 1000.
Starter code:
${source}
Sample input:
3
ENQ 4
DEQ
DEQ
Sample expected output:
4
EMPTY

Example 2:
Sample input:
1
DEQ
Sample expected output:
EMPTY`;

it("separates the generated question into descriptions, code and multiple examples", () => {
  const parsed = parseCodingQuestionDetails(content)!;
  expect(parsed.statement).toBe("Implement a first-in, first-out queue.");
  expect(parsed.language).toBe("C (GCC 9.2.0).");
  expect(parsed.input).toContain("\nEach following line");
  expect(parsed.starterCode).toBe(source);
  expect(parsed.examples).toEqual([{ input: "3\nENQ 4\nDEQ\nDEQ", output: "4\nEMPTY" }, { input: "1\nDEQ", output: "EMPTY" }]);
});

it("renders labeled blocks and preserves indentation, line breaks and sample spacing", () => {
  render(<CodingQuestionDetails content={content} />);
  expect(screen.getByRole("heading", { name: "Problem statement" })).toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Input description" })).toHaveTextContent("ENQ x or DEQ");
  const editor = screen.getByRole("textbox", { name: "Question starter code source" });
  expect(editor).toHaveAttribute("aria-readonly", "true");
  expect([...editor.querySelectorAll(".cm-line")].map((line) => line.textContent).join("\n")).toBe(source);
  expect(screen.getByLabelText("Example 1 expected output").textContent).toBe("4\nEMPTY");
  expect(screen.getByRole("heading", { name: "Example 2" })).toBeInTheDocument();
});

it("supports questions without starter code and normalizes CRLF line endings", () => {
  const withoutCode = content.replace(`Starter code:\n${source}\n`, "").replaceAll("\n", "\r\n");
  expect(parseCodingQuestionDetails(withoutCode)?.starterCode).toBeNull();
  render(<CodingQuestionDetails content={withoutCode} />);
  expect(screen.queryByRole("heading", { name: "Starter code" })).not.toBeInTheDocument();
  expect(screen.getByLabelText("Example 2 input").textContent).toBe("1\nDEQ");
});

it("keeps significant spaces and empty values in sample input and output", () => {
  const empty = content.slice(0, content.indexOf("\nSample input:")) + "\nSample input:\n\nSample expected output:\n  indented  \n";
  expect(parseCodingQuestionDetails(empty)?.examples).toEqual([{ input: "", output: "  indented  \n" }]);
  render(<CodingQuestionDetails content={empty} />);
  expect(screen.getByLabelText("Example 1 input")).toHaveTextContent("(empty)");
  expect(screen.getByLabelText("Example 1 expected output").textContent).toBe("  indented  \n");
});

it.each([
  "A plain question with no generated metadata.",
  "Programming language and public example:\nStarter code: example only",
  content.replace("Sample expected output:\n4\nEMPTY", "Unrecognized output heading:\n4\nEMPTY"),
])("falls back to the original text without losing unfamiliar content", (original) => {
  expect(parseCodingQuestionDetails(original)).toBeNull();
  const { container } = render(<CodingQuestionDetails content={original} />);
  expect(container.querySelector("p")?.textContent).toBe(original);
});
