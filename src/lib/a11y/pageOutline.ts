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
