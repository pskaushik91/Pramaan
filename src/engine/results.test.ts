import { describe, expect, it } from 'vitest';
import { applyDuplicateHandling, duplicateCounts } from './duplicates';
import { prepare } from './prepare';
import { buildResults, type Results } from './results';
import { sheet, type CellInput } from '../../tests/engine/sheets';
import type { AggregationFunction, DuplicateHandling, RowFilter, Setup } from './types';
import { displayText } from './values';

interface Options {
  comparison?: { handling?: DuplicateHandling; aggregated?: boolean; filters?: RowFilter[] };
  reference?: { handling?: DuplicateHandling; aggregated?: boolean; filters?: RowFilter[] };
  functions?: AggregationFunction[];
  threshold?: number;
  ignoreSign?: boolean;
}

const HEADERS = ['Trade ID', 'Notional', 'Counterparty'];

function setupOf(options: Options): Setup {
  const side = (o: Options['comparison']) => ({
    file: 'F.xlsx',
    sheet: 'S',
    aggregation: o?.aggregated ? ('Aggregate by key' as const) : ('None' as const),
    duplicateHandling: o?.handling ?? 'Exclude',
    filters: o?.filters ?? [],
  });
  const functions = options.functions ?? [null, null];
  return {
    comparison: side(options.comparison),
    reference: side(options.reference),
    keyPairs: [{ comparison: 'Trade ID', reference: 'Trade ID' }],
    comparePairs: ['Notional', 'Counterparty'].map((header, i) => ({
      comparison: header,
      reference: header,
      function: (functions[i] ?? null) as AggregationFunction | null,
    })),
    threshold: options.threshold ?? 0,
    ignoreSign: options.ignoreSign ?? false,
  };
}

function results(comparison: CellInput[][], reference: CellInput[][], options: Options = {}): Results {
  const setup = setupOf(options);
  return buildResults(setup, prepare(setup, { comparison: sheet('S', [HEADERS, ...comparison]), reference: sheet('S', [HEADERS, ...reference]) }));
}

const statuses = (r: Results, side: 'comparison' | 'reference') => r[side].rows.map((row) => [row.row, row.status]);
const gridOf = (r: Results) =>
  r.grid.map((row) => ({
    key: row.key,
    status: row.keyStatus,
    note: row.duplicateNote,
    allMatch: row.allMatch,
    values: row.columns.map((c) => [c.reference && displayText(c.reference), displayText(c.comparison), c.match]),
    rows: row.sourceRows,
  }));

describe('key statuses (SPEC §8.5)', () => {
  const r = results(
    [['T1', 100, 'A'], ['T2', 200, 'B'], ['T3', 300, 'C']],
    [['T4', 400, 'D'], ['T1', 100, 'a'], ['T3', 301, 'C']],
  );

  it('gives one grid row per Comparison key, in Comparison source order (C4)', () => {
    expect(gridOf(r)).toEqual([
      { key: 'T1', status: 'Found', note: '', allMatch: true, values: [['100', '100', true], ['a', 'A', true]], rows: { comparison: [2], reference: [3] } },
      { key: 'T2', status: 'Only in Comparison', note: '', allMatch: 'Only in Comparison', values: [[null, '200', null], [null, 'B', null]], rows: { comparison: [3], reference: [] } },
      { key: 'T3', status: 'Found', note: '', allMatch: false, values: [['301', '300', false], ['C', 'C', true]], rows: { comparison: [4], reference: [4] } },
    ]);
  });

  it('lists Only in Reference keys as exceptions, with the Reference source row and values (ST-02, C14)', () => {
    expect(r.exceptions.map((e) => ({ key: e.key, rows: e.sourceRows, values: e.values.map((v) => [v.column, displayText(v.reference)]) }))).toEqual([
      { key: 'T4', rows: [2], values: [['Notional', '400'], ['Counterparty', 'D']] },
    ]);
  });

  it('gives every source row its key status', () => {
    expect(statuses(r, 'comparison')).toEqual([[2, 'Found'], [3, 'Only in Comparison'], [4, 'Found']]);
    expect(statuses(r, 'reference')).toEqual([[2, 'Only in Reference'], [3, 'Found'], [4, 'Found']]);
  });

  it('counts keys, compared rows and mismatches; Only in Comparison keys are not mismatches (ST-01, C12)', () => {
    expect(r.summary).toMatchObject({
      comparison: { sourceRows: 3, comparedRows: 3, duplicateKeys: 0, duplicateRows: 0, hiddenRows: 0 },
      reference: { sourceRows: 3, comparedRows: 3 },
      found: 2,
      onlyInComparison: 1,
      onlyInReference: 1,
      mismatchesByColumn: { Notional: 1, Counterparty: 0 },
      allMatchFalse: 1,
    });
  });

  it('applies Threshold and Ignore sign from the Setup', () => {
    const lenient = results([['T1', -100.5, 'A']], [['T1', 100, 'A']], { threshold: 0.5, ignoreSign: true });
    expect(lenient.grid[0]!.allMatch).toBe(true);
    const strict = results([['T1', -100.5, 'A']], [['T1', 100, 'A']], { threshold: 0.5 });
    expect(strict.grid[0]!.allMatch).toBe(false);
  });
});

describe('duplicate handling (SPEC §6.6)', () => {
  const comparison: CellInput[][] = [['T1', 1, 'A'], ['T2', 2, 'first'], ['T2', 3, 'middle'], ['T2', 4, 'last'], ['T3', 5, 'C']];
  const reference: CellInput[][] = [['T1', 1, 'A'], ['T2', 2, 'first'], ['T3', 5, 'C']];

  it('Exclude: every row of the key, on both sides, is Duplicate (excluded) and the key is not in the grid (DU-04)', () => {
    const r = results(comparison, reference);
    expect(statuses(r, 'comparison')).toEqual([[2, 'Found'], [3, 'Duplicate (excluded)'], [4, 'Duplicate (excluded)'], [5, 'Duplicate (excluded)'], [6, 'Found']]);
    expect(statuses(r, 'reference')).toEqual([[2, 'Found'], [3, 'Duplicate (excluded)'], [4, 'Found']]);
    expect(r.grid.map((row) => row.key)).toEqual(['T1', 'T3']);
    expect(r.exceptions).toEqual([]);
    expect(r.duplicates.map((d) => [d.displayedKey, d.repeatsOn, d.handling])).toEqual([['T2', ['Comparison'], { comparison: 'Excluded' }]]);
    expect(r.summary).toMatchObject({ found: 2, onlyInComparison: 0, onlyInReference: 0, duplicateExcludedKeys: 1, duplicateNotUsedRows: 0 });
    expect(r.summary.comparison).toMatchObject({ comparedRows: 2, duplicateKeys: 1, duplicateRows: 3 });
  });

  it('First occurrence: the first row is compared, the others are Duplicate (not used) (DU-06)', () => {
    const r = results(comparison, reference, { comparison: { handling: 'First occurrence' } });
    expect(statuses(r, 'comparison')).toEqual([[2, 'Found'], [3, 'Found'], [4, 'Duplicate (not used)'], [5, 'Duplicate (not used)'], [6, 'Found']]);
    expect(gridOf(r)[1]).toMatchObject({ key: 'T2', note: 'Comparison: first of 3 rows used', allMatch: true, rows: { comparison: [3], reference: [3] } });
    expect(r.duplicates[0]!.handling).toEqual({ comparison: 'First row used' });
    expect(r.summary.duplicateNotUsedRows).toBe(2);
  });

  it('Last occurrence: the last row is compared, the others are Duplicate (not used) (DU-07)', () => {
    const r = results(comparison, reference, { comparison: { handling: 'Last occurrence' } });
    expect(statuses(r, 'comparison')).toEqual([[2, 'Found'], [3, 'Duplicate (not used)'], [4, 'Duplicate (not used)'], [5, 'Found'], [6, 'Found']]);
    expect(gridOf(r)[1]).toMatchObject({ key: 'T2', note: 'Comparison: last of 3 rows used', allMatch: false, rows: { comparison: [5], reference: [3] } });
    expect(r.duplicates[0]!.handling).toEqual({ comparison: 'Last row used' });
  });

  it('joins the notes of both sides, Comparison first (C7)', () => {
    const r = results(
      [['T1', 1, 'A'], ['T1', 2, 'B']],
      [['T1', 9, 'x'], ['T1', 9, 'y'], ['T1', 2, 'B']],
      { comparison: { handling: 'Last occurrence' }, reference: { handling: 'Last occurrence' } },
    );
    expect(gridOf(r)).toEqual([
      { key: 'T1', status: 'Found', note: 'Comparison: last of 2 rows used; Reference: last of 3 rows used', allMatch: true, values: [['2', '2', true], ['B', 'B', true]], rows: { comparison: [3], reference: [4] } },
    ]);
    expect(r.summary.duplicateNotUsedRows).toBe(3);
  });

  it('gives each note as parts, Comparison first, beside the note text (F26)', () => {
    const r = results(
      [['T1', 1, 'A'], ['T1', 2, 'B'], ['T1', 3, 'C'], ['T2', 4, 'D']],
      [['T1', 1, 'A'], ['T1', 2, 'B'], ['T2', 4, 'D']],
      { comparison: { handling: 'First occurrence' }, reference: { handling: 'First occurrence' } },
    );
    expect(r.grid[0]!.duplicateNoteParts).toEqual([
      { side: 'Comparison', which: 'first', of: 3 },
      { side: 'Reference', which: 'first', of: 2 },
    ]);
    expect(r.grid[0]!.duplicateNote).toBe('Comparison: first of 3 rows used; Reference: first of 2 rows used');
    expect(r.grid[1]!.duplicateNoteParts).toEqual([]);
  });

  it('a key excluded on one side is excluded entirely, whatever the other side uses (DU-05, DU-08)', () => {
    const r = results([['T1', 1, 'A'], ['T1', 2, 'B'], ['T2', 3, 'C']], [['T1', 1, 'A'], ['T1', 1, 'A'], ['T2', 3, 'C']], {
      comparison: { handling: 'First occurrence' },
      reference: { handling: 'Exclude' },
    });
    expect(statuses(r, 'comparison')).toEqual([[2, 'Duplicate (excluded)'], [3, 'Duplicate (excluded)'], [4, 'Found']]);
    expect(statuses(r, 'reference')).toEqual([[2, 'Duplicate (excluded)'], [3, 'Duplicate (excluded)'], [4, 'Found']]);
    expect(r.duplicates[0]!.handling).toEqual({ comparison: 'Excluded', reference: 'Excluded' });
    expect(r.grid.map((row) => row.key)).toEqual(['T2']);
  });

  it('an excluded key never shows as Only in Comparison or Only in Reference (DU-04)', () => {
    const r = results([['T1', 1, 'A'], ['T1', 2, 'B']], [['T2', 1, 'A'], ['T2', 2, 'B']]);
    expect(r.grid).toEqual([]);
    expect(r.exceptions).toEqual([]);
    expect(r.summary).toMatchObject({ found: 0, onlyInComparison: 0, onlyInReference: 0, duplicateExcludedKeys: 2 });
  });

  it('a First occurrence key absent from the other side is Only in Comparison or an exception', () => {
    const r = results([['T1', 1, 'A'], ['T1', 2, 'B']], [['T2', 5, 'x'], ['T2', 6, 'y']], {
      comparison: { handling: 'First occurrence' },
      reference: { handling: 'Last occurrence' },
    });
    expect(gridOf(r)[0]).toMatchObject({ key: 'T1', status: 'Only in Comparison', note: 'Comparison: first of 2 rows used' });
    expect(r.exceptions.map((e) => [e.key, e.sourceRows])).toEqual([['T2', [3]]]);
    expect(statuses(r, 'reference')).toEqual([[2, 'Duplicate (not used)'], [3, 'Only in Reference']]);
  });

  it('counts duplicate keys per side for the confirmation pop-up; a key on both sides counts once per side (SPEC §6.5)', () => {
    const setup = setupOf({});
    const prepared = prepare(setup, {
      comparison: sheet('S', [HEADERS, ['T1', 1, 'A'], ['T1', 1, 'A'], ['T2', 1, 'A'], ['T2', 1, 'A'], [null, 1, 'A'], [null, 2, 'B']]),
      reference: sheet('S', [HEADERS, ['T1', 1, 'A'], ['T1', 1, 'A'], ['T3', 1, 'A']]),
    });
    expect(duplicateCounts(prepared)).toEqual({ comparison: 3, reference: 1, total: 4 });
    expect(applyDuplicateHandling(setup, prepared).excludedKeys.size).toBe(3);
  });
});

describe('aggregation in the results (SPEC §7)', () => {
  it('reduces each Group to one value and keeps its source rows for the drill-down (AG-01, AG-16)', () => {
    const r = results(
      [['T1', 300, 'A'], ['T2', 50, 'B'], ['T1', -500, 'C'], ['T1', 'TBC', 'D']],
      [['T1', 200, 3], ['T2', 50, 1]],
      { comparison: { aggregated: true }, functions: ['Sum', 'Count'] },
    );
    expect(r.comparison.groups!.map((g) => [g.displayedKey, g.rows, g.values.map(displayText)])).toEqual([
      ['T1', [2, 4, 5], ['-200', '3']],
      ['T2', [3], ['50', '1']],
    ]);
    expect(gridOf(r)).toEqual([
      { key: 'T1', status: 'Found', note: '', allMatch: false, values: [['200', '-200', false], ['3', '3', true]], rows: { comparison: [2, 4, 5], reference: [2] } },
      { key: 'T2', status: 'Found', note: '', allMatch: true, values: [['50', '50', true], ['1', '1', true]], rows: { comparison: [3], reference: [3] } },
    ]);
    expect(r.reference.groups).toBeNull();
    expect(r.summary.comparison).toMatchObject({ sourceRows: 4, comparedRows: 2, duplicateKeys: 0, duplicateRows: 0 });
    expect(r.dataIssues.map((i) => [i.side, i.rows, i.column, i.type])).toEqual([
      ['Comparison', [5], 'Notional', 'Non-numeric value in aggregated column'],
    ]);
  });

  it('applies Ignore sign to the aggregated result, not row by row (AG-08)', () => {
    const r = results([['T1', 300, 'A'], ['T1', -500, 'A']], [['T1', 200, 2]], {
      comparison: { aggregated: true },
      functions: ['Sum', 'Count'],
      ignoreSign: true,
    });
    expect(r.grid[0]!.columns[0]!.match).toBe(true); // |-200| against |200|; row by row it would be 800
  });

  it('compares an aggregated value with an aggregated value when both sides are aggregated (AG-07)', () => {
    const r = results([['T1', 300, 'A'], ['T1', 200, 'B']], [['T1', 100, 'x'], ['T1', 400, 'y'], ['T2', 1, 'z']], {
      comparison: { aggregated: true },
      reference: { aggregated: true },
      functions: ['Sum', 'Count'],
    });
    expect(gridOf(r)).toEqual([
      { key: 'T1', status: 'Found', note: '', allMatch: true, values: [['500', '500', true], ['2', '2', true]], rows: { comparison: [2, 3], reference: [2, 3] } },
    ]);
    expect(r.exceptions.map((e) => [e.key, e.sourceRows, e.values.map((v) => displayText(v.reference))])).toEqual([['T2', [4], ['1', '1']]]);
  });

  it('lists an Only in Reference Group as an exception with all its source rows (SPEC §9.3)', () => {
    const r = results([['T1', 1, 'A']], [['T1', 1, 'A'], ['T9', 5, 'x'], ['T9', 6, 'y']], {
      reference: { aggregated: true },
      functions: ['Max', 'Count'],
    });
    expect(r.exceptions.map((e) => [e.key, e.sourceRows, e.values.map((v) => displayText(v.reference))])).toEqual([['T9', [3, 4], ['6', '2']]]);
    expect(statuses(r, 'reference')).toEqual([[2, 'Found'], [3, 'Only in Reference'], [4, 'Only in Reference']]);
  });

  it("forms no Group for a key excluded by the other side's duplicate handling (AG-06, R13)", () => {
    const r = results([['T1', 1, 'A'], ['T2', 2, 'B'], ['T2', 3, 'C']], [['T1', 1, 'A'], ['T2', 5, 'x'], ['T2', 5, 'x']], {
      comparison: { aggregated: true },
      functions: ['Sum', 'Count'],
    });
    expect(r.comparison.groups!.map((g) => g.displayedKey)).toEqual(['T1']);
    expect(statuses(r, 'comparison')).toEqual([[2, 'Found'], [3, 'Duplicate (excluded)'], [4, 'Duplicate (excluded)']]);
    expect(r.duplicates.map((d) => [d.repeatsOn, d.rows, d.handling])).toEqual([[['Reference'], { comparison: [3, 4], reference: [3, 4] }, { reference: 'Excluded' }]]);
    expect(r.summary.comparison).toMatchObject({ duplicateKeys: 0, duplicateRows: 0 }); // an aggregated side never repeats (R10)
  });

  it('uses the First or Last occurrence row of a non-aggregated side against the Group of the other side (AG-06)', () => {
    const r = results([['T1', 1, 'A'], ['T1', 2, 'B']], [['T1', 3, 'x'], ['T1', 9, 'y']], {
      comparison: { aggregated: true },
      reference: { handling: 'First occurrence' },
      functions: ['Sum', 'Count'],
    });
    expect(gridOf(r)).toEqual([
      { key: 'T1', status: 'Found', note: 'Reference: first of 2 rows used', allMatch: false, values: [['3', '3', true], ['x', '2', false]], rows: { comparison: [2, 3], reference: [2] } },
    ]);
  });
});

describe('row filters (F31)', () => {
  const counterparty = (value: string): RowFilter[] => [{ column: 'Counterparty', condition: 'Equal to', values: [value] }];
  const r = results(
    [['T1', 1, 'A'], ['T2', 2, 'B'], ['T3', 3, 'A'], ['T4', 4, 'A']],
    [['T1', 1, 'A'], ['T2', 2, 'B'], ['T3', 3, 'B'], ['T5', 5, 'A'], ['T6', 6, 'B']],
    { comparison: { filters: counterparty('A') }, reference: { filters: counterparty('A') } },
  );

  it('compares kept rows only: the grid and Exceptions hold no filtered-out row', () => {
    expect(r.grid.map((row) => [row.key, row.keyStatus])).toEqual([['T1', 'Found'], ['T3', 'Only in Comparison'], ['T4', 'Only in Comparison']]);
    expect(r.exceptions.map((row) => row.key)).toEqual(['T5']);
    expect(statuses(r, 'comparison')).toEqual([[2, 'Found'], [4, 'Only in Comparison'], [5, 'Only in Comparison']]);
    expect(r.comparison.filteredOutRows.map((row) => row.row)).toEqual([3]);
  });

  it('counts filtered-out rows and the Only in keys that match only filtered-out rows', () => {
    expect(r.summary.comparison).toMatchObject({ sourceRows: 4, filteredOutRows: 1, strandedKeys: 1, comparedRows: 3 });
    expect(r.summary.reference).toMatchObject({ sourceRows: 5, filteredOutRows: 3, strandedKeys: 0, comparedRows: 2 });
  });

  it('counts no stranded key that the side excludes as a duplicate', () => {
    const excluded = results([['T1', 1, 'A'], ['T2', 2, 'B']], [['T1', 1, 'A'], ['T2', 2, 'A'], ['T2', 2, 'A']], {
      comparison: { filters: counterparty('A') },
    });
    expect(excluded.reference.strandedKeys).toEqual(['t2']);
    expect(excluded.summary.reference.strandedKeys).toBe(0);
    expect(excluded.summary.comparison).toMatchObject({ filteredOutRows: 1, strandedKeys: 0 });
  });

  it('has zero counts without filters', () => {
    const plain = results([['T1', 1, 'A']], [['T2', 1, 'A']]);
    expect(plain.summary.comparison).toMatchObject({ filteredOutRows: 0, strandedKeys: 0 });
  });
});
