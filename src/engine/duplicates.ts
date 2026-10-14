/**
 * Duplicate confirmation counts (SPEC §6.5) and duplicate handling (SPEC §6.6): which keys are excluded, which row a
 * First or Last occurrence key uses on each side, and the Duplicate Note of the row used.
 */
import type { DuplicateKey, PreparedData } from './prepare';
import type { DuplicateHandling, Setup, Side } from './types';

/** The duplicate keys counted for the confirmation pop-up (SPEC §6.5): keys, not rows, repeated blank keys included. */
export interface DuplicateCounts {
  comparison: number;
  reference: number;
  /** Comparison + Reference: a key that repeats on both sides is counted once per side. */
  total: number;
}

export function duplicateCounts(prepared: Pick<PreparedData, 'duplicates'>): DuplicateCounts {
  const comparison = prepared.duplicates.filter((key) => key.repeatsOn.includes('Comparison')).length;
  const reference = prepared.duplicates.filter((key) => key.repeatsOn.includes('Reference')).length;
  return { comparison, reference, total: comparison + reference };
}

/** The handling applied to a duplicate key on a side where it repeats (SPEC §9.3). */
export type HandlingApplied = 'Excluded' | 'First row used' | 'Last row used';

/** A duplicate key with the handling applied on each side where it repeats (convention C6). */
export interface HandledDuplicateKey extends DuplicateKey {
  handling: { comparison?: HandlingApplied; reference?: HandlingApplied };
}

/** One side's part of a Duplicate Note, so the UI can word it with the side's label (decision F26). */
export interface DuplicateNotePart {
  side: Side;
  which: 'first' | 'last';
  /** The key's row count on that side. */
  of: number;
}

/** The row a First or Last occurrence key uses on a side, and the rows of the key it did not use. */
export interface RowChoice {
  used: number;
  notUsed: number[];
  /** `Comparison: first of 3 rows used` (convention C7). */
  note: string;
  part: DuplicateNotePart;
}

export interface HandlingOutcome {
  duplicates: HandledDuplicateKey[];
  /** Composite keys excluded from the comparison entirely (SPEC §6.6 cross-side effects). */
  excludedKeys: Set<string>;
  /** Per side, the row choice of each composite key that repeats there under First or Last occurrence. */
  choices: { comparison: Map<string, RowChoice>; reference: Map<string, RowChoice> };
}

const pickOf = (side: Side) => (side === 'Comparison' ? 'comparison' : 'reference');

/**
 * Applies each side's duplicate handling (SPEC §6.6) to the duplicate keys found at preparation. A key is excluded
 * when it repeats on any side set to Exclude; it is then left out on both sides, whatever the other side's setting.
 * Otherwise each side where the key repeats uses its first or last row, in source row order.
 */
export function applyDuplicateHandling(setup: Setup, prepared: Pick<PreparedData, 'duplicates'>): HandlingOutcome {
  const excludedKeys = new Set<string>();
  const choices = { comparison: new Map<string, RowChoice>(), reference: new Map<string, RowChoice>() };
  const handlingOf = (side: Side): DuplicateHandling => setup[pickOf(side)].duplicateHandling;

  const duplicates = prepared.duplicates.map((key): HandledDuplicateKey => {
    const excluded = key.repeatsOn.some((side) => handlingOf(side) === 'Exclude');
    const handling: HandledDuplicateKey['handling'] = {};
    if (excluded) excludedKeys.add(key.compositeKey);
    for (const side of key.repeatsOn) {
      const pick = pickOf(side);
      if (excluded) {
        handling[pick] = 'Excluded';
        continue;
      }
      const first = handlingOf(side) === 'First occurrence';
      const rows = key.rows[pick];
      const used = first ? rows[0]! : rows[rows.length - 1]!;
      handling[pick] = first ? 'First row used' : 'Last row used';
      choices[pick].set(key.compositeKey, {
        used,
        notUsed: rows.filter((row) => row !== used),
        note: `${side}: ${first ? 'first' : 'last'} of ${rows.length} rows used`,
        part: { side, which: first ? 'first' : 'last', of: rows.length },
      });
    }
    return { ...key, handling };
  });
  return { duplicates, excludedKeys, choices };
}
