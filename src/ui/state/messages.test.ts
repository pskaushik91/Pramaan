import { describe, expect, it } from 'vitest';
import type { KeyCheck, KeyCheckSide } from '../../engine';
import { duplicatePopupText, formatCount, keyCheckLines } from './messages';

const side = (overrides: Partial<KeyCheckSide> = {}): KeyCheckSide => ({
  rows: 20,
  aggregated: false,
  duplicateKeys: 0,
  duplicateRows: 0,
  groups: null,
  duplicateHandling: 'Exclude',
  longNumericIdColumns: [],
  ...overrides,
});
const check = (comparison: KeyCheckSide, reference: KeyCheckSide) => ({ comparison, reference, usedKeyPairs: [0] }) as unknown as KeyCheck;
const texts = (c: KeyCheck) => keyCheckLines(c).map((line) => line.text);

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
      '⚠ 3 keys repeat in Comparison (7 rows). Handling: Exclude.',
      '✓ Key is unique in Reference (4 rows)',
    ]);
    expect(texts(check(side({ duplicateKeys: 3, duplicateRows: 6, duplicateHandling: 'First occurrence' }), side({ duplicateKeys: 2, duplicateRows: 4 })))).toEqual([
      '⚠ 3 keys repeat in Comparison (6 rows). Handling: First occurrence.',
      '⚠ 2 keys repeat in Reference (4 rows). Handling: Exclude.',
    ]);
  });

  it('gives an aggregated side its group count', () => {
    expect(texts(check(side({ rows: 1204, groups: 312, aggregated: true }), side()))).toEqual([
      'Comparison: 1,204 rows → 312 groups after aggregation',
      '✓ Key is unique in Reference (20 rows)',
    ]);
  });

  it('is singular for one key, row or group (phase 0 question Q1)', () => {
    expect(texts(check(side({ duplicateKeys: 1, duplicateRows: 2 }), side()))[0]).toBe('⚠ 1 key repeats in Comparison (2 rows). Handling: Exclude.');
    expect(texts(check(side({ rows: 1, groups: 1, aggregated: true }), side()))[0]).toBe('Comparison: 1 row → 1 group after aggregation');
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
    expect(duplicatePopupText({ comparison: 3, reference: 2, total: 5 })).toBe('There are 5 duplicate keys (Comparison: 3, Reference: 2). Do you want to proceed?');
  });

  it('is singular for one duplicate key (Q1)', () => {
    expect(duplicatePopupText({ comparison: 0, reference: 1, total: 1 })).toBe('There is 1 duplicate key (Comparison: 0, Reference: 1). Do you want to proceed?');
  });
});
