/** Composite keys and displayed keys (SPEC §6.1, §6.2). */
import { formatDate, parseDateText } from './dates';
import { excelErrorOf } from './errors';
import { numberToKeyText } from './numbers';
import { cleanText, codePointLength } from './text';
import type { Value } from './types';
import { datePartText, displayText } from './values';

/**
 * A key value as text, before padding (SPEC §6.1 steps 1 and 2):
 * - number cells in their shortest exact form, whole numbers without a decimal part;
 * - date cells, and text in a date format of SPEC §8.3, as `dd/mm/yyyy` without any time;
 * - boolean cells as `TRUE` or `FALSE`; Excel errors as their code;
 * - other text as it is, after cleaning whitespace (non-breaking spaces and tabs become spaces, zero-width characters
 *   are removed, leading and trailing spaces trimmed). Numbers stored as text are not reformatted.
 * A blank value gives `''`.
 */
export function keyText(value: Value): string {
  switch (value.type) {
    case 'blank':
      return '';
    case 'number':
      return numberToKeyText(value.number);
    case 'date':
      return datePartText(value);
    case 'boolean':
      return value.boolean ? 'TRUE' : 'FALSE';
    case 'error':
      return value.error;
    case 'text': {
      const error = excelErrorOf(value);
      if (error) return error;
      const cleaned = cleanText(value.text);
      const date = parseDateText(cleaned);
      return date ? formatDate(date) : cleaned;
    }
  }
}

/**
 * The common length of a Key Pair (SPEC §6.1 step 3): the longest key text across both columns of the pair
 * combined, in characters (Unicode code points).
 */
export function padLength(...columns: readonly (readonly string[])[]): number {
  let length = 0;
  for (const column of columns) for (const text of column) length = Math.max(length, codePointLength(text));
  return length;
}

/** Left-pads a key text with zeros to the pair's common length. Blank values are never padded and stay blank. */
export function padKeyText(text: string, length: number): string {
  if (text === '') return '';
  const missing = length - codePointLength(text);
  return missing > 0 ? '0'.repeat(missing) + text : text;
}

/** Escapes a key part so a `|` inside a value cannot collide with the separator (SPEC §6.2). */
export function escapeKeyPart(part: string): string {
  return part.replace(/\\/g, '\\\\').replace(/\|/g, '\\|');
}

/**
 * The composite key used for matching: the padded key parts, escaped and joined with `|`, in Key Pairs order.
 * Keys match case-insensitively, so the key is held in lower case (SPEC §6.2).
 */
export function compositeKey(parts: readonly string[]): string {
  return parts.map(escapeKeyPart).join('|').toLowerCase();
}

/** The part of the displayed key a value gives: its original text, a date cell as `dd/mm/yyyy` (SPEC §6.2). */
export function displayedKeyPart(value: Value): string {
  return value.type === 'date' ? datePartText(value) : displayText(value);
}

/** The displayed key text of a key whose every part is blank (SPEC §6.2). */
export const BLANK_DISPLAYED_KEY = '(blank)';

/**
 * The displayed key (SPEC §6.2): the original values joined with `|`, without padding or case changes. A `|` inside
 * a value is shown as it is. A key whose parts are all blank shows as `(blank)`.
 */
export function displayedKey(originals: readonly Value[], parts: readonly string[]): string {
  if (parts.every((part) => part === '')) return BLANK_DISPLAYED_KEY;
  return originals.map(displayedKeyPart).join('|');
}
