/**
 * Side labels (decision F26, SPEC §2): the short name that stands for a side wherever the app or the export
 * describes that side's data, derived from the side's file name. Role words name roles; side labels name data. The
 * engine keeps its `Side` values and stored statuses; this module turns them into the text people read. Kept free
 * of React and the DOM so Node tests and the export can use it.
 */
import type { DuplicateNotePart, RowStatus, Side } from '../../engine';
import type { SetupState } from './setup';

/** The file and sheet chosen on each side; the engine's `Setup` has this shape. */
export interface SideNames {
  comparison: { file: string; sheet: string };
  reference: { file: string; sheet: string };
}

export interface SideLabels {
  comparison: string;
  reference: string;
}

/** On screen, a label longer than this many characters is shortened in the middle (SPEC §2). */
const SHORT_LIMIT = 24;
const SHORT_HEAD = 12;
const SHORT_TAIL = 11;
const SEPARATOR = ' · ';
const ROLE_WORDS = new Set(['Comparison', 'Reference']);

/** A file name without its last extension. A name with no extension, or whose only dot leads it, is its own stem. */
function stemOf(file: string): string {
  const dot = file.lastIndexOf('.');
  return dot > 0 ? file.slice(0, dot) : file;
}

/** Rule 1's label for one side: the stem, or the full name when the stem is a role word (SPEC §2). */
const plainLabel = (file: string) => (ROLE_WORDS.has(stemOf(file)) ? file : stemOf(file));

/** Each side's label: the first of rules 1 to 4 (SPEC §2) that gives the two sides different labels. */
export function sideLabels(names: SideNames): SideLabels {
  const c = { file: names.comparison.file.normalize('NFC'), sheet: names.comparison.sheet.normalize('NFC') };
  const r = { file: names.reference.file.normalize('NFC'), sheet: names.reference.sheet.normalize('NFC') };
  const candidates: [string, string][] = [
    [plainLabel(c.file), plainLabel(r.file)],
    [c.file, r.file],
    [stemOf(c.file) + SEPARATOR + c.sheet, stemOf(r.file) + SEPARATOR + r.sheet],
  ];
  const found = candidates.find(([comparison, reference]) => comparison !== reference);
  const [comparison, reference] = found ?? [`${candidates[2]![0]} (Comparison)`, `${candidates[2]![1]} (Reference)`];
  return { comparison, reference };
}

/** A label as shown on screen: over 24 characters, its first 12 and last 11 around `…` (SPEC §2). */
export function shortLabel(label: string): string {
  const chars = Array.from(label);
  if (chars.length <= SHORT_LIMIT) return label;
  return `${chars.slice(0, SHORT_HEAD).join('')}…${chars.slice(-SHORT_TAIL).join('')}`;
}

/**
 * The labels as shown on screen: each one shortened (SPEC §2). When the two would shorten to the same text (names that
 * differ only in the middle, such as `Reconciliation_EU_2026-10-14` and `Reconciliation_US_2026-10-14`), both are
 * shown in full, so the sides can always be told apart.
 */
export function screenLabels(names: SideNames): SideLabels {
  const full = sideLabels(names);
  const short = { comparison: shortLabel(full.comparison), reference: shortLabel(full.reference) };
  return short.comparison === short.reference ? full : short;
}

/**
 * The hover text of a displayed text (SPEC §2): the text with every shortened label in full; undefined when the text
 * holds no shortened label.
 */
export function fullTextOf(text: string, short: SideLabels, full: SideLabels): string | undefined {
  let whole = text;
  for (const side of ['comparison', 'reference'] as const) {
    if (short[side] !== full[side]) whole = whole.split(short[side]).join(full[side]);
  }
  return whole === text ? undefined : whole;
}

/** The label of a side. */
export const labelOf = (side: Side, labels: SideLabels): string => (side === 'Comparison' ? labels.comparison : labels.reference);

/** A side status as shown: `Only in <side label>` (SPEC §8.5). */
export const onlyInText = (label: string): string => `Only in ${label}`;

/** A row's status: the engine's `RowStatus` and, in the export's Annotated Comparison only, `Filtered out` (F31, SPEC §8.5). */
export type DisplayedStatus = RowStatus | 'Filtered out';

/** A stored status as shown: the two side statuses name the side's label; the others are shown as written (SPEC §8.5). */
export function rowStatusText(status: DisplayedStatus, labels: SideLabels): string {
  if (status === 'Only in Comparison') return onlyInText(labels.comparison);
  if (status === 'Only in Reference') return onlyInText(labels.reference);
  return status;
}

/** A Duplicate Note worded with the labels: `<side label>: first of 3 rows used`, parts joined with `; ` (SPEC §9.2). */
export function duplicateNoteText(parts: readonly DuplicateNotePart[], labels: SideLabels): string {
  return parts.map((part) => `${labelOf(part.side, labels)}: ${part.which} of ${part.of} rows used`).join('; ');
}

/** The legend above the results (SPEC §9.1): the file and sheet behind each role, in full. */
export function legendItems(names: SideNames): { role: Side; text: string }[] {
  const text = (side: { file: string; sheet: string }) => (side.file + SEPARATOR + side.sheet).normalize('NFC');
  return [
    { role: 'Comparison', text: text(names.comparison) },
    { role: 'Reference', text: text(names.reference) },
  ];
}

/** The labels of the setup screen's current choice, full or shortened; null until both sides have a file and a sheet. */
export function sideLabelsOf(state: Pick<SetupState, 'comparison' | 'reference'>, short: boolean): SideLabels | null {
  const { comparison, reference } = state;
  if (!comparison.file || !comparison.sheet || !reference.file || !reference.sheet) return null;
  const names: SideNames = {
    comparison: { file: comparison.file, sheet: comparison.sheet },
    reference: { file: reference.file, sheet: reference.sheet },
  };
  return short ? screenLabels(names) : sideLabels(names);
}
