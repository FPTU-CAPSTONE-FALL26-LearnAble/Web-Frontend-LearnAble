/**
 * What a page is made of, in a few words, for students who cannot see it:
 * its parts (from the section headings), the part the keyboard is in, and an
 * item's place in its list. Read from the page itself, so every page gets it
 * without saying anything extra.
 */

const squash = (text: string | null | undefined) => (text ?? "").replace(/\s+/g, " ").trim();

/** Text a person would hear: no icons, no key hints, nothing hidden from assistive technology. */
function textOf(element: Element): string {
  const copy = element.cloneNode(true) as Element;
  copy.querySelectorAll("[aria-hidden='true'], svg, kbd").forEach((node) => node.remove());
  return squash(copy.textContent);
}

const shorten = (text: string, max = 60) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** Hidden, or inside a dialog or the key bar, which are not parts of the page itself. */
function leftOut(element: Element): boolean {
  return Boolean(element.closest("[hidden], [aria-hidden='true'], [role='dialog'], [role='alertdialog'], footer"));
}

/** The page's own content: its main landmark, or the whole body on a page without one. */
const mainOf = (doc: Document) => doc.querySelector("main") ?? doc.body;

export type PageOutline = { kind: "sections" | "items"; names: string[]; more: number };

/**
 * The page's parts, named by their h2 headings, in order, at most `limit` with
 * how many more. Headings of the cards in a list (practice sets, results,
 * notifications) are items, not parts of the page, and are said as a list.
 */
export function pageSections(doc: Document = document, limit = 5): PageOutline {
  const sections: string[] = [];
  const items: string[] = [];
  for (const heading of mainOf(doc).querySelectorAll("h2")) {
    if (leftOut(heading)) continue;
    const name = shorten(textOf(heading), 45);
    const into = heading.closest("li, [role='listitem']") ? items : sections;
    if (name && !into.includes(name)) into.push(name);
  }
  const kind = sections.length ? "sections" : "items";
  const names = kind === "sections" ? sections : items;
  return { kind, names: names.slice(0, limit), more: Math.max(0, names.length - limit) };
}

/** The sentence under the page's title that says what the page is for; "" when it has none. */
export function pageIntro(doc: Document = document, max = 240): string {
  const title = mainOf(doc).querySelector("h1");
  if (!title) return "";
  const next = title.nextElementSibling;
  const intro = next?.tagName === "P" ? next : title.closest("header")?.querySelector("p");
  return intro && !leftOut(intro) ? shorten(textOf(intro), max) : "";
}

const TEXT = "h1, h2, h3, h4, h5, h6, p, li, dt, dd, th, td, legend, figcaption, [role='status'], [role='alert']";

export type PageLine =
  | { kind: "heading"; level: number; text: string }
  | { kind: "text"; text: string }
  | { kind: "list"; count: number }
  | { kind: "control"; element: Element };

/**
 * Everything on the page, top to bottom, the way a screen reader's "read all"
 * goes through it: headings, text, how long each list is, and every control.
 * `controls` is the selector of what counts as a control; a control is one
 * line, whatever it contains (a card that is a link is read as that link).
 */
export function pageLines(controls: string, doc: Document = document): PageLine[] {
  const lines: PageLine[] = [];
  const any = `${TEXT}, ul, ol, ${controls}`;
  /** The last control or text taken whole: what it contains has been said with it. */
  let whole: Element | null = null;
  for (const element of mainOf(doc).querySelectorAll(any)) {
    if (leftOut(element) || whole?.contains(element)) continue;
    // A section that is folded away is not on the page until it is opened.
    const folded = element.closest("details:not([open])");
    if (folded && !(element.tagName === "SUMMARY" && element.parentElement === folded)) continue;
    if (element.matches(controls)) {
      if (element instanceof HTMLInputElement && element.type === "hidden") continue;
      lines.push({ kind: "control", element });
      whole = element;
      continue;
    }
    if (element.tagName === "UL" || element.tagName === "OL") {
      const count = [...element.children].filter((child) => child.tagName === "LI").length;
      if (count > 1) lines.push({ kind: "list", count });
      continue;
    }
    // Made of smaller parts: each of them is read in its turn.
    if (element.querySelector(any)) continue;
    const text = textOf(element);
    if (!text) continue;
    whole = element;
    const level = /^H[1-6]$/.test(element.tagName) ? Number(element.tagName[1]) : 0;
    const last = lines[lines.length - 1];
    if (last && "text" in last && last.text === text) continue;
    lines.push(level ? { kind: "heading", level, text } : { kind: "text", text });
  }
  return lines;
}

const REGION = [
  "section",
  "aside",
  "nav",
  "form",
  "fieldset",
  "[role='region']",
  "[role='navigation']",
  "[role='search']",
  "[role='complementary']",
  "[role='dialog']",
  "[role='alertdialog']",
].join(",");

function regionName(region: Element): string {
  const label = squash(region.getAttribute("aria-label"));
  if (label) return label;
  const ids = squash(region.getAttribute("aria-labelledby"));
  if (ids) {
    const text = squash(
      ids
        .split(" ")
        .map((id) => region.ownerDocument.getElementById(id))
        .map((node) => (node ? textOf(node) : ""))
        .join(" "),
    );
    if (text) return text;
  }
  if (region instanceof HTMLFieldSetElement) {
    const legend = region.querySelector(":scope > legend");
    if (legend) return textOf(legend);
  }
  // A section titled by its first heading.
  if (region.tagName === "SECTION") {
    const heading = region.querySelector("h2, h3");
    if (heading) return textOf(heading);
  }
  return "";
}

/** The named part of the page an element is in, nearest first; "" when it is in none. */
export function sectionOf(element: Element): string {
  for (let region = element.closest(REGION); region; region = region.parentElement?.closest(REGION) ?? null) {
    const name = regionName(region);
    if (name) return shorten(name);
  }
  return "";
}

/** "2 of 5" for an item in a list of several; null otherwise. */
export function positionOf(element: Element): { n: number; total: number } | null {
  const item = element.closest("li, [role='listitem'], [role='option'], [role='tab'], [role='row']");
  if (!item?.parentElement) return null;
  const role = item.getAttribute("role");
  const siblings = [...item.parentElement.children].filter((child) =>
    role ? child.getAttribute("role") === role : child.tagName === "LI",
  );
  if (siblings.length < 2) return null;
  return { n: siblings.indexOf(item) + 1, total: siblings.length };
}
