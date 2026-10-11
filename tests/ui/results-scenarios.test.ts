/**
 * The results screens' view logic (`src/ui/state/results.ts`) against real runs of the test data (Phase 4): the
 * Summary panel's lines (RS-01, IN-13), the grid's text, highlights and filters (RS-02 to RS-05), the drill-down
 * (AG-16) and the Duplicates, Exceptions and Data issues sections (RS-06). The e2e tests check the rendered screens.
 */
import { describe, expect, it } from 'vitest';
import { runComparison, type Results } from '../../src/engine';
import {
  allMatchText,
  dataIssueLines,
  dataIssuePasses,
  drillDown,
  duplicateLines,
  exceptionLines,
  exceptionsDescription,
  gridColumnHeaders,
  gridRowPasses,
  gridRowTexts,
  highlightOf,
  summaryModel,
  valueText,
  type GridView,
} from '../../src/ui/state/results';
import { loadSetup, readTestFile } from '../engine/harness';

function results(run: string): Results {
  const setup = loadSetup(run);
  const outcome = runComparison(setup, {
    comparison: { name: setup.comparison.file, bytes: readTestFile(setup.comparison.file) },
    reference: { name: setup.reference.file, bytes: readTestFile(setup.reference.file) },
  });
  if (!outcome.ok) throw new Error(`run ${run} is blocked`);
  return outcome.results;
}

const lineValue = (lines: { label: string; value: string }[], label: string) => lines.find((line) => line.label === label)?.value;

describe('Summary panel (SPEC §9.1)', () => {
  it('RS-01 shows every count and run setting of the Main run', () => {
    const model = summaryModel({ results: results('Main'), ranAt: new Date(2027, 3, 1, 9, 30).getTime() });
    for (const side of model.rowCounts) {
      expect(side.lines.map((line) => [line.label, line.value])).toEqual([
        ['Source rows', '20'],
        ['Rows compared', '20'],
        ['Duplicate keys', '0'],
        ['Duplicate rows', '0'],
        ['Hidden or filtered rows', '0'],
      ]);
    }
    expect(model.keyCounts.map((line) => line.value)).toEqual(['18', '2', '2', '0', '0']);
    expect(model.mismatches).toEqual([
      { label: 'Notional', value: '2' },
      { label: 'Trade Date', value: '1' },
      { label: 'Counterparty', value: '1' },
      { label: 'Rate', value: '2' },
    ]);
    expect(model.allMatchFalse).toBe('5');
    expect(model.dataIssues).toEqual([]);
    expect(model.hiddenRowsNote).toContain('All rows were included, whether hidden or filtered');
    expect(model.settings.files.map((line) => line.value)).toEqual(['Comparison.xlsx', 'Main', 'Reference.xlsx', 'Main']);
    expect(model.settings.keyPairs).toEqual([
      { comparison: 'Trade ID', reference: 'Trade ID', function: null },
      { comparison: 'Book', reference: 'Book', function: null },
    ]);
    expect(model.settings.comparePairs.map((pair) => [pair.comparison, pair.reference, pair.function])).toEqual([
      ['Notional', 'Notional Amt', null],
      ['Trade Date', 'Trade Date', null],
      ['Counterparty', 'Counterparty', null],
      ['Rate', 'Rate', null],
    ]);
    expect(model.settings.sides.map((line) => line.value)).toEqual(['None', 'None', 'Exclude', 'Exclude']);
    expect(model.settings.shared).toEqual([
      { label: 'Threshold', value: '0' },
      { label: 'Ignore sign', value: 'Off' },
    ]);
    expect(model.settings.ranAt).toBe('01/04/2027 09:30');
  });

  it('labels an aggregated side groups, and shows the aggregation functions (AG-01)', () => {
    const model = summaryModel({ results: results('AG-01'), ranAt: 0 });
    expect(lineValue(model.rowCounts[0]!.lines, 'Groups compared')).toBe('3');
    expect(lineValue(model.rowCounts[1]!.lines, 'Rows compared')).toBe('3');
    expect(model.settings.comparePairs).toEqual([{ comparison: 'Notional', reference: 'Notional', function: 'Sum' }]);
  });

  it('lists data issue counts by type (EX-08)', () => {
    const model = summaryModel({ results: results('EX-08'), ranAt: 0 });
    expect(model.dataIssues).toEqual([
      { label: 'Excel error value', value: '2' },
      { label: 'Partly blank key', value: '1' },
    ]);
  });

  it('IN-13 counts hidden and filtered rows and says they were included', () => {
    const model = summaryModel({ results: results('IN-13'), ranAt: 0 });
    expect(lineValue(model.rowCounts[0]!.lines, 'Hidden or filtered rows')).toBe('2');
    expect(lineValue(model.rowCounts[1]!.lines, 'Hidden or filtered rows')).toBe('1');
    expect(model.hiddenRowsNote).toBe('All rows were included, whether hidden or filtered (Comparison: 2, Reference: 1 hidden or filtered).');
    expect(lineValue(model.keyCounts, 'Found')).toBe('5');
  });

  it('counts DU-06 duplicates and rows not used', () => {
    const model = summaryModel({ results: results('DU-06'), ranAt: 0 });
    expect(model.rowCounts.map((side) => side.lines.slice(0, 4).map((line) => line.value))).toEqual([
      ['7', '4', '2', '5'],
      ['6', '4', '2', '4'],
    ]);
    expect(lineValue(model.keyCounts, 'Rows Duplicate (not used)')).toBe('5');
    expect(model.settings.sides.slice(2).map((line) => line.value)).toEqual(['First occurrence', 'First occurrence']);
  });
});

describe('Results grid (SPEC §9.2)', () => {
  const main = results('Main');

  it('RS-02 columns, in order, named after the Comparison header', () => {
    expect(gridColumnHeaders(main.compareColumns)).toEqual([
      'Key', 'Key Status', 'Duplicate Note', 'All Match',
      'Notional_Reference', 'Notional_Comparison', 'Notional_Match',
      'Trade Date_Reference', 'Trade Date_Comparison', 'Trade Date_Match',
      'Counterparty_Reference', 'Counterparty_Comparison', 'Counterparty_Match',
      'Rate_Reference', 'Rate_Comparison', 'Rate_Match',
    ]);
    const only = main.grid.find((row) => row.key === 'T1011|FX-LDN')!;
    expect(gridRowTexts(only)).toMatchObject({ 'All Match': 'Only in Comparison', Notional_Reference: '', Notional_Match: '', Notional_Comparison: '1,250,000.00' });
    expect(gridRowTexts(main.grid.find((row) => row.key === 'T1004|IR-LDN')!)).toMatchObject({ Notional_Reference: '2500000', Notional_Comparison: '2,500,000.00' });
  });

  it('RS-03 highlights FALSE and Only in Comparison only', () => {
    expect(highlightOf('FALSE')).toBe('false');
    expect(highlightOf('Only in Comparison')).toBe('only-in-comparison');
    expect(highlightOf('TRUE')).toBeNull();
    expect(highlightOf('')).toBeNull();
    expect(highlightOf('Found')).toBeNull();
    const cells = main.grid.flatMap((row) => Object.values(gridRowTexts(row)));
    expect(cells.filter((text) => highlightOf(text) === 'false')).toHaveLength(11);
    expect(cells.filter((text) => highlightOf(text) === 'only-in-comparison')).toHaveLength(4);
  });

  it('RS-04 filters', () => {
    const keys = (view: GridView, search = '') => main.grid.filter((row) => gridRowPasses(row, { view, search })).map((row) => row.key);
    expect(keys('all')).toHaveLength(20);
    expect(keys('all-match-false')).toEqual(['T1005|IR-NYC', 'T1008|CR-LDN', 'T1010|EQ-HKG', 'T1012|FX-LDN', 'T1014|IR-NYC']);
    expect(keys('only-in-comparison')).toEqual(['T1011|FX-LDN', 'T1015|IR-NYC']);
    expect(keys('mismatches:0')).toEqual(['T1005|IR-NYC', 'T1014|IR-NYC']);
    expect(keys('mismatches:1')).toEqual(['T1008|CR-LDN']);
    expect(keys('mismatches:2')).toEqual(['T1010|EQ-HKG']);
    expect(keys('mismatches:3')).toEqual(['T1012|FX-LDN', 'T1014|IR-NYC']);
    expect(keys('all', 'T101')).toHaveLength(10);
    expect(keys('all', 't101')).toHaveLength(10);
    expect(keys('all', 'T1021')).toEqual([]);
    expect(keys('all-match-false', 'NYC')).toEqual(['T1005|IR-NYC', 'T1014|IR-NYC']);
  });

  it('RS-05 Duplicate Notes and values of the row used', () => {
    const grid = results('DU-06').grid.map((row) => [row.key, row.duplicateNote, valueText(row.columns[0]!.comparison), allMatchText(row)]);
    expect(grid).toEqual([
      ['T8601', '', expect.any(String), expect.any(String)],
      ['T8602', 'Comparison: first of 3 rows used', '2000000', 'FALSE'],
      ['T8603', 'Reference: first of 2 rows used', expect.any(String), 'TRUE'],
      ['T8604', 'Comparison: first of 2 rows used; Reference: first of 2 rows used', '750000', 'TRUE'],
    ]);
  });
});

describe('Drill-down (SPEC §9.2)', () => {
  it('shows the single source row of each side when no side is aggregated (decision F16)', () => {
    const run = results('Main');
    const drill = drillDown(run, run.grid.find((row) => row.key === 'T1005|IR-NYC')!);
    expect(drill.sides.map((side) => [side.side, side.aggregated, side.rows.map((row) => row.row)])).toEqual([
      ['Comparison', false, [6]],
      ['Reference', false, [7]],
    ]);
  });

  it('AG-16 lists the source rows of each side with the aggregated results', () => {
    const run = results('AG-16');
    const drill = drillDown(run, run.grid.find((row) => row.key === 'T0703')!);
    const [comparison, reference] = drill.sides;
    expect(comparison!.rows.map((row) => [row.row, valueText(row.values[0]!)])).toEqual([[5, '300000'], [6, '200000'], [7, '100000']]);
    expect(comparison!.result!.map(valueText)).toEqual(['600000']);
    expect(comparison!.functions).toEqual(['Sum']);
    expect(reference!.rows.map((row) => [row.row, valueText(row.values[0]!)])).toEqual([[4, '300000'], [6, '250000']]);
    expect(reference!.result!.map(valueText)).toEqual(['550000']);
  });

  it('AG-06 shows the single source row of a side that is not aggregated', () => {
    const run = results('AG-06');
    const [comparison, reference] = drillDown(run, run.grid.find((row) => row.key === 'T0602')!).sides;
    expect(comparison!.rows.map((row) => row.row)).toEqual([3, 4]);
    expect(reference!.aggregated).toBe(false);
    expect(reference!.functions).toEqual([null]);
    expect(reference!.rows.map((row) => [row.row, valueText(row.values[0]!)])).toEqual([[3, '1000000']]);
  });
});

describe('Duplicates, Exceptions and Data issues sections (SPEC §9.3)', () => {
  it('RS-06 duplicates with sides, row counts and handling', () => {
    const lines = (run: string) => duplicateLines(results(run)).map(({ key, repeatsOn, comparisonRows, referenceRows, handling }) => [key, repeatsOn, comparisonRows, referenceRows, handling]);
    expect(lines('DU-06')).toEqual([
      ['T8602', 'Comparison', 3, 1, 'First row used'],
      ['T8603', 'Reference', 1, 2, 'First row used'],
      ['T8604', 'Comparison and Reference', 2, 2, 'First row used'],
    ]);
    expect(lines('DU-08')).toEqual(expect.arrayContaining([['T8802', 'Comparison and Reference', 2, 2, 'Excluded'], ['T8803', 'Comparison', 2, 1, 'First row used']]));
    expect(lines('DU-04')).toEqual([['T8402', 'Comparison', 2, 1, 'Excluded'], ['T8405', 'Comparison', 2, 0, 'Excluded']]);
    expect(lines('EX-08')).toEqual([]);
  });

  it('names each side when the handling differs between the sides a key repeats on', () => {
    const run = results('DU-06');
    const key = run.duplicates.find((entry) => entry.repeatsOn.length === 2)!;
    const mixed = { ...run, duplicates: [{ ...key, handling: { comparison: 'First row used' as const, reference: 'Last row used' as const } }] };
    expect(duplicateLines(mixed)[0]!.handling).toBe('Comparison: First row used; Reference: Last row used');
  });

  it('RS-06 exceptions with the Reference source row and values, labelled by the Comparison header', () => {
    expect(exceptionLines(results('EX-08')).map(({ key, sourceRows, values }) => ({ key, sourceRows, values }))).toEqual([
      { key: 'E0805|', sourceRows: '5', values: { Notional: '#DIV/0!', Counterparty: 'BNP Paribas' } },
    ]);
    expect(exceptionLines(results('Main')).map((line) => [line.key, line.sourceRows, line.values.Notional])).toEqual([
      ['T1015|IR-LDN', '15', '1,800,000.00'],
      ['T1021|FX-LDN', '21', '2,000,000.00'],
    ]);
  });

  it('describes what the Exceptions section lists (decision F17)', () => {
    const main = exceptionsDescription(results('Main'));
    expect(main).toEqual({
      summary: 'Keys found only in the Reference sheet',
      details: [
        'These keys are in Reference.xlsx · Main but not in Comparison.xlsx · Main, so there was nothing to compare them with. That is why they are not in the Results grid.',
        "Source Row is the key's row number in the Reference sheet. The other columns show its Reference values for the compared columns.",
      ],
    });
    const aggregated = exceptionsDescription(results('UI-12-reference-aggregated'));
    expect(aggregated.details[1]).toContain('combined (aggregated) Reference values');
  });

  it('RS-06 data issues, filterable by type and side', () => {
    const lines = dataIssueLines(results('EX-08'));
    const pick = (type: Parameters<typeof dataIssuePasses>[1]['type'], side: Parameters<typeof dataIssuePasses>[1]['side']) =>
      lines.filter((line) => dataIssuePasses(line, { type, side })).map((line) => [line.side, line.sourceRows, line.column, line.value, line.type]);
    expect(pick(null, null)).toHaveLength(3);
    expect(pick('Excel error value', null)).toEqual(
      expect.arrayContaining([['Comparison', '5', 'Counterparty', '#N/A', 'Excel error value'], ['Reference', '5', 'Notional', '#DIV/0!', 'Excel error value']]),
    );
    expect(pick('Partly blank key', null)).toEqual([['Reference', '5', 'Book', '', 'Partly blank key']]);
    expect(pick(null, 'Comparison')).toEqual([['Comparison', '5', 'Counterparty', '#N/A', 'Excel error value']]);
    expect(pick(null, 'Reference')).toHaveLength(2);
    expect(pick('Blank key', null)).toEqual([]);
  });
});
