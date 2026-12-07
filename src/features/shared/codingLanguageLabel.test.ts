import { describe, expect, it } from "vitest";
import { codingLanguageLabel } from "./codingLanguageLabel";

describe("codingLanguageLabel", () => {
  it.each([
    ["c-gcc-9.2.0", "C"], ["c", "C"], ["C (GCC 9.2.0)", "C"],
    ["cpp-gcc-9.2.0", "C++"], ["C++ (Clang)", "C++"],
    ["csharp-mono-6.6.0.161", "C#"], ["java-openjdk-13", "Java"],
    ["python3", "Python"], ["javascript-node-18", "JavaScript"],
    ["typescript-5", "TypeScript"], ["custom-runtime", "custom-runtime"],
  ])("displays %s as %s", (code, label) => expect(codingLanguageLabel(code)).toBe(label));
});
