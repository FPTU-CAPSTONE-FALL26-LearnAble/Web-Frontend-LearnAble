import type { PdfPage, PdfTextItem } from "@/features/learn/pdf/pdfDocument";

/**
 * Turns the positioned fragments pdf.js reads from a page into paragraphs a
 * student can read at any text size, and a screen reader can read in order.
 *
 * A PDF has no paragraphs, only fragments with a position and a height.
 * Fragments at one height on the page are one line. A new paragraph starts
 * where the gap to the next line is clearly more than a line, where the text
 * size changes (a heading), or where the text jumps back up the page.
 */

const isText = (item: unknown): item is PdfTextItem =>
  typeof item === "object" && item !== null && typeof (item as PdfTextItem).str === "string";

type Line = { text: string; y: number | null; height: number };

function linesFrom(items: readonly unknown[]): Line[] {
  const lines: Line[] = [];
  let line: Line | null = null;
  const end = () => {
    if (line && line.text.trim()) lines.push({ ...line, text: line.text.replace(/\s+/g, " ").trim() });
    line = null;
  };
  for (const item of items) {
    if (!isText(item)) continue;
    // pdf.js marks a line break with an empty fragment; the position of the text decides instead.
    if (item.str === "") {
      if (item.hasEOL) end();
      continue;
    }
    const y = item.transform?.[5] ?? null;
    const height = item.height || 0;
    if (line && y !== null && line.y !== null && Math.abs(y - line.y) > Math.max(2, Math.max(height, line.height) / 2)) {
      end();
    }
    if (line) {
      line.text += item.str;
      line.height = Math.max(line.height, height);
      line.y ??= y;
    } else {
      line = { text: item.str, y, height };
    }
    if (item.hasEOL) end();
  }
  end();
  return lines;
}

export function paragraphsFrom(items: readonly unknown[]): string[] {
  const paragraphs: string[][] = [];
  let previous: Line | null = null;
  for (const line of linesFrom(items)) {
    const size = Math.max(line.height, previous?.height ?? 0);
    const starts =
      !previous ||
      (previous.y !== null &&
        line.y !== null &&
        size > 0 &&
        // Further down than a line's own spacing, or back up the page.
        (previous.y - line.y > size * 2 ||
          line.y - previous.y > size / 2 ||
          Math.abs(line.height - previous.height) > size * 0.12));
    if (starts) paragraphs.push([line.text]);
    else paragraphs[paragraphs.length - 1].push(line.text);
    previous = line;
  }
  return paragraphs.map(joinLines);
}

/** Lines of one paragraph: a word broken with a hyphen at the line's end is put back together. */
function joinLines(lines: string[]): string {
  return lines.reduce((text, next) => {
    if (!text) return next;
    return /[A-Za-zÀ-ỹ]-$/.test(text) && /^[a-zà-ỹ]/.test(next) ? text.slice(0, -1) + next : `${text} ${next}`;
  }, "");
}

export async function readPageText(page: PdfPage): Promise<string[]> {
  const content = await page.getTextContent();
  return paragraphsFrom(content.items);
}

/** Letters only Vietnamese uses; enough to choose the voice that should read a page. */
const VIETNAMESE = /[ăâđêôơưĂÂĐÊÔƠƯạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/;

export const languageOf = (text: string): "vi-VN" | "en-US" => (VIETNAMESE.test(text) ? "vi-VN" : "en-US");

/**
 * Splits a page into pieces short enough for a browser voice to read without
 * cutting off, and small enough to step back and forward by.
 */
export function sentencesOf(paragraphs: readonly string[], limit = 220): string[] {
  const sentences: string[] = [];
  for (const paragraph of paragraphs) {
    for (const sentence of paragraph.match(/[^.!?…]+[.!?…]*\s*/g) ?? [paragraph]) {
      let rest = sentence.trim();
      while (rest.length > limit) {
        const cut = rest.lastIndexOf(" ", limit);
        const at = cut > limit / 2 ? cut : limit;
        sentences.push(rest.slice(0, at).trim());
        rest = rest.slice(at).trim();
      }
      if (rest) sentences.push(rest);
    }
  }
  return sentences;
}
