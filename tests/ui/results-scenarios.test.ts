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
  dataIssueSideOptions,
  drillDown,
  duplicateLines,
  duplicateRowCountHeaders,
  exceptionLines,
  exceptionsDescription,
  gridColumns,
  gridRowPasses,
  gridRowTexts,
  gridRowHighlights,
  gridViewOptions,
  summaryModel,
  valueText,
  type GridView,
} from '../../src/ui/state/results';
import { sideLabels } from '../../src/ui/state/labels';
import { expectedFiles } from '../engine/expect-run';
import { loadSetup, readTestFile } from '../engine/harness';
import { setupOfFile } from '../../src/setup/setup-file';

function results(run: string): Results {
  const setup = setupOfFile(loadSetup(run));
  const outcome = runComparison(setup, {
    comparison: { name: setup.comparison.file, bytes: readTestFile(setup.comparison.file) },
    reference: { name: setup.reference.file, bytes: readTestFile(setup.reference.file) },
  });
  if (!outcome.ok) throw new Error(`run ${run} is blocked`);
  return outcome.results;
}

/** The full side labels of a run's Setup (F26): `Comparison.xlsx` / `Reference.xlsx` for most of the test data. */
const labelsOf = (run: string) => sideLabels(loadSetup(run));
const named = { comparison: 'Q3 Trades', reference: 'Ledger' };

const lineValue = (lines: { label: string; value: string }[], label: string) => lines.find((line) => line.label === label)?.value;

describe('Summary panel (SPEC §9.1)', () => {
  it('RS-01 shows every count and run setting of the Main run', () => {
    const model = summaryModel({ results: results('Main'), ranAt: new Date(2027, 3, 1, 9, 30).getTime() }, labelsOf('Main'));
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
    expect(model.keyCounts.map((line) => line.label)).toEqual(['Found', 'Only in Comparison.xlsx', 'Only in Reference.xlsx', 'Keys Duplicate (excluded)', 'Rows Duplicate (not used)']);
    expect(model.rowCounts.map((side) => [side.side, side.label])).toEqual([['Comparison', 'Comparison.xlsx'], ['Reference', 'Reference.xlsx']]);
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
    const model = summaryModel({ results: results('AG-01'), ranAt: 0 }, labelsOf('AG-01'));
    expect(lineValue(model.rowCounts[0]!.lines, 'Groups compared')).toBe('3');
    expect(lineValue(model.rowCounts[1]!.lines, 'Rows compared')).toBe('3');
    expect(model.settings.comparePairs).toEqual([{ comparison: 'Notional', reference: 'Notional', function: 'Sum' }]);
  });

  it('lists data issue counts by type (EX-08)', () => {
    const model = summaryModel({ results: results('EX-08'), ranAt: 0 }, labelsOf('EX-08'));
    expect(model.dataIssues).toEqual([
      { label: 'Excel error value', value: '2' },
      { label: 'Partly blank key', value: '1' },
    ]);
  });

  it('IN-13 counts hidden and filtered rows and says they were included', () => {
    const model = summaryModel({ results: results('IN-13'), ranAt: 0 }, labelsOf('IN-13'));
    expect(lineValue(model.rowCounts[0]!.lines, 'Hidden or filtered rows')).toBe('2');
    expect(lineValue(model.rowCounts[1]!.lines, 'Hidden or filtered rows')).toBe('1');
    expect(model.hiddenRowsNote).toBe('All rows were included, whether hidden or filtered (Comparison.xlsx: 2, Reference.xlsx: 1 hidden or filtered).');
    expect(lineValue(model.keyCounts, 'Found')).toBe('5');
  });

  it('RF-04 adds the row filter lines, the stranded sub-line, the note and the filter (F31, SPEC §7.4)', () => {
    const model = summaryModel({ results: results('RF-04'), ranAt: 0 }, labelsOf('RF-04'));
    expect(model.rowCounts[0]!.lines.map((line) => [line.label, line.value])).toEqual([
      ['Source rows', '3'],
      ['Removed by row filters', '1'],
      ['Rows compared', '2'],
      ['Duplicate keys', '0'],
      ['Duplicate rows', '0'],
      ['Hidden or filtered in Excel', '0'],
    ]);
    expect(model.rowCounts[1]!.lines.map((line) => [line.label, line.value])).toEqual([
      ['Source rows', '4'],
      ['Removed by row filters', '0'],
      ['Rows compared', '4'],
      ['Duplicate keys', '0'],
      ['Duplicate rows', '0'],
      ['Hidden or filtered in Excel', '0'],
    ]);
    expect(model.keyCounts).toEqual([
      { label: 'Found', value: '2' },
      { label: 'Only in Comparison.xlsx', value: '0' },
      { label: 'Only in Reference.xlsx', value: '2' },
      { label: 'of which match rows the row filters removed from Comparison.xlsx', value: '1', sub: true },
      { label: 'Keys Duplicate (excluded)', value: '0' },
      { label: 'Rows Duplicate (not used)', value: '0' },
    ]);
    expect(model.hiddenRowsNote).toBe('Neither sheet has rows hidden or filtered in Excel. The row filters were then applied.');
    expect(model.settings.filters).toEqual([{ side: 'Comparison', number: 1, text: 'Desk Equal to FX-LDN' }]);
  });

  it('RF-09 words list filters with their values joined by semicolons, numbered per side (F31)', () => {
    const model = summaryModel({ results: results('RF-09'), ranAt: 0 }, labelsOf('RF-09'));
    expect(model.settings.filters).toEqual([
      { side: 'Comparison', number: 1, text: 'Desk In list FX-LDN; EQ-TKY' },
      { side: 'Reference', number: 1, text: 'Desk Not in list IR-NYC; CR-HKG' },
    ]);
  });

  it('words the note with the hidden count when a sheet has hidden rows and a row filter was applied (F31)', () => {
    // IN-13 has 2 hidden or filtered rows in Comparison and 1 in Reference; give its Setup a filter to test the wording.
    const base = results('IN-13');
    const filtered: Results = {
      ...base,
      setup: { ...base.setup, comparison: { ...base.setup.comparison, filters: [{ column: 'Trade ID', condition: 'Is not null', values: [] }] } },
    };
    const model = summaryModel({ results: filtered, ranAt: 0 }, labelsOf('IN-13'));
    expect(model.hiddenRowsNote).toBe(
      'Rows hidden or filtered in Excel were included (Comparison.xlsx: 2, Reference.xlsx: 1 hidden or filtered). The row filters were then applied.',
    );
  });

  it('a run without row filters has the same lines as before (Main, IN-13)', () => {
    const main = summaryModel({ results: results('Main'), ranAt: 0 }, labelsOf('Main'));
    expect(main.rowCounts[0]!.lines.map((line) => line.label)).toEqual(['Source rows', 'Rows compared', 'Duplicate keys', 'Duplicate rows', 'Hidden or filtered rows']);
    expect(main.keyCounts.some((line) => line.sub)).toBe(false);
    expect(main.settings.filters).toEqual([]);
  });

  it('counts DU-06 duplicates and rows not used', () => {
    const model = summaryModel({ results: results('DU-06'), ranAt: 0 }, labelsOf('DU-06'));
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

  it('RS-02 columns, in order, named after the Comparison header and the side labels', () => {
    const columns = gridColumns(main.compareColumns, labelsOf('Main'));
    expect(columns.map((column) => column.header)).toEqual([
      'Key', 'Key Status', 'Duplicate Note', 'All Match',
      'Notional_Reference.xlsx', 'Notional_Comparison.xlsx', 'Notional_Match',
      'Trade Date_Reference.xlsx', 'Trade Date_Comparison.xlsx', 'Trade Date_Match',
      'Counterparty_Reference.xlsx', 'Counterparty_Comparison.xlsx', 'Counterparty_Match',
      'Rate_Reference.xlsx', 'Rate_Comparison.xlsx', 'Rate_Match',
    ]);
    // Column ids stay role-based, so filters and highlights never depend on a label.
    expect(columns.map((column) => column.id)).toEqual([
      'Key', 'Key Status', 'Duplicate Note', 'All Match',
      'Notional_Reference', 'Notional_Comparison', 'Notional_Match',
      'Trade Date_Reference', 'Trade Date_Comparison', 'Trade Date_Match',
      'Counterparty_Reference', 'Counterparty_Comparison', 'Counterparty_Match',
      'Rate_Reference', 'Rate_Comparison', 'Rate_Match',
    ]);
    const only = main.grid.find((row) => row.key === 'T1011|FX-LDN')!;
    expect(gridRowTexts(only, labelsOf('Main'))).toMatchObject({
      'Key Status': 'Only in Comparison.xlsx',
      'All Match': 'Only in Comparison.xlsx',
      Notional_Reference: '',
      Notional_Match: '',
      Notional_Comparison: '1,250,000.00',
    });
    expect(gridRowTexts(main.grid.find((row) => row.key === 'T1004|IR-LDN')!, labelsOf('Main'))).toMatchObject({ Notional_Reference: '2500000', Notional_Comparison: '2,500,000.00' });
  });

  it('names the sides by any labels it is given (F26)', () => {
    expect(gridColumns(main.compareColumns, named).slice(4, 7).map((column) => column.header)).toEqual(['Notional_Ledger', 'Notional_Q3 Trades', 'Notional_Match']);
    const only = main.grid.find((row) => row.key === 'T1011|FX-LDN')!;
    expect(gridRowTexts(only, named)['All Match']).toBe('Only in Q3 Trades');
    expect(drillDown(main, only, named).sides.map((side) => [side.label, side.emptyText])).toEqual([
      ['Q3 Trades', null],
      ['Ledger', 'No Ledger rows: the key is only in Q3 Trades.'],
    ]);
  });

  it('RS-03 highlights FALSE and Only in Comparison only', () => {
    const highlights = main.grid.flatMap((row) => Object.values(gridRowHighlights(row)));
    expect(highlights.filter((highlight) => highlight === 'false')).toHaveLength(11);
    expect(highlights.filter((highlight) => highlight === 'only-in-comparison')).toHaveLength(4);
    expect(highlights).toHaveLength(15);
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
    expect(gridViewOptions(main.compareColumns, labelsOf('Main'))[2]).toEqual({ value: 'only-in-comparison', label: 'Only in Comparison.xlsx' });
  });

  it('RS-05 Duplicate Notes and values of the row used', () => {
    const labels = labelsOf('DU-06');
    const grid = results('DU-06').grid.map((row) => [row.key, gridRowTexts(row, labels)['Duplicate Note'], valueText(row.columns[0]!.comparison), allMatchText(row, labels)]);
    expect(grid).toEqual([
      ['T8601', '', expect.any(String), expect.any(String)],
      ['T8602', 'Comparison.xlsx: first of 3 rows used', '2000000', 'FALSE'],
      ['T8603', 'Reference.xlsx: first of 2 rows used', expect.any(String), 'TRUE'],
      ['T8604', 'Comparison.xlsx: first of 2 rows used; Reference.xlsx: first of 2 rows used', '750000', 'TRUE'],
    ]);
  });
});

describe('Drill-down (SPEC §9.2)', () => {
  it('shows the single source row of each side when no side is aggregated (decision F16)', () => {
    const run = results('Main');
    const drill = drillDown(run, run.grid.find((row) => row.key === 'T1005|IR-NYC')!, labelsOf('Main'));
    expect(drill.sides.map((side) => [side.side, side.label, side.aggregated, side.rows.map((row) => row.row), side.emptyText])).toEqual([
      ['Comparison', 'Comparison.xlsx', false, [6], null],
      ['Reference', 'Reference.xlsx', false, [7], null],
    ]);
  });

  it('AG-16 lists the source rows of each side with the aggregated results', () => {
    const run = results('AG-16');
    const drill = drillDown(run, run.grid.find((row) => row.key === 'T0703')!, labelsOf('AG-16'));
    const [comparison, reference] = drill.sides;
    expect(comparison!.rows.map((row) => [row.row, valueText(row.values[0]!)])).toEqual([[5, '300000'], [6, '200000'], [7, '100000']]);
    expect(comparison!.result!.map(valueText)).toEqual(['600000']);
    expect(comparison!.functions).toEqual(['Sum']);
    expect(reference!.rows.map((row) => [row.row, valueText(row.values[0]!)])).toEqual([[4, '300000'], [6, '250000']]);
    expect(reference!.result!.map(valueText)).toEqual(['550000']);
  });

  it('AG-06 shows the single source row of a side that is not aggregated', () => {
    const run = results('AG-06');
    const [comparison, reference] = drillDown(run, run.grid.find((row) => row.key === 'T0602')!, labelsOf('AG-06')).sides;
    expect(comparison!.rows.map((row) => row.row)).toEqual([3, 4]);
    expect(reference!.aggregated).toBe(false);
    expect(reference!.functions).toEqual([null]);
    expect(reference!.rows.map((row) => [row.row, valueText(row.values[0]!)])).toEqual([[3, '1000000']]);
  });
});

describe('Duplicates, Exceptions and Data issues sections (SPEC §9.3)', () => {
  it('RS-06 duplicates with sides, row counts and handling', () => {
    const lines = (run: string) => duplicateLines(results(run), labelsOf(run)).map(({ key, repeatsOn, comparisonRows, referenceRows, handling }) => [key, repeatsOn, comparisonRows, referenceRows, handling]);
    expect(lines('DU-06')).toEqual([
      ['T8602', 'Comparison.xlsx', 3, 1, 'First row used'],
      ['T8603', 'Reference.xlsx', 1, 2, 'First row used'],
      ['T8604', 'Comparison.xlsx and Reference.xlsx', 2, 2, 'First row used'],
    ]);
    expect(lines('DU-08')).toEqual(
      expect.arrayContaining([['T8802', 'Comparison.xlsx and Reference.xlsx', 2, 2, 'Excluded'], ['T8803', 'Comparison.xlsx', 2, 1, 'First row used']]),
    );
    expect(lines('DU-04')).toEqual([['T8402', 'Comparison.xlsx', 2, 1, 'Excluded'], ['T8405', 'Comparison.xlsx', 2, 0, 'Excluded']]);
    expect(duplicateRowCountHeaders(named)).toEqual(['Q3 Trades rows', 'Ledger rows']);
    expect(lines('EX-08')).toEqual([]);
  });

  it('names each side when the handling differs between the sides a key repeats on', () => {
    const run = results('DU-06');
    const key = run.duplicates.find((entry) => entry.repeatsOn.length === 2)!;
    const mixed = { ...run, duplicates: [{ ...key, handling: { comparison: 'First row used' as const, reference: 'Last row used' as const } }] };
    expect(duplicateLines(mixed, labelsOf('DU-06'))[0]!.handling).toBe('Comparison.xlsx: First row used; Reference.xlsx: Last row used');
    expect(duplicateLines(mixed, named)[0]!.handling).toBe('Q3 Trades: First row used; Ledger: Last row used');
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

  it('describes what the Exceptions section lists (decisions F17, F29)', () => {
    const main = exceptionsDescription(results('Main'), labelsOf('Main'));
    expect(main).toEqual({
      summary: 'Keys found only in Reference.xlsx',
      intro: [
        { text: 'These keys are in ', strong: false },
        { text: 'Reference.xlsx · Main', strong: true },
        { text: ' but not in ', strong: false },
        { text: 'Comparison.xlsx · Main', strong: true },
        { text: '. The Results grid does not show them, because there is no row to compare them with.', strong: false },
      ],
      guide: [
        { term: 'Source Row', text: 'The row number of the key in Reference.xlsx.' },
        { term: 'Other columns', text: 'The values in Reference.xlsx for the compared columns.' },
      ],
      emptyText: 'No keys are only in Reference.xlsx.',
    });
    const aggregated = exceptionsDescription(results('UI-12-reference-aggregated'), named);
    expect(aggregated.summary).toBe('Keys found only in Ledger');
    expect(aggregated.guide).toEqual([
      { term: 'Source Row', text: 'The rows in Ledger that have this key.' },
      { term: 'Other columns', text: 'The aggregated values in Ledger for the compared columns.' },
    ]);
    expect(aggregated.emptyText).toBe('No keys are only in Ledger.');
  });

  it('RS-06 data issues, filterable by type and side', () => {
    const lines = dataIssueLines(results('EX-08'), labelsOf('EX-08'));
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
    expect([...new Set(lines.map((line) => `${line.side}=${line.sideLabel}`))].sort()).toEqual(['Comparison=Comparison.xlsx', 'Reference=Reference.xlsx']);
    expect(dataIssueSideOptions(named)).toEqual([
      { value: 'Comparison', label: 'Q3 Trades' },
      { value: 'Reference', label: 'Ledger' },
    ]);
  });
});

describe('side labels for every sideLabels assertion (LB-01 to LB-06, F26)', () => {
  const cases = expectedFiles.flatMap((file) =>
    (file.assertions ?? []).flatMap((assertion) => (assertion.type === 'sideLabels' ? [{ id: file.id, ...assertion }] : [])),
  );

  it('covers LB-01 to LB-06', () => {
    expect(cases.map((c) => c.id)).toEqual(['LB-01', 'LB-02', 'LB-03', 'LB-04', 'LB-05', 'LB-06']);
  });

  it.each(cases)('$id run $run', ({ run, comparison, reference }) => {
    expect(sideLabels(loadSetup(run))).toEqual({ comparison, reference });
  });

  it('LB-05 names the files NFC in the Exceptions description, as in the legend', () => {
    // The Setup names the file and sheets decomposed (NFD); the description shows them composed, like the legend.
    const { intro } = exceptionsDescription(results('LB-05'), labelsOf('LB-05'));
    expect(intro.map((part) => part.text).join('')).toBe(
      'These keys are in Soci\u00e9t\u00e9.xlsx · R\u00e9f\u00e9rence but not in Soci\u00e9t\u00e9.xlsx · Op\u00e9rations. The Results grid does not show them, because there is no row to compare them with.',
    );
  });

  it('LB-06 names the file now on the Comparison side in its key counts', () => {
    const model = summaryModel({ results: results('LB-06'), ranAt: 0 }, labelsOf('LB-06'));
    expect(model.keyCounts[1]!.label).toBe('Only in Reference.xlsx');
    expect(model.keyCounts[2]!.label).toBe('Only in Comparison.xlsx');
  });
});
