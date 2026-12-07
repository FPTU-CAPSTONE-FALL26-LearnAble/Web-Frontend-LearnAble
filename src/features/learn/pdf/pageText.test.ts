import { describe, expect, it } from "vitest";
import { languageOf, paragraphsFrom, sentencesOf } from "@/features/learn/pdf/pageText";

const line = (str: string, y: number, height = 12) => ({ str, hasEOL: true, height, transform: [1, 0, 0, 1, 0, y] });

describe("page text", () => {
  it("joins the lines of a paragraph and starts a new one after a tall gap", () => {
    const paragraphs = paragraphsFrom([
      line("A class describes", 700),
      line("what an object holds.", 686),
      line("An object is made from a class.", 640),
    ]);
    expect(paragraphs).toEqual(["A class describes what an object holds.", "An object is made from a class."]);
  });

  it("joins fragments on one line and mends a word hyphenated at the line's end", () => {
    const paragraphs = paragraphsFrom([
      { str: "Encap", height: 12, transform: [1, 0, 0, 1, 0, 700] },
      { str: "sulation hides infor-", hasEOL: true, height: 12, transform: [1, 0, 0, 1, 40, 700] },
      line("mation.", 686),
      // Not text: pdf.js also lists marked-content markers.
      { type: "beginMarkedContent" },
    ]);
    expect(paragraphs).toEqual(["Encapsulation hides information."]);
  });

  it("reads a page the way pdf.js gives it: empty line-break fragments, a footer first, headings by size", () => {
    const text = (str: string, y: number, height: number, hasEOL = false) => ({ str, hasEOL, height, transform: [1, 0, 0, 1, 54, y] });
    const lineBreak = (y: number) => ({ str: "", hasEOL: true, height: 0, transform: [1, 0, 0, 1, 54, y] });
    const paragraphs = paragraphsFrom([
      text("Sample material", 35, 8.5),
      text(" ", 35, 0),
      text("1 / 5", 35, 8.5),
      lineBreak(773),
      text("What is a class?", 627, 13),
      lineBreak(600),
      text("A class describes", 600, 11, true),
      text("what an object holds.", 582, 11),
      lineBreak(528),
      text("Where classes come from", 528, 13),
      lineBreak(501),
      text("They come from the problem.", 501, 11),
    ]);
    expect(paragraphs).toEqual([
      "Sample material 1 / 5",
      "What is a class?",
      "A class describes what an object holds.",
      "Where classes come from",
      "They come from the problem.",
    ]);
  });

  it("gives no paragraphs for a page that is only a picture", () => {
    expect(paragraphsFrom([])).toEqual([]);
    expect(paragraphsFrom([line("   ", 700)])).toEqual([]);
  });

  it("tells Vietnamese from English, so the right voice reads the page", () => {
    expect(languageOf("Lớp là khuôn mẫu của đối tượng.")).toBe("vi-VN");
    expect(languageOf("A class is the blueprint of an object.")).toBe("en-US");
  });

  it("splits a page into sentences, and a very long sentence at a space", () => {
    expect(sentencesOf(["One. Two? Three!", "Four"])).toEqual(["One.", "Two?", "Three!", "Four"]);
    const long = Array.from({ length: 40 }, (_, index) => `word${index}`).join(" ");
    const pieces = sentencesOf([long], 60);
    expect(pieces.every((piece) => piece.length <= 60)).toBe(true);
    expect(pieces.join(" ")).toBe(long);
  });
});
