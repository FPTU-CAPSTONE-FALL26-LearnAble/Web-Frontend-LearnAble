import { confirmAction, playCue, speak, speakAll, type Cue } from "@/lib/a11y/feedback";
import { pageIntro, pageLines, pageSections, positionOf, sectionOf, type PageOutline } from "@/lib/a11y/pageOutline";
import { asField, describeValue } from "@/lib/a11y/spell";
import { vi } from "@/shared/strings/vi";

/**
 * Confirms every action on every page, without each page having to ask:
 * pressing a button, following a link, checking a box, choosing an option,
 * opening or closing a section, and arriving on a new page.
 *
 * Moving between controls with Tab or the arrow keys names the control
 * reached and its kind ("Password, password field"), and resting the mouse on
 * a control does the same ("Hovering over Sign in, button"), in words only.
 *
 * Blind-first orientation, kept short: a page that opens says its name, then
 * what it is for and its parts ("3 sections: Upcoming, Past, Filters"); moving
 * into another part says that part's name once ("Upcoming section. View
 * details, button, 2 of 5"); Alt+W says where the student is, at any time; and
 * Alt+A reads the whole page from the top, text as well as controls, the way a
 * screen reader's "read all" does.
 *
 * Each action plays a short tone (Sounds, on by default) and, when "Read
 * confirmations aloud" is on, says what happened: "Send", "Large, selected",
 * "Read answers aloud, checked", "Exam schedule page".
 *
 * A control that already confirms itself in its own words carries
 * `data-feedback="self"` and is left alone here.
 *
 * None of it goes to the aria-live region: a screen reader already reads the
 * control and its new state by itself, so writing it again would be heard
 * twice. The words are for students who see too little to follow the screen
 * but do not run a screen reader.
 */

const t = vi.app.feedback;

const CONTROL = [
  "a[href]",
  "button",
  "summary",
  "input[type='checkbox']",
  "input[type='radio']",
  "input[type='submit']",
  "input[type='button']",
  "[role='button']",
  "[role='link']",
  "[role='tab']",
  "[role='menuitem']",
  "[role='menuitemradio']",
  "[role='menuitemcheckbox']",
  "[role='option']",
  "[role='checkbox']",
  "[role='switch']",
  "[role='radio']",
].join(",");

const squash = (text: string | null | undefined) => (text ?? "").replace(/\s+/g, " ").trim();

/** Visible text without the parts hidden from assistive technology (icons, key hints). */
function visibleText(element: Element): string {
  const copy = element.cloneNode(true) as Element;
  copy.querySelectorAll("[aria-hidden='true'], svg, kbd").forEach((node) => node.remove());
  // Each piece of text on its own, so a title and the line under it do not run together.
  const pieces: string[] = [];
  const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) pieces.push(node.textContent ?? "");
  return squash(pieces.join(" ")).replace(/\s+([,.;:!?])/g, "$1");
}

/**
 * A short accessible name: aria-label, then aria-labelledby, then a form
 * control's label, then its text. Long names are cut, so a tone is not
 * followed by a paragraph.
 */
export function nameOf(element: Element): string {
  const label = squash(element.getAttribute("aria-label"));
  let name = label;
  if (!name) {
    const ids = squash(element.getAttribute("aria-labelledby"));
    if (ids) {
      name = squash(
        ids
          .split(" ")
          .map((id) => document.getElementById(id))
          .map((node) => (node ? visibleText(node) : ""))
          .join(" "),
      );
    }
  }
  // A field is named by its label; a drop-down list is not named by the option it shows.
  if (
    !name &&
    (element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement) &&
    element.labels?.length
  ) {
    name = visibleText(element.labels[0]);
  }
  if (!name && element instanceof HTMLInputElement) name = squash(element.value);
  if (!name) name = visibleText(element);
  return name.length > 80 ? `${name.slice(0, 77)}…` : name;
}

/** What kind of control it is, in a word or two: "text field", "button", "link". */
export function kindOf(element: Element): string {
  const k = t.kinds;
  const role = element.getAttribute("role");
  if (role) {
    const byRole: Record<string, string> = {
      button: k.button,
      link: k.link,
      tab: k.tab,
      checkbox: k.checkbox,
      switch: k.switch,
      radio: k.radio,
      option: k.option,
      combobox: k.dropDown,
      listbox: k.dropDown,
      textbox: k.textField,
      menuitem: k.menuItem,
      menuitemradio: k.menuItem,
      menuitemcheckbox: k.menuItem,
    };
    if (byRole[role]) return byRole[role];
  }
  if (element instanceof HTMLInputElement) {
    if (element.type === "password") return k.passwordField;
    if (element.type === "checkbox") return k.checkbox;
    if (element.type === "radio") return k.radio;
    if (["submit", "button", "reset"].includes(element.type)) return k.button;
    return k.textField;
  }
  if (element instanceof HTMLTextAreaElement) return k.textArea;
  if (element instanceof HTMLSelectElement) return k.dropDown;
  if (element instanceof HTMLButtonElement) return k.button;
  if (element instanceof HTMLAnchorElement) return k.link;
  if (element.tagName === "SUMMARY") return k.disclosure;
  return "";
}

const isDisabled = (element: Element) =>
  element.matches(":disabled") || element.getAttribute("aria-disabled") === "true";

/** What the student hears once the control has taken its new state. */
export function describeAction(element: Element): { message: string; cue: Cue } | null {
  const name = nameOf(element);
  if (!name) return null;
  const role = element.getAttribute("role");
  const checkedAttr = element.getAttribute("aria-checked");

  if (element instanceof HTMLInputElement && element.type === "checkbox") {
    return { message: element.checked ? t.checked(name) : t.unchecked(name), cue: element.checked ? "done" : "cancel" };
  }
  if (element instanceof HTMLInputElement && element.type === "radio") {
    return { message: t.selected(name), cue: "done" };
  }
  if (role === "checkbox" || role === "switch" || role === "menuitemcheckbox") {
    const on = checkedAttr === "true";
    return { message: on ? t.checked(name) : t.unchecked(name), cue: on ? "done" : "cancel" };
  }
  if (role === "radio" || role === "menuitemradio" || role === "option") {
    return { message: t.selected(name), cue: "done" };
  }
  if (role === "tab") return { message: t.tab(name), cue: "move" };
  if (element.tagName === "SUMMARY") {
    const open = element.parentElement instanceof HTMLDetailsElement && element.parentElement.open;
    return { message: open ? t.expanded(name) : t.collapsed(name), cue: "move" };
  }
  const pressed = element.getAttribute("aria-pressed");
  if (pressed !== null) {
    return { message: pressed === "true" ? t.selected(name) : t.notSelected(name), cue: pressed === "true" ? "done" : "cancel" };
  }
  const expanded = element.getAttribute("aria-expanded");
  if (expanded !== null) {
    return { message: expanded === "true" ? t.expanded(name) : t.collapsed(name), cue: "move" };
  }
  return { message: name, cue: "press" };
}

/** A link to another page is confirmed by the page itself when it opens. */
function leavesPage(element: Element): boolean {
  if (!(element instanceof HTMLAnchorElement)) return false;
  if (element.target === "_blank") return false;
  try {
    const url = new URL(element.href, location.href);
    return url.origin === location.origin && url.pathname !== location.pathname;
  } catch {
    return false;
  }
}

const describeOutline = ({ kind, names, more }: PageOutline) =>
  kind === "sections" ? t.sections(names, more) : t.items(names, more);

/** A control as it is read out: its name and kind, then what a field holds or whether a toggle is on. */
function describeControl(element: Element): string {
  const field = asField(element);
  const value = field && field.value ? describeValue(field) : "";
  const choice = element instanceof HTMLSelectElement ? squash(element.selectedOptions[0]?.textContent) : "";
  const on =
    element.getAttribute("aria-pressed") === "true" ||
    element.getAttribute("aria-checked") === "true" ||
    (element instanceof HTMLInputElement && /^(checkbox|radio)$/.test(element.type) && element.checked);
  const named = t.focused(nameOf(element), kindOf(element));
  return [on ? t.selected(named) : named, choice || value].filter(Boolean).join(", ");
}

/** The whole page as spoken lines, in reading order, ending with "End of page". */
export function readablePage(): string[] {
  const lines = pageLines(`${CONTROL}, input, select, textarea`).map((line) => {
    if (line.kind === "heading") return line.level === 2 ? t.inSection(line.text) : line.text;
    if (line.kind === "list") return t.list(line.count);
    if (line.kind === "control") return describeControl(line.element);
    return line.text;
  });
  return [...lines.filter(Boolean), t.endOfPage];
}

/** "Exam schedule — LearnAble" → "Exam schedule". */
const pageName = (title: string) => squash(title.split(/\s+[—–-]\s+/)[0]);

/**
 * Starts confirming actions for the whole document. Mount once, near the root.
 * Returns the function that stops it.
 */
export function listenForActions(): () => void {
  // The name of the control under the mouse, waiting to be read (see onPointerMove).
  let hoverTimer: number | undefined;
  const cancelHover = () => window.clearTimeout(hoverTimer);

  const onClick = (event: MouseEvent) => {
    cancelHover();
    const target = event.target instanceof Element ? event.target.closest(CONTROL) : null;
    if (!target || isDisabled(target)) return;
    // A control that confirms itself, with its own words, opts out.
    if (target.closest("[data-feedback='self']")) return;
    // The new page names itself when it opens; here, only the click.
    if (leavesPage(target)) {
      playCue("press");
      return;
    }
    if (target instanceof HTMLAnchorElement && target.target === "_blank") {
      confirmAction(t.opening(nameOf(target)), { cue: "move", live: false });
      return;
    }
    // Read the state after the page has reacted to the click.
    window.setTimeout(() => {
      const action = describeAction(target);
      if (action) confirmAction(action.message, { cue: action.cue, live: false, interrupt: true });
    }, 60);
  };

  const onChange = (event: Event) => {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement)) return;
    const option = target.selectedOptions[0];
    if (!option) return;
    confirmAction(t.selected(squash(option.textContent)), { cue: "done", live: false, interrupt: true });
  };

  // Moving with the keyboard (Tab, arrows, Home, End) names the control reached,
  // in words only: a tone on every step would be noise. Focus that a page moves
  // by itself, such as onto a new page's heading, is not a step the student took.
  let keyMove = false;
  /** The part of the page last named, so it is said once on the way in, not on every step. */
  let lastSection = "";
  const onKeyDown = (event: KeyboardEvent) => {
    keyMove = /^(Tab|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Home|End)$/.test(event.key);
    // Alt+W, "where am I": the page, the part of it and the control, then what the page holds.
    // `code`, not `key`: on a Mac, Alt+W types "∑".
    if (event.altKey && !event.ctrlKey && !event.metaKey && event.code === "KeyW") {
      event.preventDefault();
      const focused = document.activeElement;
      const onControl = focused && focused !== document.body && focused.matches(`${CONTROL}, input, select, textarea`);
      const section = focused && focused !== document.body ? sectionOf(focused) : "";
      const outline = pageSections();
      const here = t.whereAmI(t.opened(pageName(document.title)), section, onControl ? t.focused(nameOf(focused), kindOf(focused)) : "");
      playCue("move");
      speak(outline.names.length ? `${here}. ${describeOutline(outline)}` : here, { force: true, interrupt: true });
    }
    // Alt+A, "read all": the whole page from the top, whether or not reading aloud is on.
    // Ctrl or Esc stops it. `code`, not `key`: on a Mac, Alt+A types "å".
    if (event.altKey && !event.ctrlKey && !event.metaKey && event.code === "KeyA") {
      event.preventDefault();
      playCue("move");
      speakAll([t.opened(pageName(document.title)), ...readablePage()], { force: true });
    }
  };
  const onFocus = (event: FocusEvent) => {
    if (!keyMove) return;
    keyMove = false;
    const target = event.target instanceof Element ? event.target : null;
    if (!target || !target.matches(`${CONTROL}, input, select, textarea, [tabindex]`)) return;
    if (target.closest("[data-feedback='self']")) return;
    const name = nameOf(target);
    if (!name) return;
    // A field that already holds something says what, so the student can check it.
    const field = asField(target);
    const value = field && field.value ? describeValue(field) : "";
    const place = positionOf(target);
    const control = [t.focused(name, kindOf(target)), place && t.position(place.n, place.total), value]
      .filter(Boolean)
      .join(", ");
    // Entering another part of the page names it first, once.
    const section = sectionOf(target);
    const entered = section && section !== lastSection ? t.inSection(section) : "";
    lastSection = section;
    speak(entered ? `${entered}. ${control}` : control, { interrupt: true });
  };

  // Resting the mouse on a control names it: "Hovering over Password, password field".
  // A short pause first, so sweeping across the page does not read every control
  // on the way; touch and pen are left out, since a tap is already a click.
  //
  // Only a mouse that really moved counts. When a new page draws itself under a
  // mouse that has not moved, the browser still reports the pointer as over the
  // new control (and sends moves to the same spot); reading that would talk over
  // the new page's name, so it is ignored. A click cancels the pending name too:
  // the click's own confirmation, or the new page, is what the student wants to hear.
  let hovered: Element | null = null;
  let lastX = Number.NaN;
  let lastY = Number.NaN;
  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType && event.pointerType !== "mouse") return;
    if (event.clientX === lastX && event.clientY === lastY) return;
    lastX = event.clientX;
    lastY = event.clientY;
    const target = event.target instanceof Element ? event.target.closest(`${CONTROL}, input, select, textarea`) : null;
    if (target === hovered) return;
    hovered = target;
    cancelHover();
    if (!target || (target instanceof HTMLInputElement && target.type === "hidden")) return;
    if (target.closest("[data-feedback='self']")) return;
    hoverTimer = window.setTimeout(() => {
      // Gone with the page it was on.
      if (!target.isConnected) return;
      const name = nameOf(target);
      if (name) speak(t.hovering(name, kindOf(target)), { interrupt: true });
    }, 300);
  };

  // Every page sets its own document title; a new title means a new page.
  let lastPage = pageName(document.title);
  const onTitle = () => {
    const page = pageName(document.title);
    if (!page || page === lastPage) return;
    lastPage = page;
    lastSection = "";
    cancelHover();
    // A site that names its own pages on arrival (the public site says only
    // "Page 3: Our solution") gets the tone here, not the page name or its outline.
    if (document.querySelector("[data-page-arrival='self']")) {
      window.clearTimeout(outlineTimer);
      playCue("move");
      return;
    }
    confirmAction(t.opened(page), { cue: "move", live: false, interrupt: true });
    // Then what the page holds, once it has drawn: its parts, by their headings.
    window.clearTimeout(outlineTimer);
    outlineTimer = window.setTimeout(() => {
      if (pageName(document.title) !== page) return;
      // What the page is for, then its parts, by their headings.
      const outline = pageSections();
      const about = [pageIntro(), outline.names.length ? describeOutline(outline) : ""].filter(Boolean).join(" ");
      if (about) speak(about);
    }, 900);
  };
  let outlineTimer: number | undefined;
  const observer = typeof MutationObserver === "undefined" ? null : new MutationObserver(onTitle);
  observer?.observe(document.head, { subtree: true, childList: true, characterData: true });

  document.addEventListener("click", onClick, true);
  document.addEventListener("change", onChange, true);
  document.addEventListener("keydown", onKeyDown, true);
  document.addEventListener("focusin", onFocus, true);
  document.addEventListener("pointermove", onPointerMove, true);
  return () => {
    cancelHover();
    window.clearTimeout(outlineTimer);
    document.removeEventListener("pointermove", onPointerMove, true);
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("change", onChange, true);
    document.removeEventListener("keydown", onKeyDown, true);
    document.removeEventListener("focusin", onFocus, true);
    observer?.disconnect();
  };
}
