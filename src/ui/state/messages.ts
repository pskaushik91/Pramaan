/**
 * The setup screen's status texts that the spec words: the live key check lines (SPEC §6.4) and the duplicate
 * confirmation pop-up (SPEC §6.5). Pure functions over the engine's counts.
 */
import type { DuplicateCounts, KeyCheck, KeyCheckSide } from '../../engine';

/** A count with a thousands separator, the same in every browser (`1,204`; phase 0 ruling R21). */
export function formatCount(count: number): string {
  return String(count).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

export type KeyCheckLine =
  | { kind: 'unique'; text: string }
  | { kind: 'side-unique'; side: 'Comparison' | 'Reference'; text: string }
  | { kind: 'duplicates'; side: 'Comparison' | 'Reference'; text: string }
  | { kind: 'groups'; side: 'Comparison' | 'Reference'; text: string }
  | { kind: 'long-numeric-id'; text: string };

function sideLine(side: 'Comparison' | 'Reference', check: KeyCheckSide): KeyCheckLine {
  if (check.groups !== null) {
    return {
      kind: 'groups',
      side,
      text: `${side}: ${formatCount(check.rows)} ${plural(check.rows, 'row', 'rows')} → ${formatCount(check.groups)} ${plural(check.groups, 'group', 'groups')} after aggregation`,
    };
  }
  if (check.duplicateKeys > 0) {
    const keys = check.duplicateKeys === 1 ? '1 key repeats' : `${formatCount(check.duplicateKeys)} keys repeat`;
    return {
      kind: 'duplicates',
      side,
      text: `⚠ ${keys} in ${side} (${formatCount(check.duplicateRows)} rows). Handling: ${check.duplicateHandling}.`,
    };
  }
  return { kind: 'side-unique', side, text: `✓ Key is unique in ${side} (${formatCount(check.rows)} ${plural(check.rows, 'row', 'rows')})` };
}

/**
 * The live key check's status lines (SPEC §6.4). When neither side is aggregated and the key is unique on both, one
 * line says so. Otherwise each side has its own line: its duplicates (with the side's handling), its groups after
 * aggregation, or that its key is unique. A warning follows for each key column holding long numeric IDs.
 */
export function keyCheckLines(check: KeyCheck): KeyCheckLine[] {
  const { comparison, reference } = check;
  const lines: KeyCheckLine[] = [];
  const plain = (side: KeyCheckSide) => side.groups === null && side.duplicateKeys === 0;
  if (plain(comparison) && plain(reference)) {
    lines.push({ kind: 'unique', text: `✓ Key is unique in both files (${formatCount(comparison.rows)} and ${formatCount(reference.rows)} rows)` });
  } else {
    lines.push(sideLine('Comparison', comparison), sideLine('Reference', reference));
  }
  const columns = [...new Set([...comparison.longNumericIdColumns, ...reference.longNumericIdColumns])];
  for (const column of columns) {
    lines.push({
      kind: 'long-numeric-id',
      text: `⚠ ${column} holds numbers longer than 15 digits. Excel may already have changed their last digits.`,
    });
  }
  return lines;
}

/** The duplicate confirmation pop-up's message (SPEC §6.5); the counts are keys, not rows. */
export function duplicatePopupText(counts: DuplicateCounts): string {
  const opening = counts.total === 1 ? 'There is 1 duplicate key' : `There are ${formatCount(counts.total)} duplicate keys`;
  return `${opening} (Comparison: ${formatCount(counts.comparison)}, Reference: ${formatCount(counts.reference)}). Do you want to proceed?`;
}

/** An example of the key a side builds: the displayed key of its first row (decision F19). */
export interface ExampleKey {
  side: 'Comparison' | 'Reference';
  /** Source row number. */
  row: number;
  /** The displayed key: the row's key values joined with `|`, in Key Pairs order (SPEC §6.2). */
  key: string;
}

/**
 * The example keys under the Key Pairs table: for each side, the displayed key of its first row (after empty rows
 * are skipped), so the user sees what the composite key looks like as Key Pairs are added, removed or reordered.
 */
export function exampleKeys(check: KeyCheck): ExampleKey[] {
  const sides = [
    ['Comparison', check.prepared.comparison],
    ['Reference', check.prepared.reference],
  ] as const;
  return sides.flatMap(([side, prepared]) => {
    const first = prepared.rows[0];
    return first ? [{ side, row: first.row, key: first.displayedKey }] : [];
  });
}

/**
 * The group count shown in the Aggregation section beside a side set to Aggregate by key (decision F20): the same
 * line the live key check shows for that side. Null when the side is not aggregated or the check isn't available.
 */
export function aggregationLine(check: KeyCheck | null, side: 'Comparison' | 'Reference'): string | null {
  if (!check) return null;
  const line = keyCheckLines(check).find((candidate) => candidate.kind === 'groups' && candidate.side === side);
  return line?.text ?? null;
}
