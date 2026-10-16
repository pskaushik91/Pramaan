/**
 * The live key check (SPEC §6.4): what the setup screen shows under the Key Pairs table while the user edits the
 * Setup. It reuses preparation (SPEC §6.1–6.3), so it counts rows, composite keys, duplicate keys and long numeric
 * IDs exactly as Run does. It never blocks the run.
 */
import { prepare, type PreparedData } from './prepare';
import { checkHeaderRow, headerTexts } from './sheet';
import { findHeaderColumns } from './text';
import type { Aggregation, ComparePair, DuplicateHandling, KeyPair, RowFilter, Setup } from './types';
import type { Sheet } from './workbook';

/** One side as the setup screen has it: the sheet read when it was selected, and the side's settings. */
export interface CheckSide {
  sheet: Sheet;
  aggregation: Aggregation;
  duplicateHandling: DuplicateHandling;
  /** The side's row filters as on the setup screen; filters that are not complete are ignored. */
  filters: RowFilter[];
}

export interface KeyCheckSide {
  /** Rows after empty rows are skipped and after the row filters (the kept rows). */
  rows: number;
  aggregated: boolean;
  /** Duplicate keys on this side and their rows (0 on an aggregated side, which is unique by construction). */
  duplicateKeys: number;
  duplicateRows: number;
  /** On an aggregated side, the number of Groups (distinct composite keys); otherwise null. */
  groups: number | null;
  duplicateHandling: DuplicateHandling;
  /** Key column headers holding numbers longer than 15 digits or in scientific notation (SPEC §6.8). */
  longNumericIdColumns: string[];
  /**
   * Keys of this side that match only rows the row filters removed from the other side, so they will show as `Only in`
   * this side (design §7.3). Keys this side will exclude as duplicates are not counted.
   */
  strandedKeys: number;
}

export interface KeyCheck {
  comparison: KeyCheckSide;
  reference: KeyCheckSide;
  /** 0-based rows of the Key Pairs table that the check used (see `usablePairs`). */
  usedKeyPairs: number[];
  /** The preparation behind the check, for the Duplicate Review screen. */
  prepared: PreparedData;
}

/**
 * The pair rows that can take part in a check made while the Setup is being edited: both headers chosen, and each
 * found exactly once in row 1 of its sheet (header matching rule). Rows that are not complete yet are left out; Run
 * reports them through validation (SPEC §4.8).
 */
export function usablePairs<T extends KeyPair>(pairs: readonly T[], comparisonHeaders: readonly string[], referenceHeaders: readonly string[]): number[] {
  const usable: number[] = [];
  pairs.forEach((pair, index) => {
    if (pair.comparison === null || pair.reference === null) return;
    if (findHeaderColumns(comparisonHeaders, pair.comparison).length !== 1) return;
    if (findHeaderColumns(referenceHeaders, pair.reference).length !== 1) return;
    usable.push(index);
  });
  return usable;
}

/** A Setup holding only what preparation needs for a check; files are not read again. */
export function checkSetup(sides: { comparison: CheckSide; reference: CheckSide }, keyPairs: KeyPair[], comparePairs: ComparePair[]): Setup {
  return {
    comparison: {
      file: '',
      sheet: sides.comparison.sheet.name,
      aggregation: sides.comparison.aggregation,
      duplicateHandling: sides.comparison.duplicateHandling,
      filters: sides.comparison.filters,
    },
    reference: {
      file: '',
      sheet: sides.reference.sheet.name,
      aggregation: sides.reference.aggregation,
      duplicateHandling: sides.reference.duplicateHandling,
      filters: sides.reference.filters,
    },
    keyPairs,
    comparePairs,
    threshold: 0,
    ignoreSign: false,
  };
}

/**
 * The live key check for the sheets and Key Pairs on the setup screen. Returns null when there is nothing to check:
 * a sheet fails the header row checks (its message is shown under the sheet's dropdown instead), or no Key Pair row
 * is usable yet.
 */
export function keyCheck(sides: { comparison: CheckSide; reference: CheckSide }, keyPairs: readonly KeyPair[]): KeyCheck | null {
  if (checkHeaderRow(sides.comparison.sheet, 'Comparison') || checkHeaderRow(sides.reference.sheet, 'Reference')) return null;
  const usedKeyPairs = usablePairs(keyPairs, headerTexts(sides.comparison.sheet), headerTexts(sides.reference.sheet));
  if (usedKeyPairs.length === 0) return null;

  const setup = checkSetup(sides, usedKeyPairs.map((i) => keyPairs[i]!), []);
  const prepared = prepare(setup, { comparison: sides.comparison.sheet, reference: sides.reference.sheet });
  const sideOf = (pick: 'comparison' | 'reference'): KeyCheckSide => {
    const side = prepared[pick];
    const label = pick === 'comparison' ? 'Comparison' : 'Reference';
    const duplicates = prepared.duplicates.filter((key) => key.repeatsOn.includes(label));
    const excluded = new Set(!side.aggregated && sides[pick].duplicateHandling === 'Exclude' ? duplicates.map((key) => key.compositeKey) : []);
    return {
      rows: side.rows.length,
      aggregated: side.aggregated,
      duplicateKeys: duplicates.length,
      duplicateRows: duplicates.reduce((sum, key) => sum + key.rows[pick].length, 0),
      groups: side.aggregated ? new Set(side.rows.map((row) => row.compositeKey)).size : null,
      duplicateHandling: sides[pick].duplicateHandling,
      longNumericIdColumns: side.longNumericIdColumns,
      strandedKeys: side.strandedKeys.filter((key) => !excluded.has(key)).length,
    };
  };
  return { comparison: sideOf('comparison'), reference: sideOf('reference'), usedKeyPairs, prepared };
}
