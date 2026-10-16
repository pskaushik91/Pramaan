import { describe, expect, it } from 'vitest';
import type { KeyCheck, KeyCheckSide } from '../../engine';
import { duplicatePopupText, formatCount, keyCheckLines, mergedCellsNote, savedSetupNotice } from './messages';

const side = (overrides: Partial<KeyCheckSide> = {}): KeyCheckSide => ({
  rows: 20,
  aggregated: false,
  duplicateKeys: 0,
  duplicateRows: 0,
  groups: null,
  duplicateHandling: 'Exclude',
  longNumericIdColumns: [],
  strandedKeys: 0,
  ...overrides,
});
const check = (comparison: KeyCheckSide, reference: KeyCheckSide) => ({ comparison, reference, usedKeyPairs: [0] }) as unknown as KeyCheck;
const named = { comparison: 'Q3 Trades', reference: 'Ledger' };
const texts = (c: KeyCheck) => keyCheckLines(c, named).map((line) => line.text);

describe('live key check lines (SPEC §6.4)', () => {
  it('formats counts with a thousands separator (R21)', () => {
    expect(formatCount(7)).toBe('7');
    expect(formatCount(1204)).toBe('1,204');
    expect(formatCount(1234567)).toBe('1,234,567');
  });

  it('says the key is unique in both files, Comparison count first', () => {
    expect(texts(check(side({ rows: 1204 }), side({ rows: 1198 })))).toEqual(['✓ Key is unique in both files (1,204 and 1,198 rows)']);
  });

  it('gives each side its own line when a side has duplicates', () => {
    expect(texts(check(side({ rows: 7, duplicateKeys: 3, duplicateRows: 7 }), side({ rows: 4 })))).toEqual([
      '⚠ 3 keys repeat in Q3 Trades (7 rows). Handling: Exclude.',
      '✓ Key is unique in Ledger (4 rows)',
    ]);
    expect(texts(check(side({ duplicateKeys: 3, duplicateRows: 6, duplicateHandling: 'First occurrence' }), side({ duplicateKeys: 2, duplicateRows: 4 })))).toEqual([
      '⚠ 3 keys repeat in Q3 Trades (6 rows). Handling: First occurrence.',
      '⚠ 2 keys repeat in Ledger (4 rows). Handling: Exclude.',
    ]);
  });

  it('gives an aggregated side its group count', () => {
    expect(texts(check(side({ rows: 1204, groups: 312, aggregated: true }), side()))).toEqual([
      'Q3 Trades: 1,204 rows → 312 groups after aggregation',
      '✓ Key is unique in Ledger (20 rows)',
    ]);
  });

  it('is singular for one key, row or group (phase 0 question Q1)', () => {
    expect(texts(check(side({ duplicateKeys: 1, duplicateRows: 2 }), side()))[0]).toBe('⚠ 1 key repeats in Q3 Trades (2 rows). Handling: Exclude.');
    expect(texts(check(side({ rows: 1, groups: 1, aggregated: true }), side()))[0]).toBe('Q3 Trades: 1 row → 1 group after aggregation');
  });

  it('warns once per key column holding long numeric IDs', () => {
    const lines = texts(check(side({ longNumericIdColumns: ['Trade ID'] }), side({ longNumericIdColumns: ['Trade ID', 'Ref'] })));
    expect(lines.slice(1)).toEqual([
      '⚠ Trade ID holds numbers longer than 15 digits. Excel may already have changed their last digits.',
      '⚠ Ref holds numbers longer than 15 digits. Excel may already have changed their last digits.',
    ]);
  });
});

describe('duplicate pop-up (SPEC §6.5)', () => {
  it('gives the total and the per-side counts of duplicate keys', () => {
    expect(duplicatePopupText({ comparison: 3, reference: 2, total: 5 }, named)).toBe('There are 5 duplicate keys (Q3 Trades: 3, Ledger: 2). Do you want to proceed?');
  });

  it('is singular for one duplicate key (Q1)', () => {
    expect(duplicatePopupText({ comparison: 0, reference: 1, total: 1 }, named)).toBe('There is 1 duplicate key (Q3 Trades: 0, Ledger: 1). Do you want to proceed?');
  });
});

describe('the merged-cells note (decision F24)', () => {
  // Rows and columns are 0-based, as SheetJS gives them: { s: { r: 1, c: 2 }, e: { r: 3, c: 2 } } is C2:C4.
  const range = (r1: number, c1: number, r2: number, c2: number) => ({ s: { r: r1, c: c1 }, e: { r: r2, c: c2 } });

  it('is null for a sheet without merged cells, or with merged cells in row 1 only', () => {
    expect(mergedCellsNote({ merges: [] })).toBeNull();
    expect(mergedCellsNote({ merges: [range(0, 1, 0, 3)] })).toBeNull();
  });

  it('names a single range', () => {
    expect(mergedCellsNote({ merges: [range(1, 2, 3, 2)] })).toBe(
      'This sheet has 1 merged range (C2:C4). Before comparing, it is unmerged and every cell in it is filled with the merged value.',
    );
  });

  it('names ranges in sheet order, at most five, and leaves out row 1', () => {
    const merges = [range(9, 0, 10, 0), range(0, 1, 0, 3), range(1, 2, 3, 2), range(4, 0, 6, 0), range(4, 3, 4, 5), range(20, 1, 21, 1), range(30, 1, 31, 1), range(40, 1, 41, 1)];
    expect(mergedCellsNote({ merges })).toBe(
      'This sheet has 7 merged ranges (C2:C4, A5:A7, D5:F5, A10:A11, B21:B22 and 2 more). Before comparing, each range is unmerged and every cell in it is filled with the merged value.',
    );
  });
});

describe('the Save setup notice (decision F22)', () => {
  it('says the setup was saved into the folder', () => {
    expect(savedSetupNotice('Pramaan.pramaan.json', 'folder', 'Pramaan Testing', 'Rescan')).toBe('Saved Pramaan.pramaan.json to the folder Pramaan Testing.');
  });

  it('says where a download went and what to do with it', () => {
    expect(savedSetupNotice('Pramaan.pramaan.json', 'download', 'Pramaan Testing', 'Choose folder again')).toBe(
      "Saved Pramaan.pramaan.json to your Downloads folder, because Pramaan can't save into the folder Pramaan Testing here. To have it offered next time, move it into Pramaan Testing (replacing any older setup file there) and click Choose folder again.",
    );
  });
});
