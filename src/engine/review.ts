/**
 * The Duplicate Review screen (SPEC §6.7): for each duplicate key, every row of the key from both sheets, stacked,
 * with the columns lined up and the columns that stay the same told apart from the columns that differ. "Same" and
 * "differ" use the comparison rules of SPEC §8 (`valuesMatch`), including Threshold and Ignore sign.
 */
import { valuesMatch, type CompareSettings, type SideValue } from './compare';
import { checkSetup, usablePairs, type CheckSide } from './keycheck';
import { prepare, type PreparedRow } from './prepare';
import { cellReference, checkHeaderRow, headerTexts } from './sheet';
import { findHeaderColumns, headersMatch } from './text';
import type { ComparePair, KeyPair, Side, Value } from './types';

/**
 * A column of the stacked rows, in the order of SPEC §6.7: Key Pair columns, Compare Pair columns, then the
 * Comparison sheet's remaining columns, then the Reference sheet's remaining columns.
 */
export interface ReviewColumn {
  kind: 'key' | 'compare' | 'comparison-remaining' | 'reference-remaining';
  /**
   * A paired column is headed with the shared header name when both headers match (header matching rule), and with
   * `Comparison header / Reference header` when they differ. A remaining column is headed with its row-1 text, or
   * with `Column <letter>` when that is blank.
   */
  label: string;
  /** 0-based column on each side; null on the side the column does not belong to. */
  comparisonColumn: number | null;
  referenceColumn: number | null;
}

export interface ReviewRow {
  side: Side;
  /** Source row number (physical sheet row; the header is row 1). */
  row: number;
  /** One original value per review column; null where the column belongs to the other side's sheet. */
  values: (Value | null)[];
}

export interface ReviewKey {
  compositeKey: string;
  displayedKey: string;
  repeatsOn: Side[];
  counts: { comparison: number; reference: number };
  /** Comparison rows first, then Reference rows, each in source row order. */
  rows: ReviewRow[];
  /** Per review column: true when the column stays the same in every row (see `duplicateReview`). */
  same: boolean[];
}

export interface DuplicateReview {
  columns: ReviewColumn[];
  keys: ReviewKey[];
}

export interface ReviewInput {
  comparison: CheckSide;
  reference: CheckSide;
  keyPairs: readonly KeyPair[];
  comparePairs: readonly ComparePair[];
  settings: CompareSettings;
}

function pairedLabel(comparison: string, reference: string): string {
  return headersMatch(comparison, reference) ? comparison : `${comparison} / ${reference}`;
}

/** True when every two of the values match under SPEC §8. Every pair is checked, because a Threshold makes "matches"
 * non-transitive (1.0 ≈ 1.1 ≈ 1.2 with Threshold 0.1, but 1.0 and 1.2 differ). */
function allSame(values: SideValue[], settings: CompareSettings): boolean {
  for (let i = 0; i < values.length; i++) {
    for (let j = i + 1; j < values.length; j++) {
      if (!valuesMatch(values[i]!, values[j]!, settings)) return false;
    }
  }
  return true;
}

/**
 * The Duplicate Review for the Setup on the setup screen. It uses the Key Pairs and Compare Pairs that are complete
 * and found in row 1 (as the live key check does); a Compare Pair that is not complete yet is left out, and its
 * columns count as remaining columns. Returns null when there is nothing to review.
 *
 * - A paired column is the same when every stacked row, on both sides, has the same value.
 * - A remaining column is the same when every row of its own side has the same value.
 */
export function duplicateReview(input: ReviewInput): DuplicateReview | null {
  const { comparison, reference, settings } = input;
  if (checkHeaderRow(comparison.sheet, 'Comparison') || checkHeaderRow(reference.sheet, 'Reference')) return null;
  const comparisonHeaders = headerTexts(comparison.sheet);
  const referenceHeaders = headerTexts(reference.sheet);
  const keyPairs = usablePairs(input.keyPairs, comparisonHeaders, referenceHeaders).map((i) => input.keyPairs[i]!);
  if (keyPairs.length === 0) return null;
  const comparePairs = usablePairs(input.comparePairs, comparisonHeaders, referenceHeaders).map((i) => input.comparePairs[i]!);

  const prepared = prepare(checkSetup({ comparison, reference }, keyPairs, comparePairs), {
    comparison: comparison.sheet,
    reference: reference.sheet,
  });

  const columns: ReviewColumn[] = [];
  const column = (headers: string[], header: string) => findHeaderColumns(headers, header)[0]!;
  const addPaired = (kind: 'key' | 'compare', pair: KeyPair) => {
    columns.push({
      kind,
      label: pairedLabel(comparisonHeaders[column(comparisonHeaders, pair.comparison!)]!, referenceHeaders[column(referenceHeaders, pair.reference!)]!),
      comparisonColumn: column(comparisonHeaders, pair.comparison!),
      referenceColumn: column(referenceHeaders, pair.reference!),
    });
  };
  keyPairs.forEach((pair) => addPaired('key', pair));
  comparePairs.forEach((pair) => addPaired('compare', pair));
  const remaining = (headers: string[], used: Set<number>, kind: 'comparison-remaining' | 'reference-remaining') => {
    headers.forEach((header, c) => {
      if (used.has(c)) return;
      columns.push({
        kind,
        label: header.trim() === '' ? `Column ${cellReference(0, c).replace(/\d+$/, '')}` : header,
        comparisonColumn: kind === 'comparison-remaining' ? c : null,
        referenceColumn: kind === 'reference-remaining' ? c : null,
      });
    });
  };
  remaining(comparisonHeaders, new Set(prepared.comparison.keyColumns.concat(prepared.comparison.compareColumns)), 'comparison-remaining');
  remaining(referenceHeaders, new Set(prepared.reference.keyColumns.concat(prepared.reference.compareColumns)), 'reference-remaining');

  const byRow = (rows: PreparedRow[]) => new Map(rows.map((row) => [row.row, row]));
  const comparisonRows = byRow(prepared.comparison.rows);
  const referenceRows = byRow(prepared.reference.rows);
  const sideRow = (side: Side, prepared: PreparedRow): ReviewRow => ({
    side,
    row: prepared.row,
    values: columns.map((col) => {
      const c = side === 'Comparison' ? col.comparisonColumn : col.referenceColumn;
      return c === null ? null : prepared.cells[c]!;
    }),
  });

  const keys = prepared.duplicates.map((key): ReviewKey => {
    const rows = [
      ...key.rows.comparison.map((row) => sideRow('Comparison', comparisonRows.get(row)!)),
      ...key.rows.reference.map((row) => sideRow('Reference', referenceRows.get(row)!)),
    ];
    const same = columns.map((_, c) => {
      const values: SideValue[] = [];
      for (const row of rows) {
        const value = row.values[c];
        if (value === null || value === undefined) continue;
        values.push({ value, date1904: row.side === 'Comparison' ? comparison.sheet.date1904 : reference.sheet.date1904 });
      }
      return allSame(values, settings);
    });
    return {
      compositeKey: key.compositeKey,
      displayedKey: key.displayedKey,
      repeatsOn: key.repeatsOn,
      counts: { comparison: key.rows.comparison.length, reference: key.rows.reference.length },
      rows,
      same,
    };
  });
  return { columns, keys };
}
