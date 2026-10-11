/**
 * Text cleaning (SPEC §8.1, §6.1 step 2) and the header matching rule (SPEC §4.2).
 * Every rule that cleans or matches text uses these functions.
 */

/** Non-breaking spaces (no-break, narrow no-break, figure space) and tabs are treated as ordinary spaces. */
const SPACE_LIKE = /[\u00A0\u202F\u2007\t]/g;
/** Zero-width characters are removed: zero-width space, non-joiner, joiner, word joiner and the BOM. */
const ZERO_WIDTH = /[\u200B\u200C\u200D\u2060\uFEFF]/g;
/** Trimmed from both ends: spaces, and line breaks (an Alt+Enter at the end of a cell). Owner ruling, Phase 1 Q1. */
const EDGE_SPACES = /^[ \r\n\u2028\u2029]+|[ \r\n\u2028\u2029]+$/g;

/**
 * Cleans text for matching and comparing (SPEC §8.1): non-breaking spaces and tabs become spaces, zero-width
 * characters are removed, and leading and trailing spaces and line breaks are trimmed. Internal spaces and line
 * breaks are kept exactly.
 */
export function cleanText(text: string): string {
  return text.replace(SPACE_LIKE, ' ').replace(ZERO_WIDTH, '').replace(EDGE_SPACES, '');
}

/** True when text is blank after cleaning: empty, or holding only spaces and line breaks (SPEC §3 "Empty rows", §8 rule 2). */
export function isBlankText(text: string): boolean {
  return cleanText(text) === '';
}

/**
 * The header matching rule (SPEC §4.2): trim leading and trailing spaces, treat non-breaking spaces and tabs as
 * ordinary spaces, and ignore case. Two headers match when their normalised forms are equal.
 */
export function normaliseHeader(header: string): string {
  return header.replace(SPACE_LIKE, ' ').replace(EDGE_SPACES, '').toLowerCase();
}

export function headersMatch(a: string, b: string): boolean {
  return normaliseHeader(a) === normaliseHeader(b);
}

/**
 * The 0-based columns of `headers` that match `wanted` under the header matching rule. Blank headers never
 * match. More than one result means the header is ambiguous (SPEC §4.8).
 */
export function findHeaderColumns(headers: readonly string[], wanted: string): number[] {
  const target = normaliseHeader(wanted);
  if (target === '') return [];
  const found: number[] = [];
  headers.forEach((header, column) => {
    if (normaliseHeader(header) === target) found.push(column);
  });
  return found;
}

/** File and sheet names are compared after Unicode NFC normalisation (SPEC §4.9). */
export function sameName(a: string, b: string): boolean {
  return a.normalize('NFC') === b.normalize('NFC');
}

/** Length in Unicode code points, so a character outside the BMP counts once. */
export function codePointLength(text: string): number {
  return Array.from(text).length;
}
