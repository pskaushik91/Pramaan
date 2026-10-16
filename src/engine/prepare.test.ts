import { describe, expect, it } from 'vitest';
import { loadSheets, prepare, type PreparedData } from './prepare';
import { sheet, type CellInput } from '../../tests/engine/sheets';
import type { DataIssue, RowFilter, Setup, Value } from './types';
import { displayText } from './values';

function setup(keys: string[], compares: string[], options: Partial<Pick<Setup, 'comparison' | 'reference'>> = {}): Setup {
  const side = { file: 'F.xlsx', sheet: 'S', aggregation: 'None', duplicateHandling: 'Exclude', filters: [] as RowFilter[] } as const;
  return {
    comparison: { ...side, ...options.comparison },
    reference: { ...side, ...options.reference },
    keyPairs: keys.map((key) => ({ comparison: key, reference: key })),
    comparePairs: compares.map((header) => ({ comparison: header, reference: header, function: null })),
    threshold: 0,
    ignoreSign: false,
  };
}

const HEADERS = ['Trade ID', 'Book', 'Notional', 'Notes'];

function run(comparisonRows: CellInput[][], referenceRows: CellInput[][], options: {
  keys?: string[];
  compares?: string[];
  comparisonMerges?: string[];
  referenceMerges?: string[];
  setup?: Partial<Pick<Setup, 'comparison' | 'reference'>>;
} = {}): PreparedData {
  return prepare(setup(options.keys ?? ['Trade ID'], options.compares ?? ['Notional'], options.setup), {
    comparison: sheet('S', [HEADERS, ...comparisonRows], { merges: options.comparisonMerges }),
    reference: sheet('S', [HEADERS, ...referenceRows], { merges: options.referenceMerges }),
  });
}

const issues = (data: PreparedData, type: DataIssue['type']) =>
  data.dataIssues.filter((issue) => issue.type === type).map(({ side, rows, column, value }) => ({ side, rows, column, value: displayText(value) }));

describe('empty rows (SPEC §3)', () => {
  it('skips rows where every cell is blank, keeping later rows numbered as in the sheet (IN-14)', () => {
    const data = run(
      [['T1', 'FX', 1, 'a'], [null, null, null, null], ['T2', 'FX', 2, 'b'], ['  ', '\u00A0', null, '\t'], ['T3', 'FX', 3, 'c']],
      [['T1', 'FX', 1, 'a']],
    );
    expect(data.comparison.rows.map((row) => row.row)).toEqual([2, 4, 6]);
    expect(data.comparison.skippedEmptyRows).toEqual([3, 5]);
    expect(data.comparison.sourceRows).toBe(3);
  });

  it('counts a row holding only a formula without a cached value as empty', () => {
    const data = run([['T1', 'FX', 1, 'a'], [null, null, { type: 'blank', uncachedFormula: true }, null], ['T2', 'FX', 2, 'b']], []);
    expect(data.comparison.skippedEmptyRows).toEqual([3]);
  });

  it('does not report blank rows after the last data row', () => {
    const data = run([['T1', 'FX', 1, 'a'], [null, null, null, null], [null, null, null, null]], []);
    expect(data.comparison.skippedEmptyRows).toEqual([]);
    expect(data.comparison.sourceRows).toBe(1);
  });

  it('applies after unmerging, so a row filled from a merged range is not empty', () => {
    const data = run([['T1', 'FX', 1, 'note'], [null, null, null, null]], [], { comparisonMerges: ['D2:D3'] });
    expect(data.comparison.rows.map((row) => row.row)).toEqual([2, 3]);
    expect(data.comparison.skippedEmptyRows).toEqual([]);
  });
});

describe('merged cells (SPEC §5)', () => {
  it('fills a merged compare column and records one data issue for the range (IN-16)', () => {
    const data = run([['T1', 'FX', 100, 'a'], ['T2', 'FX', null, 'b'], ['T3', 'FX', null, 'c']], [], { comparisonMerges: ['C2:C4'] });
    expect(data.comparison.rows.map((row) => displayText(row.values[0]!))).toEqual(['100', '100', '100']);
    expect(issues(data, 'Merged cell in compare column')).toEqual([{ side: 'Comparison', rows: [2, 3, 4], column: 'Notional', value: '100' }]);
  });

  it('fills a merged key column before keys are built, with no data issue (IN-17)', () => {
    const data = run([['T1', 'FX', 1, 'a'], [null, 'IR', 2, 'b']], [], { keys: ['Trade ID', 'Book'], comparisonMerges: ['A2:A3'] });
    expect(data.comparison.rows.map((row) => row.displayedKey)).toEqual(['T1|FX', 'T1|IR']);
    expect(data.dataIssues).toEqual([]);
  });

  it('fills a merged column used in no pair, with no data issue (IN-18)', () => {
    const data = run([['T1', 'FX', 1, 'note'], ['T2', 'FX', 2, null]], [], { comparisonMerges: ['D2:D3'] });
    expect(data.comparison.rows[1]!.cells[3]).toEqual({ type: 'text', text: 'note' });
    expect(data.dataIssues).toEqual([]);
  });

  it('records one issue for a range across two compare columns, naming both', () => {
    const data = run([['T1', 'FX', 1, 'x'], ['T2', 'FX', null, null]], [], { compares: ['Notional', 'Notes'], comparisonMerges: ['C2:D3'] });
    expect(issues(data, 'Merged cell in compare column')).toEqual([{ side: 'Comparison', rows: [2, 3], column: 'Notional, Notes', value: '1' }]);
  });

  it('records the issue on the side the range is on', () => {
    const data = run([], [['T1', 'FX', 5, 'a'], ['T2', 'FX', null, 'b']], { referenceMerges: ['C2:C3'] });
    expect(issues(data, 'Merged cell in compare column')).toEqual([{ side: 'Reference', rows: [2, 3], column: 'Notional', value: '5' }]);
  });
});

describe('composite keys across both sides (SPEC §6.1, §6.2)', () => {
  it('pads each Key Pair to the longest value across both sides (KY-01, KY-02)', () => {
    const data = run([[24, 'FX', 1, 'a'], ['A7', 'FX', 1, 'b']], [['00024', 'FX', 1, 'a']]);
    expect(data.comparison.rows.map((row) => row.keyParts)).toEqual([['00024'], ['000A7']]);
    expect(data.reference.rows[0]!.keyParts).toEqual(['00024']);
    expect(data.comparison.rows[0]!.compositeKey).toBe(data.reference.rows[0]!.compositeKey);
  });

  it('pads each Key Pair separately, and keeps parts in Key Pairs order (KY-03)', () => {
    const data = run([['T1', 'FX', 1, 'L1']], [['T100', 'FX-LDN', 1, 'L1']], { keys: ['Notes', 'Trade ID', 'Book'] });
    expect(data.comparison.rows[0]!.keyParts).toEqual(['L1', '00T1', '0000FX']);
    expect(data.comparison.rows[0]!.displayedKey).toBe('L1|T1|FX');
  });

  it('matches case-insensitively and ignores surrounding spaces (KY-05)', () => {
    const data = run([['t9202', 'FX', 1, 'a']], [['T9202 ', 'FX', 1, 'a']]);
    expect(data.comparison.rows[0]!.compositeKey).toBe(data.reference.rows[0]!.compositeKey);
    expect(data.reference.rows[0]!.displayedKey).toBe('T9202 ');
  });

  it('gives numbers stored as numbers and as text the same key (KY-06)', () => {
    const data = run([[1001, 'FX', 1, 'a']], [['1001', 'FX', 1, 'a']]);
    expect(data.comparison.rows[0]!.compositeKey).toBe(data.reference.rows[0]!.compositeKey);
  });
});

describe('blank and partly blank keys (SPEC §6.8)', () => {
  it('keeps a fully blank key as (blank) and records a Blank key issue per row (KY-08)', () => {
    const data = run([['T1', 'FX', 1, 'a'], [null, 'FX', 2, 'b']], [[' ', 'FX', 2, 'b']]);
    expect(data.comparison.rows[1]!.displayedKey).toBe('(blank)');
    expect(data.comparison.rows[1]!.keyParts).toEqual(['']);
    expect(data.comparison.rows[1]!.compositeKey).toBe(data.reference.rows[0]!.compositeKey);
    expect(issues(data, 'Blank key')).toEqual([
      { side: 'Comparison', rows: [3], column: 'Trade ID', value: '' },
      { side: 'Reference', rows: [2], column: 'Trade ID', value: '' },
    ]);
  });

  it('names every Key Pair column of a fully blank key', () => {
    const data = run([[null, null, 1, 'a']], [], { keys: ['Trade ID', 'Book'] });
    expect(issues(data, 'Blank key')).toEqual([{ side: 'Comparison', rows: [2], column: 'Trade ID, Book', value: '' }]);
  });

  it('keeps a partly blank key as a normal key and records a Partly blank key issue (KY-10)', () => {
    const data = run([['T123', null, 1, 'a']], [['T123', '', 1, 'a']], { keys: ['Trade ID', 'Book'] });
    expect(data.comparison.rows[0]!.displayedKey).toBe('T123|');
    expect(data.comparison.rows[0]!.compositeKey).toBe(data.reference.rows[0]!.compositeKey);
    expect(issues(data, 'Partly blank key')).toEqual([
      { side: 'Comparison', rows: [2], column: 'Book', value: '' },
      { side: 'Reference', rows: [2], column: 'Book', value: '' },
    ]);
  });
});

describe('long numeric IDs (SPEC §6.8)', () => {
  const long = (number: number, display = String(number), format = '0'): Value => ({ type: 'number', number, display, format });

  it('records one issue per key column for number cells with more than 15 digits or in scientific notation (KY-11)', () => {
    const data = run(
      [
        [long(1234567890123450), long(12300000000, '1.23E+10', '0.00E+00'), 1, 'a'],
        [long(1234567890123460), '45600000000', 2, 'b'],
        ['1234567890123470', long(123456789012345), 3, 'c'],
      ],
      [['1234567890123450', '12300000000', 1, 'a']],
      { keys: ['Trade ID', 'Book'] },
    );
    expect(issues(data, 'Long numeric ID')).toEqual([
      { side: 'Comparison', rows: [2, 3], column: 'Trade ID', value: '1234567890123450' },
      { side: 'Comparison', rows: [2], column: 'Book', value: '1.23E+10' },
    ]);
    expect(data.comparison.longNumericIdColumns).toEqual(['Trade ID', 'Book']);
    expect(data.reference.longNumericIdColumns).toEqual([]);
  });

  it('treats a General-format number shown in scientific notation as a long numeric ID', () => {
    const data = run([[long(1234567890123456, '1.23457E+15', 'General'), 'FX', 1, 'a']], []);
    expect(issues(data, 'Long numeric ID')).toHaveLength(1);
  });

  it('does not check compare columns', () => {
    const data = run([['T1', 'FX', long(1234567890123450), 'a']], []);
    expect(issues(data, 'Long numeric ID')).toEqual([]);
  });
});

describe('Excel errors and formulas without a cached value (SPEC §3, §8.4)', () => {
  it('records an Excel error value issue per cell in key and compare columns, error cells or text', () => {
    const data = run(
      [
        [{ type: 'error', error: '#N/A' }, 'FX', { type: 'error', error: '#REF!' }, { type: 'error', error: '#DIV/0!' }],
        ['T2', 'FX', '#N/A', 'a'],
      ],
      [],
    );
    expect(issues(data, 'Excel error value')).toEqual([
      { side: 'Comparison', rows: [2], column: 'Trade ID', value: '#N/A' },
      { side: 'Comparison', rows: [2], column: 'Notional', value: '#REF!' },
      { side: 'Comparison', rows: [3], column: 'Notional', value: '#N/A' },
    ]);
    expect(data.dataIssues.find((issue) => issue.column === 'Notional' && issue.rows[0] === 3)!.value).toEqual({ type: 'text', text: '#N/A' });
    expect(data.comparison.rows[0]!.displayedKey).toBe('#N/A');
  });

  it('records a Formula without cached value issue per cell, with a blank value (IN-12)', () => {
    const data = run([['T1', 'FX', { type: 'blank', uncachedFormula: true }, 'a']], []);
    expect(data.comparison.rows[0]!.values[0]).toEqual({ type: 'blank', uncachedFormula: true });
    expect(data.dataIssues).toEqual([
      { side: 'Comparison', rows: [2], column: 'Notional', value: { type: 'blank' }, type: 'Formula without cached value' },
    ]);
  });

  it('records nothing for columns used in no pair', () => {
    const data = run([['T1', 'FX', 1, { type: 'error', error: '#N/A' }]], []);
    expect(data.dataIssues).toEqual([]);
  });
});

describe('possible decimal commas and non-numeric values in aggregated columns (SPEC §8.2, §4.8, convention C8)', () => {
  const aggregatedRun = (rows: CellInput[][], fn: 'Sum' | 'Count' | 'Avg') => {
    const s = setup(['Trade ID'], ['Notional', 'Notes'], {
      comparison: { file: 'F.xlsx', sheet: 'S', aggregation: 'Aggregate by key', duplicateHandling: 'Exclude', filters: [] },
    });
    s.comparePairs = s.comparePairs.map((pair, i) => ({ ...pair, function: i === 0 ? fn : 'Count' }));
    return prepare(s, { comparison: sheet('S', [HEADERS, ...rows]), reference: sheet('S', [HEADERS]) });
  };

  it('records a Possible decimal comma issue for each compare-column cell, on either side (NU-13)', () => {
    const data = run([['T1', 'FX', '1,5', '12,50'], ['T2', 'FX', '1,250.00', 'a']], [['T1', 'FX', '1.234,56', 'b']], { compares: ['Notional', 'Notes'] });
    expect(issues(data, 'Possible decimal comma')).toEqual([
      { side: 'Comparison', rows: [2], column: 'Notional', value: '1,5' },
      { side: 'Comparison', rows: [2], column: 'Notes', value: '12,50' },
      { side: 'Reference', rows: [2], column: 'Notional', value: '1.234,56' },
    ]);
  });

  it('never records a Possible decimal comma in a key column, or on rows later excluded', () => {
    const data = run([['1,5', 'FX', 1, 'a'], ['T2', 'FX', '2,5', 'a'], ['T2', 'FX', 3, 'b']], []);
    expect(issues(data, 'Possible decimal comma')).toEqual([{ side: 'Comparison', rows: [3], column: 'Notional', value: '2,5' }]);
  });

  it('records a Non-numeric value issue per cell of a Sum, Min, Max or Avg column on an aggregated side (AG-11)', () => {
    const data = aggregatedRun([['T1', 'FX', 100, 'x'], ['T1', 'FX', 'TBC', 'y'], ['T1', 'FX', '500 CR', 'z'], ['T2', 'FX', 'N/A', 'w'], ['T2', 'FX', '-', 'v']], 'Avg');
    expect(issues(data, 'Non-numeric value in aggregated column')).toEqual([
      { side: 'Comparison', rows: [3], column: 'Notional', value: 'TBC' },
      { side: 'Comparison', rows: [4], column: 'Notional', value: '500 CR' },
    ]);
  });

  it('records no Non-numeric value issue in a Count column, or on a side that is not aggregated (AG-02)', () => {
    expect(issues(aggregatedRun([['T1', 'FX', 'TBC', 'y']], 'Count'), 'Non-numeric value in aggregated column')).toEqual([]);
    expect(issues(run([['T1', 'FX', 'TBC', 'y']], []), 'Non-numeric value in aggregated column')).toEqual([]);
  });

  it('gives a possible decimal comma in an aggregated Sum column one issue, not two', () => {
    const data = aggregatedRun([['T1', 'FX', '1,5', 'y'], ['T1', 'FX', 2, 'y']], 'Sum');
    expect(data.dataIssues.map((issue) => [issue.rows, issue.type])).toEqual([[[2], 'Possible decimal comma']]);
  });

  it('leaves Excel errors to their own issue in an aggregated Sum column (AG-13)', () => {
    const data = aggregatedRun([['T1', 'FX', '#N/A', 'y'], ['T1', 'FX', 2, 'y']], 'Sum');
    expect(data.dataIssues.map((issue) => [issue.rows, issue.type])).toEqual([[[2], 'Excel error value']]);
  });
});

describe('duplicate keys (SPEC §6.3)', () => {
  it('reports exact copies as a duplicate key, without collapsing them (DU-01)', () => {
    const data = run([['T1', 'FX', 1, 'a'], ['T1', 'FX', 1, 'a'], ['T2', 'FX', 2, 'b']], [['T1', 'FX', 1, 'a']]);
    expect(data.comparison.rows).toHaveLength(3);
    expect(data.duplicates).toEqual([
      { compositeKey: 't1', displayedKey: 'T1', repeatsOn: ['Comparison'], rows: { comparison: [2, 3], reference: [2] } },
    ]);
  });

  it('reports keys that repeat on the Reference side only (DU-03)', () => {
    const data = run([['T1', 'FX', 1, 'a']], [['T5', 'FX', 1, 'a'], ['T1', 'FX', 1, 'a'], ['t5 ', 'FX', 2, 'b']]);
    expect(data.duplicates).toEqual([
      { compositeKey: 't5', displayedKey: 'T5', repeatsOn: ['Reference'], rows: { comparison: [], reference: [2, 4] } },
    ]);
  });

  it('reports a key that repeats on both sides once, displayed by its first Comparison row (C5)', () => {
    const data = run([['T1', 'FX', 1, 'a'], ['t1', 'FX', 2, 'b']], [['T1 ', 'FX', 1, 'a'], ['T1', 'FX', 1, 'a']]);
    expect(data.duplicates).toEqual([
      { compositeKey: 't1', displayedKey: 'T1', repeatsOn: ['Comparison', 'Reference'], rows: { comparison: [2, 3], reference: [2, 3] } },
    ]);
  });

  it('treats repeated blank keys as a duplicate key (KY-09)', () => {
    const data = run([[null, 'FX', 1, 'a'], ['T1', 'FX', 1, 'a'], [null, 'FX', 2, 'b'], ['', 'FX', 3, 'c']], []);
    expect(data.duplicates).toEqual([
      { compositeKey: '', displayedKey: '(blank)', repeatsOn: ['Comparison'], rows: { comparison: [2, 4, 5], reference: [] } },
    ]);
  });

  it('treats keys that become equal after padding as a duplicate key (KY-02)', () => {
    const data = run([['A7', 'FX', 1, 'a'], ['0A7', 'FX', 2, 'b']], [['000A7', 'FX', 1, 'a']]);
    expect(data.duplicates.map(({ displayedKey, rows }) => ({ displayedKey, rows }))).toEqual([
      { displayedKey: 'A7', rows: { comparison: [2, 3], reference: [2] } },
    ]);
    expect(data.comparison.rows.map((row) => row.displayedKey)).toEqual(['A7', '0A7']);
  });

  it('does not detect duplicates on an aggregated side', () => {
    const data = run([['T1', 'FX', 1, 'a'], ['T1', 'FX', 2, 'b']], [['T2', 'FX', 1, 'a'], ['T2', 'FX', 1, 'a']], {
      setup: { comparison: { file: 'F.xlsx', sheet: 'S', aggregation: 'Aggregate by key', duplicateHandling: 'Exclude', filters: [] } },
    });
    expect(data.duplicates.map((duplicate) => duplicate.displayedKey)).toEqual(['T2']);
  });

  it('lists Comparison keys first, in Comparison order, then Reference-only repeats in Reference order', () => {
    const data = run(
      [['C2', 'FX', 1, 'a'], ['C1', 'FX', 1, 'a'], ['C2', 'FX', 1, 'a'], ['C1', 'FX', 1, 'a']],
      [['R9', 'FX', 1, 'a'], ['R8', 'FX', 1, 'a'], ['R8', 'FX', 1, 'a'], ['R9', 'FX', 1, 'a']],
    );
    expect(data.duplicates.map((duplicate) => duplicate.displayedKey)).toEqual(['C2', 'C1', 'R9', 'R8']);
  });
});

describe('prepared rows', () => {
  it('keep every cell, the key values and the compare values in table order', () => {
    const data = run([['T1', 'FX', 1, 'a']], [], { compares: ['Notes', 'Notional'] });
    const [row] = data.comparison.rows;
    expect(row!.cells.map(displayText)).toEqual(['T1', 'FX', '1', 'a']);
    expect(row!.keyValues.map(displayText)).toEqual(['T1']);
    expect(row!.values.map(displayText)).toEqual(['a', '1']);
    expect(data.comparison.keyColumns).toEqual([0]);
    expect(data.comparison.compareColumns).toEqual([3, 2]);
  });

  it('find columns by the header matching rule', () => {
    const data = prepare(setup(['trade id'], ['NOTIONAL ']), {
      comparison: sheet('S', [HEADERS, ['T1', 'FX', 1, 'a']]),
      reference: sheet('S', [HEADERS, ['T1', 'FX', 1, 'a']]),
    });
    expect(data.comparison.rows[0]!.values.map(displayText)).toEqual(['1']);
  });

  it('refuse a Setup whose headers do not name a single column', () => {
    expect(() => run([['T1', 'FX', 1, 'a']], [], { compares: ['Missing'] })).toThrow(/validated Setup/);
  });
});

describe('loadSheets: re-read at Run (SPEC §3, §4.8)', () => {
  const csv = (text: string) => new TextEncoder().encode(text);
  const s = (comparison: string, reference: string): Setup => ({
    ...setup(['Trade ID'], ['Notional']),
    comparison: { file: 'Comparison.csv', sheet: comparison, aggregation: 'None', duplicateHandling: 'Exclude', filters: [] },
    reference: { file: 'Reference.csv', sheet: reference, aggregation: 'None', duplicateHandling: 'Exclude', filters: [] },
  });

  it('loads both sheets', () => {
    const result = loadSheets(s('Comparison', 'Reference'), {
      comparison: { name: 'Comparison.csv', bytes: csv('Trade ID,Notional\nT1,1\n') },
      reference: { name: 'Reference.csv', bytes: csv('Trade ID,Notional\nT1,1\n') },
    });
    expect(result.ok).toBe(true);
  });

  it('reports every file and sheet problem at once', () => {
    const result = loadSheets(s('Comparison', 'Main'), {
      comparison: { name: 'Comparison.csv', bytes: null },
      reference: { name: 'Reference.csv', bytes: csv('Trade ID,Notional\n') },
    });
    expect(result).toEqual({
      ok: false,
      failures: [
        { problem: 'file-unreadable', table: 'Comparison sheet', message: "The Comparison file Comparison.csv can't be read." },
        { problem: 'sheet-missing', table: 'Reference sheet', message: 'The Reference sheet Main no longer exists in Reference.csv.' },
      ],
    });
  });

  it('reports the header row checks of both sheets', () => {
    const result = loadSheets(s('Comparison', 'Reference'), {
      comparison: { name: 'Comparison.csv', bytes: csv(',\nT1,1\n') },
      reference: { name: 'Reference.csv', bytes: csv('Trade ID,Notional\nT1,1\n') },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failures.map((failure) => failure.problem)).toEqual(['row1-empty']);
  });
});

describe('row filters (F31, SPEC §4.7 step 3)', () => {
  const sideWith = (filters: RowFilter[], extra: Partial<Setup['comparison']> = {}): Setup['comparison'] => ({
    file: 'F.xlsx',
    sheet: 'S',
    aggregation: 'None',
    duplicateHandling: 'Exclude',
    filters,
    ...extra,
  });
  const bookIs = (value: string): RowFilter => ({ column: 'Book', condition: 'Equal to', values: [value] });
  const NA: Value = { type: 'error', error: '#N/A' };

  it('keeps the rows that pass, sets the others aside with their displayed key, and records no issue for them', () => {
    const data = run(
      [['T1', 'FX-LDN', 1, 'a'], ['T2', 'IR-LDN', NA, 'b'], ['T3', 'fx-ldn', 3, 'c'], [null, 'IR-NYC', 4, 'd']],
      [['T1', 'FX-LDN', 1, 'a']],
      { setup: { comparison: sideWith([bookIs('FX-LDN')]) } },
    );
    expect(data.comparison.rows.map((row) => row.row)).toEqual([2, 4]);
    expect(data.comparison.filteredOutRows.map(({ row, displayedKey, cells }) => [row, displayedKey, cells.length])).toEqual([
      [3, 'T2', 4],
      [5, '(blank)', 4],
    ]);
    expect(data.comparison.sourceRows).toBe(4);
    expect(data.reference.filteredOutRows).toEqual([]);
    expect(data.dataIssues).toEqual([]);
  });

  it('lets a filter use a key column', () => {
    const data = run([['T1', 'FX', 1, 'a'], ['T2', 'FX', 2, 'b']], [], {
      setup: { comparison: sideWith([{ column: 'Trade ID', condition: 'Not equal to', values: ['t1'] }]) },
    });
    expect(data.comparison.rows.map((row) => row.displayedKey)).toEqual(['T2']);
  });

  it('prepares a side whose filters keep no row', () => {
    const data = run([['T1', 'FX', 1, 'a'], ['T1', 'FX', 2, 'b']], [['T1', 'FX', 1, 'a']], {
      setup: { comparison: sideWith([bookIs('ZZ')]) },
    });
    expect(data.comparison.rows).toEqual([]);
    expect(data.comparison.sourceRows).toBe(2);
    expect(data.duplicates).toEqual([]);
    expect(data.reference.strandedKeys).toEqual(['t1']);
  });

  it('finds no duplicate when a filter removes one row of a repeated key', () => {
    const data = run([['T1', 'FX', 1, 'a'], ['T1', 'IR', 2, 'b'], ['T2', 'FX', 3, 'c']], [], {
      setup: { comparison: sideWith([bookIs('FX')]) },
    });
    expect(data.duplicates).toEqual([]);
  });

  it('pads key values over kept rows only', () => {
    const data = run([['24', 'FX', 1, 'a'], ['00024', 'IR', 2, 'b']], [['0024', 'FX', 1, 'a']], {
      setup: { comparison: sideWith([bookIs('FX')]) },
    });
    expect(data.comparison.rows.map((row) => row.keyParts)).toEqual([['0024']]);
  });

  it('records a merged compare range only for its kept rows', () => {
    const data = run([['T1', 'FX', 100, 'a'], ['T2', 'IR', null, 'b'], ['T3', 'FX', null, 'c'], ['T4', 'IR', 7, 'd'], ['T5', 'IR', null, 'e']], [], {
      comparisonMerges: ['C2:C4', 'C5:C6'],
      setup: { comparison: sideWith([bookIs('FX')]) },
    });
    expect(issues(data, 'Merged cell in compare column')).toEqual([{ side: 'Comparison', rows: [2, 4], column: 'Notional', value: '100' }]);
  });

  describe('stranded keys (design §7.3)', () => {
    it('pads over all rows of both sides, so 24 and 0024 are the same key', () => {
      const kept = run([['24', 'FX', 1, 'a'], ['0024', 'IR', 2, 'b']], [['0024', 'FX', 1, 'a']], {
        setup: { comparison: sideWith([bookIs('FX')]) },
      });
      expect(kept.reference.strandedKeys).toEqual([]);
      expect(kept.comparison.strandedKeys).toEqual([]);

      const removed = run([['T9', 'FX', 1, 'a'], ['0024', 'IR', 2, 'b']], [['24', 'FX', 1, 'a'], ['24', 'FX', 1, 'a']], {
        setup: { comparison: sideWith([bookIs('FX')]) },
      });
      expect(removed.reference.strandedKeys).toHaveLength(1);
      expect(removed.reference.strandedKeys).toEqual([removed.reference.rows[0]!.compositeKey]);
    });

    it('counts keys of either side, against the other side\'s filtered-out rows', () => {
      const data = run([['T1', 'FX', 1, 'a'], ['T2', 'FX', 2, 'b'], ['T3', 'IR', 3, 'c']], [['T1', 'FX', 1, 'a'], ['T2', 'IR', 2, 'b'], ['T3', 'FX', 3, 'c']], {
        setup: { comparison: sideWith([bookIs('FX')]), reference: sideWith([bookIs('FX')]) },
      });
      expect(data.comparison.strandedKeys).toEqual(['t2']);
      expect(data.reference.strandedKeys).toEqual(['t3']);
    });

    it('is empty without filters', () => {
      const data = run([['T1', 'FX', 1, 'a']], [['T2', 'FX', 1, 'a']]);
      expect(data.comparison.strandedKeys).toEqual([]);
      expect(data.comparison.filteredOutRows).toEqual([]);
    });
  });
});
