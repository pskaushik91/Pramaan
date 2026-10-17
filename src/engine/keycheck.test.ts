import { describe, expect, it } from 'vitest';
import { keyCheck, usablePairs, type CheckSide } from './keycheck';
import { sheet, type CellInput } from '../../tests/engine/sheets';
import type { Aggregation, DuplicateHandling, RowFilter } from './types';

const HEADERS = ['Trade ID', 'Book', 'Notional'];

function side(
  rows: CellInput[][],
  options: { aggregation?: Aggregation; handling?: DuplicateHandling; headers?: CellInput[]; filters?: RowFilter[] } = {},
): CheckSide {
  return {
    sheet: sheet('S', [options.headers ?? HEADERS, ...rows]),
    aggregation: options.aggregation ?? 'None',
    duplicateHandling: options.handling ?? 'Exclude',
    filters: options.filters ?? [],
  };
}

const pairs = (...headers: string[]) => headers.map((header) => ({ comparison: header, reference: header }));

describe('keyCheck (SPEC §6.4)', () => {
  it('counts rows after empty rows are skipped, and finds no duplicates when the key is unique', () => {
    const check = keyCheck(
      { comparison: side([['T1', 'FX', 1], [null, null, null], ['T2', 'FX', 2]]), reference: side([['T1', 'FX', 1]]) },
      pairs('Trade ID'),
    )!;
    expect(check.comparison).toMatchObject({ rows: 2, duplicateKeys: 0, duplicateRows: 0, groups: null, aggregated: false });
    expect(check.reference).toMatchObject({ rows: 1, duplicateKeys: 0, duplicateRows: 0 });
  });

  it('counts duplicate keys and their rows per side, with the side\'s duplicate handling', () => {
    const check = keyCheck(
      {
        comparison: side([['T1', 'FX', 1], ['t1 ', 'FX', 2], ['T2', 'FX', 3], ['T3', 'FX', 1], ['T3', 'FX', 1], ['T3', 'FX', 1]], { handling: 'First occurrence' }),
        reference: side([['T1', 'FX', 1]]),
      },
      pairs('Trade ID'),
    )!;
    expect(check.comparison).toMatchObject({ rows: 6, duplicateKeys: 2, duplicateRows: 5, duplicateHandling: 'First occurrence' });
    expect(check.reference.duplicateKeys).toBe(0);
  });

  it('gives an aggregated side its group count and no duplicates (SPEC §6.3)', () => {
    const check = keyCheck(
      { comparison: side([['T1', 'FX', 1], ['T1', 'FX', 2], ['T2', 'FX', 3]], { aggregation: 'Aggregate by key' }), reference: side([['T1', 'FX', 1]]) },
      pairs('Trade ID'),
    )!;
    expect(check.comparison).toMatchObject({ rows: 3, groups: 2, duplicateKeys: 0, duplicateRows: 0, aggregated: true });
  });

  it('follows the Key Pairs: a composite key from two columns', () => {
    const rows: CellInput[][] = [['T1', 'FX', 1], ['T1', 'IR', 2]];
    const sides = { comparison: side(rows), reference: side(rows) };
    expect(keyCheck(sides, pairs('Trade ID'))!.comparison.duplicateKeys).toBe(1);
    expect(keyCheck(sides, pairs('Trade ID', 'Book'))!.comparison.duplicateKeys).toBe(0);
  });

  it('names key columns holding long numeric IDs (SPEC §6.8)', () => {
    const check = keyCheck({ comparison: side([[1234567890123456, 'FX', 1]]), reference: side([['1234567890123456', 'FX', 1]]) }, pairs('Trade ID'))!;
    expect(check.comparison.longNumericIdColumns).toEqual(['Trade ID']);
    expect(check.reference.longNumericIdColumns).toEqual([]);
  });

  it('uses only the Key Pair rows that are complete and found in row 1, and is null when none is', () => {
    const sides = { comparison: side([['T1', 'FX', 1]]), reference: side([['T1', 'FX', 1]]) };
    expect(keyCheck(sides, [{ comparison: 'Trade ID', reference: null }])).toBeNull();
    expect(keyCheck(sides, [{ comparison: 'Gone', reference: 'Trade ID' }])).toBeNull();
    const check = keyCheck(sides, [{ comparison: null, reference: 'Book' }, { comparison: 'trade id ', reference: 'TRADE ID' }])!;
    expect(check.usedKeyPairs).toEqual([1]);
  });

  it('is null when a sheet fails the header row checks (the message shows under its dropdown instead)', () => {
    const empty: CheckSide = { sheet: sheet('S', [[null, null], ['T1', 1]]), aggregation: 'None', duplicateHandling: 'Exclude', filters: [] };
    expect(keyCheck({ comparison: empty, reference: side([['T1', 'FX', 1]]) }, pairs('Trade ID'))).toBeNull();
  });

  it('skips a header that appears twice in row 1 (validation reports it at Run)', () => {
    expect(usablePairs(pairs('Notional'), ['Notional', 'notional '], ['Notional'])).toEqual([]);
  });

  describe('row filters (F31, design §7.3)', () => {
    const fx: RowFilter[] = [{ column: 'Book', condition: 'Equal to', values: ['FX'] }];

    it('counts the kept rows', () => {
      const check = keyCheck(
        { comparison: side([['T1', 'FX', 1], ['T2', 'IR', 2], ['T3', 'FX', 3]], { filters: fx }), reference: side([['T1', 'FX', 1]]) },
        pairs('Trade ID'),
      )!;
      expect(check.comparison).toMatchObject({ rows: 2, strandedKeys: 0 });
      expect(check.reference).toMatchObject({ rows: 1, strandedKeys: 0 });
    });

    it('counts keys that match only filtered-out rows, leaving out keys the side excludes as duplicates', () => {
      const comparison = side([['T1', 'FX', 1], ['T2', 'IR', 2], ['T3', 'IR', 3]], { filters: fx });
      const reference = (handling: DuplicateHandling, aggregation: Aggregation = 'None') =>
        side([['T1', 'FX', 1], ['T2', 'FX', 2], ['T2', 'FX', 2], ['T3', 'FX', 3]], { handling, aggregation });
      expect(keyCheck({ comparison, reference: reference('Exclude') }, pairs('Trade ID'))!.reference.strandedKeys).toBe(1);
      expect(keyCheck({ comparison, reference: reference('First occurrence') }, pairs('Trade ID'))!.reference.strandedKeys).toBe(2);
      expect(keyCheck({ comparison, reference: reference('Exclude', 'Aggregate by key') }, pairs('Trade ID'))!.reference.strandedKeys).toBe(2);
      expect(keyCheck({ comparison, reference: reference('Exclude') }, pairs('Trade ID'))!.comparison.strandedKeys).toBe(0);
    });

    it('ignores filters that are not complete', () => {
      const check = keyCheck(
        { comparison: side([['T1', 'FX', 1], ['T2', 'IR', 2]], { filters: [{ column: 'Gone', condition: 'Is null', values: [] }] }), reference: side([['T1', 'FX', 1]]) },
        pairs('Trade ID'),
      )!;
      expect(check.comparison.rows).toBe(2);
    });
  });
});
