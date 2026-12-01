import { vi } from "@/shared/strings/vi";

/** How a typed character, a code, or a field's content is said aloud. */

const t = vi.app.feedback.typing;
/** Longer than this, or with a space in it, an entry is text, not a code to spell. */
const SPELL_LIMIT = 40;

export type Field = HTMLInputElement | HTMLTextAreaElement;

const TEXT_TYPES = new Set(["text", "email", "search", "tel", "url", "number", "password", ""]);

export function asField(target: EventTarget | null): Field | null {
  if (target instanceof HTMLTextAreaElement) return target;
  if (target instanceof HTMLInputElement && TEXT_TYPES.has(target.type)) return target;
  return null;
}

export const isPassword = (field: Field) => field instanceof HTMLInputElement && field.type === "password";

/** One character as it should be heard: letters in capitals, so "a" is not read as a word. */
export function sayChar(char: string): string {
  if (/\s/.test(char)) return t.space;
  const symbol = t.symbols[char as keyof typeof t.symbols];
  if (symbol) return symbol;
  return char.toLocaleUpperCase("en");
}

/**
 * A code, an ID or an email, said so it can be checked: digits one by one,
 * short letter runs spelled, longer letter runs said as a word, symbols named.
 */
export function spellOut(value: string): string {
  const pieces: string[] = [];
  for (const [run] of value.matchAll(/[A-Za-zÀ-ỹ]+|\d|[^A-Za-zÀ-ỹ\d]/g)) {
    if (/^[A-Za-zÀ-ỹ]+$/.test(run)) {
      // A word has a vowel and is long enough not to be an abbreviation.
      if (run.length >= 4 && /[aeiouyà-ỹ]/i.test(run)) pieces.push(run.toLocaleLowerCase("en"));
      else pieces.push(...[...run].map(sayChar));
    } else pieces.push(sayChar(run));
  }
  return pieces.join(" ");
}

export const isText = (value: string) => /\s/.test(value.trim()) || value.length > SPELL_LIMIT;

/** What a field holds, as it should be heard. */
export function describeValue(field: Field): string {
  const value = field.value;
  if (!value) return t.empty;
  if (isPassword(field)) return t.characters(value.length);
  return isText(value) ? value : spellOut(value);
}

