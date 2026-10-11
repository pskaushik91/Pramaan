/**
 * The results screens (SPEC §9.1–9.3): RS-01 to RS-07, AG-16 and IN-13, in Chromium (live folder mode) and WebKit
 * (read-only folder mode). Each test runs Setups through the app and reads what the screen renders.
 */
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, test } from './support/fixtures';
import {
  backToSetup,
  gridKeys,
  lastRun,
  openResultsTab,
  pick,
  readResultsGrid,
  readTable,
  readTableWithRows,
  runSetupToResults,
  summaryValue,
  tableRecords,
} from './support/app';
import { expectedGridTexts, expectedSummary, expectResults, setupPath } from './support/expect-results';

const RED = 'rgb(255, 199, 206)';
const AMBER = 'rgb(255, 235, 156)';

interface SetupJson {
  comparison: { file: string; sheet: string; aggregation: string; duplicateHandling: string };
  reference: { file: string; sheet: string; aggregation: string; duplicateHandling: string };
  keyPairs: { comparison: string; reference: string }[];
  comparePairs: { comparison: string; reference: string; function: string | null }[];
  threshold: number;
  ignoreSign: boolean;
}

const setupJson = (run: string): SetupJson => JSON.parse(readFileSync(setupPath(run), 'utf8')) as SetupJson;

const count = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** The Summary panel shows every count of the run's expected summary and every run setting of its Setup (SPEC §9.1). */
async function expectSummaryPanel(page: Page, run: string): Promise<void> {
  const summary = expectedSummary(run);
  const setup = setupJson(run);
  for (const [side, key] of [['Comparison', 'comparison'], ['Reference', 'reference']] as const) {
    const counts = summary[key];
    const aggregated = setup[key].aggregation === 'Aggregate by key';
    await expect(summaryValue(page, side, 'Source rows'), `${run} ${side} source rows`).toHaveText(count(counts.sourceRows));
    await expect(summaryValue(page, side, aggregated ? 'Groups compared' : 'Rows compared'), `${run} ${side} compared`).toHaveText(count(counts.comparedRows));
    await expect(summaryValue(page, side, 'Duplicate keys'), `${run} ${side} duplicate keys`).toHaveText(count(counts.duplicateKeys));
    await expect(summaryValue(page, side, 'Duplicate rows'), `${run} ${side} duplicate rows`).toHaveText(count(counts.duplicateRows));
  }
  await expect(summaryValue(page, 'keys', 'Found')).toHaveText(count(summary.found));
  await expect(summaryValue(page, 'keys', 'Only in Comparison')).toHaveText(count(summary.onlyInComparison));
  await expect(summaryValue(page, 'keys', 'Only in Reference')).toHaveText(count(summary.onlyInReference));
  await expect(summaryValue(page, 'keys', 'Keys Duplicate (excluded)')).toHaveText(count(summary.duplicateExcludedKeys));
  await expect(summaryValue(page, 'keys', 'Rows Duplicate (not used)')).toHaveText(count(summary.duplicateNotUsedRows));

  // Every compare column is listed, by its Comparison header, in Compare Pairs order.
  const panel = page.getByTestId('summary-panel');
  await expect(panel.locator('[data-group=mismatches]')).toHaveCount(Object.keys(summary.mismatchesByColumn).length);
  expect(await panel.locator('[data-group=mismatches]').evaluateAll((lines) => lines.map((line) => line.getAttribute('data-label')))).toEqual(
    Object.keys(summary.mismatchesByColumn),
  );
  for (const [column, mismatches] of Object.entries(summary.mismatchesByColumn)) {
    await expect(summaryValue(page, 'mismatches', column)).toHaveText(count(mismatches));
  }
  await expect(summaryValue(page, 'results', 'Keys where All Match is FALSE')).toHaveText(count(summary.allMatchFalse));

  const issueTypes = Object.entries(summary.dataIssuesByType);
  await expect(panel.locator('[data-group=data-issues]')).toHaveCount(issueTypes.length);
  for (const [type, issues] of issueTypes) await expect(summaryValue(page, 'data-issues', type)).toHaveText(count(issues as number));
  await expect(panel.getByTestId('summary-no-data-issues')).toHaveCount(issueTypes.length === 0 ? 1 : 0);

  await expect(panel.getByTestId('summary-hidden-note')).toContainText('All rows were included, whether hidden or filtered');

  // Run settings.
  const settings: [string, string][] = [
    ['Comparison file', setup.comparison.file],
    ['Comparison sheet', setup.comparison.sheet],
    ['Reference file', setup.reference.file],
    ['Reference sheet', setup.reference.sheet],
    ['Aggregation: Comparison', setup.comparison.aggregation],
    ['Aggregation: Reference', setup.reference.aggregation],
    ['Duplicate handling: Comparison', setup.comparison.duplicateHandling],
    ['Duplicate handling: Reference', setup.reference.duplicateHandling],
    ['Threshold', String(setup.threshold)],
    ['Ignore sign', setup.ignoreSign ? 'On' : 'Off'],
  ];
  for (const [label, value] of settings) await expect(summaryValue(page, 'settings', label), `${run} ${label}`).toHaveText(value);
  const pairRows = (testId: string) =>
    panel.getByTestId(testId).getByTestId('summary-pair').evaluateAll((trs) => trs.map((tr) => Array.from(tr.querySelectorAll('td'), (td) => td.textContent)));
  expect(await pairRows('summary-key-pairs')).toEqual(setup.keyPairs.map((pair, i) => [String(i + 1), pair.comparison, pair.reference]));
  const aggregating = setup.comparison.aggregation === 'Aggregate by key' || setup.reference.aggregation === 'Aggregate by key';
  expect(await pairRows('summary-compare-pairs')).toEqual(
    setup.comparePairs.map((pair, i) => [String(i + 1), pair.comparison, pair.reference, ...(aggregating ? [pair.function ?? ''] : [])]),
  );
}

test('RS-01 the Summary panel', async ({ page, folder }) => {
  await page.clock.setFixedTime(new Date(2027, 3, 1, 9, 30));
  await folder.fill();
  await folder.choose();
  expectResults(await runSetupToResults(page, setupPath('Main')), 'RS-01');
  await expectSummaryPanel(page, 'RS-01');
  // The Summary panel is at the top of the results screen.
  const top = await page.getByTestId('summary-panel').boundingBox();
  const grid = await page.getByTestId('results-grid').boundingBox();
  expect(top!.y).toBeLessThan(grid!.y);
  await expect(summaryValue(page, 'settings', 'Run at')).toHaveText('01/04/2027 09:30');
  await expect(page.getByTestId('summary-hidden-note')).toHaveText(
    'All rows were included, whether hidden or filtered. Neither sheet has hidden or filtered rows.',
  );

  for (const run of ['DU-06', 'DU-04', 'AG-01', 'EX-08', 'IN-13']) {
    await backToSetup(page);
    expectResults(await runSetupToResults(page, setupPath(run)), run);
    await expectSummaryPanel(page, run);
  }
  // AG-01's Compare Pair shows its function.
  await backToSetup(page);
  await runSetupToResults(page, setupPath('AG-01'));
  await expect(page.getByTestId('summary-compare-pairs').getByTestId('summary-pair')).toHaveText(['1NotionalNotionalSum']);
  await expect(summaryValue(page, 'Comparison', 'Groups compared')).toHaveText('3');
  await expect(summaryValue(page, 'Reference', 'Rows compared')).toHaveText('3');
});

test('IN-13 hidden and filtered rows are included; the Summary says so', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  expectResults(await runSetupToResults(page, setupPath('IN-13')), 'IN-13');
  await expect(summaryValue(page, 'Comparison', 'Source rows')).toHaveText('5');
  await expect(summaryValue(page, 'Comparison', 'Rows compared')).toHaveText('5');
  await expect(summaryValue(page, 'Reference', 'Source rows')).toHaveText('5');
  await expect(summaryValue(page, 'Reference', 'Rows compared')).toHaveText('5');
  await expect(summaryValue(page, 'keys', 'Found')).toHaveText('5');
  await expect(summaryValue(page, 'Comparison', 'Hidden or filtered rows')).toHaveText('2');
  await expect(summaryValue(page, 'Reference', 'Hidden or filtered rows')).toHaveText('1');
  await expect(page.getByTestId('summary-hidden-note')).toHaveText(
    'All rows were included, whether hidden or filtered (Comparison: 2, Reference: 1 hidden or filtered).',
  );
  // The hidden rows are in the grid like any other row.
  expect(await gridKeys(page)).toEqual(['T8101', 'T8102', 'T8103', 'T8104', 'T8105']);
});

test('RS-02 results grid columns, order and original values', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await runSetupToResults(page, setupPath('Main'));
  const table = await readResultsGrid(page);
  expect(table.headers).toEqual([
    'Key', 'Key Status', 'Duplicate Note', 'All Match',
    'Notional_Reference', 'Notional_Comparison', 'Notional_Match',
    'Trade Date_Reference', 'Trade Date_Comparison', 'Trade Date_Match',
    'Counterparty_Reference', 'Counterparty_Comparison', 'Counterparty_Match',
    'Rate_Reference', 'Rate_Comparison', 'Rate_Match',
  ]);
  const rows = tableRecords(table);
  expect(rows).toHaveLength(20);
  expect(rows[0]!.Key).toBe('T1001|FX-LDN');
  expect(rows[19]!.Key).toBe('T1020|FX-LDN');
  expect(rows.map((row) => row.Key)).not.toContain('T1015|IR-LDN');
  expect(rows.map((row) => row.Key)).not.toContain('T1021|FX-LDN');
  const byKey = (key: string) => rows.find((row) => row.Key === key)!;
  expect(byKey('T1001|FX-LDN')).toEqual({
    Key: 'T1001|FX-LDN', 'Key Status': 'Found', 'Duplicate Note': '', 'All Match': 'TRUE',
    Notional_Reference: '1,250,000.00', Notional_Comparison: '1,250,000.00', Notional_Match: 'TRUE',
    'Trade Date_Reference': '01/03/2027', 'Trade Date_Comparison': '01/03/2027', 'Trade Date_Match': 'TRUE',
    Counterparty_Reference: 'Barclays', Counterparty_Comparison: 'Barclays', Counterparty_Match: 'TRUE',
    Rate_Reference: '4.25%', Rate_Comparison: '4.25%', Rate_Match: 'TRUE',
  });
  expect(byKey('T1004|IR-LDN')).toMatchObject({ Notional_Reference: '2500000', Notional_Comparison: '2,500,000.00', Notional_Match: 'TRUE' });
  expect(byKey('T1003|IR-LDN')).toMatchObject({ Counterparty_Reference: 'DEUTSCHE BANK', Counterparty_Comparison: 'Deutsche Bank', Counterparty_Match: 'TRUE' });
  expect(byKey('T1005|IR-NYC')).toMatchObject({ Notional_Reference: '3,000,500.00', Notional_Comparison: '3,000,000.00', Notional_Match: 'FALSE', 'All Match': 'FALSE' });
  expect(byKey('T1011|FX-LDN')).toEqual({
    Key: 'T1011|FX-LDN', 'Key Status': 'Only in Comparison', 'Duplicate Note': '', 'All Match': 'Only in Comparison',
    Notional_Reference: '', Notional_Comparison: '1,250,000.00', Notional_Match: '',
    'Trade Date_Reference': '', 'Trade Date_Comparison': '12/03/2027', 'Trade Date_Match': '',
    Counterparty_Reference: '', Counterparty_Comparison: 'Goldman Sachs', Counterparty_Match: '',
    Rate_Reference: '', Rate_Comparison: '4.25%', Rate_Match: '',
  });
  expect(rows).toEqual(expectedGridTexts('RS-02').rows);

  // On an aggregated side the grid shows the aggregated result.
  await backToSetup(page);
  await runSetupToResults(page, setupPath('AG-01'));
  const aggregated = await readResultsGrid(page);
  expect(aggregated.headers).toEqual(['Key', 'Key Status', 'Duplicate Note', 'All Match', 'Notional_Reference', 'Notional_Comparison', 'Notional_Match']);
  expect(tableRecords(aggregated).map((row) => [row.Key, row.Notional_Reference, row.Notional_Comparison, row.Notional_Match])).toEqual([
    ['T0101', expect.any(String), '1000000', 'TRUE'],
    ['T0102', expect.any(String), '400000', 'TRUE'],
    ['T0103', '600000', '500000', 'FALSE'],
  ]);
});

test('RS-03 highlighting', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await runSetupToResults(page, setupPath('Main'));
  const table = await readResultsGrid(page);
  const red: string[] = [];
  const amber: string[] = [];
  for (const row of table.rows) {
    row.texts.forEach((text, i) => {
      const cell = `${row.texts[0]} ${table.headers[i]}`;
      const background = row.backgrounds[i];
      if (background === RED) red.push(cell);
      if (background === AMBER) amber.push(cell);
      // A FALSE cell is light red, a cell showing Only in Comparison light amber, and no other cell is either.
      if (text === 'FALSE') expect(background, cell).toBe(RED);
      else if (text === 'Only in Comparison') expect(background, cell).toBe(AMBER);
      else expect([RED, AMBER], cell).not.toContain(background);
    });
  }
  expect(red.sort()).toEqual(
    [
      'T1005|IR-NYC Notional_Match', 'T1005|IR-NYC All Match',
      'T1008|CR-LDN Trade Date_Match', 'T1008|CR-LDN All Match',
      'T1010|EQ-HKG Counterparty_Match', 'T1010|EQ-HKG All Match',
      'T1012|FX-LDN Rate_Match', 'T1012|FX-LDN All Match',
      'T1014|IR-NYC Notional_Match', 'T1014|IR-NYC Rate_Match', 'T1014|IR-NYC All Match',
    ].sort(),
  );
  expect(amber.sort()).toEqual(['T1011|FX-LDN Key Status', 'T1011|FX-LDN All Match', 'T1015|IR-NYC Key Status', 'T1015|IR-NYC All Match'].sort());
});

test('RS-04 filters', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await runSetupToResults(page, setupPath('Main'));
  const all = expectedGridTexts('RS-04').rows.map((row) => row.Key);
  expect(await gridKeys(page)).toEqual(all);

  await pick(page, 'Show', 'All Match = FALSE');
  expect(await gridKeys(page)).toEqual(['T1005|IR-NYC', 'T1008|CR-LDN', 'T1010|EQ-HKG', 'T1012|FX-LDN', 'T1014|IR-NYC']);
  await expect(page.getByTestId('grid-count')).toHaveText('Showing 5 of 20 rows');
  await pick(page, 'Show', 'Only in Comparison');
  expect(await gridKeys(page)).toEqual(['T1011|FX-LDN', 'T1015|IR-NYC']);
  const mismatches: [string, string[]][] = [
    ['Notional', ['T1005|IR-NYC', 'T1014|IR-NYC']],
    ['Trade Date', ['T1008|CR-LDN']],
    ['Counterparty', ['T1010|EQ-HKG']],
    ['Rate', ['T1012|FX-LDN', 'T1014|IR-NYC']],
  ];
  for (const [column, keys] of mismatches) {
    await pick(page, 'Show', `Mismatches in ${column}`);
    expect(await gridKeys(page), column).toEqual(keys);
  }
  await pick(page, 'Show', 'All rows');
  expect(await gridKeys(page)).toEqual(all);

  const search = page.getByRole('textbox', { name: 'Search Key' });
  await search.fill('T101');
  expect(await gridKeys(page)).toEqual([
    'T1010|EQ-HKG', 'T1011|FX-LDN', 'T1012|FX-LDN', 'T1013|IR-LDN', 'T1014|IR-NYC',
    'T1015|IR-NYC', 'T1016|CR-LDN', 'T1017|CR-LDN', 'T1018|EQ-HKG', 'T1019|EQ-HKG',
  ]);
  await search.fill('T1021');
  expect(await gridKeys(page)).toEqual([]);
  await expect(page.getByTestId('results-grid')).toContainText('No rows match the filter.');
  await search.fill('');
  expect(await gridKeys(page)).toEqual(all);

  // Clear filters resets both.
  await pick(page, 'Show', 'All Match = FALSE');
  await search.fill('T1014');
  expect(await gridKeys(page)).toEqual(['T1014|IR-NYC']);
  await page.getByRole('button', { name: 'Clear filters' }).click();
  expect(await gridKeys(page)).toEqual(all);
  await expect(search).toHaveValue('');
});

test('RS-05 Duplicate Note', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  const notes = async () => tableRecords(await readResultsGrid(page)).map((row) => [row.Key, row['Duplicate Note'], row.Notional_Reference, row.Notional_Comparison, row.Notional_Match]);

  await runSetupToResults(page, setupPath('RS-05'));
  expect(await notes()).toEqual([
    ['T8601', '', expect.any(String), expect.any(String), expect.any(String)],
    ['T8602', 'Comparison: first of 3 rows used', '3000000', '2000000', 'FALSE'],
    ['T8603', 'Reference: first of 2 rows used', '500000', expect.any(String), 'TRUE'],
    ['T8604', 'Comparison: first of 2 rows used; Reference: first of 2 rows used', '750000', '750000', 'TRUE'],
  ]);

  await backToSetup(page);
  await runSetupToResults(page, setupPath('DU-07'));
  expect(await notes()).toEqual([
    ['T8701', '', expect.any(String), expect.any(String), expect.any(String)],
    ['T8702', 'Comparison: last of 3 rows used', '3000000', '3000000', 'TRUE'],
    ['T8703', 'Reference: last of 2 rows used', '450000', '500000', 'FALSE'],
    ['T8704', 'Comparison: last of 2 rows used; Reference: last of 2 rows used', '800000', '800000', 'TRUE'],
  ]);

  await backToSetup(page);
  await runSetupToResults(page, setupPath('DU-08'));
  const du08 = (await notes()).map(([key, note]) => [key, note]);
  expect(du08).toContainEqual(['T8801', '']);
  expect(du08).toContainEqual(['T8803', 'Comparison: first of 2 rows used']);
  expect(du08.map(([key]) => key)).not.toContain('T8802');
});

test('RS-06 Duplicates, Exceptions and Data issues sections', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  const duplicates = async (rows: number) => {
    await openResultsTab(page, 'Duplicates');
    return tableRecords(await readTableWithRows(page, 'duplicates-table', rows));
  };
  const exceptions = async (rows: number) => {
    await openResultsTab(page, 'Exceptions');
    return tableRecords(await readTableWithRows(page, 'exceptions-table', rows));
  };
  const issues = async (rows: number) => tableRecords(await readTableWithRows(page, 'data-issues-table', rows));
  const sortByKey = <T extends Record<string, string>>(rows: T[]) => [...rows].sort((a, b) => (a.Key! < b.Key! ? -1 : 1));
  const dup = (Key: string, repeats: string, c: string, r: string, handling: string) => ({
    Key, 'Repeats in': repeats, 'Comparison rows': c, 'Reference rows': r, 'Handling Applied': handling,
  });

  // Duplicates.
  await runSetupToResults(page, setupPath('DU-06'));
  expect(sortByKey(await duplicates(3))).toEqual([
    dup('T8602', 'Comparison', '3', '1', 'First row used'),
    dup('T8603', 'Reference', '1', '2', 'First row used'),
    dup('T8604', 'Comparison and Reference', '2', '2', 'First row used'),
  ]);
  await backToSetup(page);
  await runSetupToResults(page, setupPath('DU-08'));
  expect(sortByKey(await duplicates(2))).toEqual([
    dup('T8802', 'Comparison and Reference', '2', '2', 'Excluded'),
    dup('T8803', 'Comparison', '2', '1', 'First row used'),
  ]);
  await backToSetup(page);
  await runSetupToResults(page, setupPath('DU-04'));
  expect(sortByKey(await duplicates(2))).toEqual([dup('T8402', 'Comparison', '2', '1', 'Excluded'), dup('T8405', 'Comparison', '2', '0', 'Excluded')]);
  // Each key links to the Duplicate Review screen (RS-07).
  await expect(page.getByTestId('duplicates-table').getByRole('button', { name: 'T8402', exact: true })).toBeVisible();
  // Exceptions of DU-04: the duplicate T8402 is not an exception.
  expect(await exceptions(1)).toEqual([{ Key: 'T8404', 'Source Row': '4', Notional: '750000', Counterparty: 'Nomura' }]);

  await backToSetup(page);
  await runSetupToResults(page, setupPath('Main'));
  expect(await exceptions(2)).toEqual([
    { Key: 'T1015|IR-LDN', 'Source Row': '15', Notional: '1,800,000.00', 'Trade Date': '17/03/2027', Counterparty: 'JPMorgan', Rate: '4.75%' },
    { Key: 'T1021|FX-LDN', 'Source Row': '21', Notional: '2,000,000.00', 'Trade Date': '25/03/2027', Counterparty: 'Goldman Sachs', Rate: '4.25%' },
  ]);

  // Run RS-06 (the EX-08 Setup): no duplicates, one exception, three data issues.
  await backToSetup(page);
  await runSetupToResults(page, setupPath('RS-06'));
  await openResultsTab(page, 'Duplicates');
  await expect(page.getByTestId('duplicates-table')).toContainText('No duplicate keys.');
  expect(await duplicates(0)).toEqual([]);
  expect(await exceptions(1)).toEqual([{ Key: 'E0805|', 'Source Row': '5', Notional: '#DIV/0!', Counterparty: 'BNP Paribas' }]);

  await openResultsTab(page, 'Data issues');
  const issue = (Side: string, row: string, Column: string, value: string, type: string) => ({
    Side, 'Source Row': row, Column, 'Original Value': value, 'Issue Type': type,
  });
  const comparisonError = issue('Comparison', '5', 'Counterparty', '#N/A', 'Excel error value');
  const referenceBlank = issue('Reference', '5', 'Book', '', 'Partly blank key');
  const referenceError = issue('Reference', '5', 'Notional', '#DIV/0!', 'Excel error value');
  const sortIssues = (rows: Record<string, string>[]) => [...rows].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  expect(sortIssues(await issues(3))).toEqual(sortIssues([comparisonError, referenceBlank, referenceError]));
  await pick(page, 'Issue type', 'Excel error value (2)');
  expect(sortIssues(await issues(2))).toEqual(sortIssues([comparisonError, referenceError]));
  await pick(page, 'Issue type', 'Partly blank key (1)');
  expect(await issues(1)).toEqual([referenceBlank]);
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await pick(page, 'Side', 'Comparison');
  expect(await issues(1)).toEqual([comparisonError]);
  await pick(page, 'Side', 'Reference');
  expect(sortIssues(await issues(2))).toEqual(sortIssues([referenceBlank, referenceError]));
  await page.getByRole('button', { name: 'Clear filters' }).click();
  expect(await issues(3)).toHaveLength(3);

  // Run BL-06: three Excel error value issues.
  await backToSetup(page);
  await runSetupToResults(page, setupPath('BL-06'));
  await openResultsTab(page, 'Data issues');
  expect((await issues(3)).every((row) => row['Issue Type'] === 'Excel error value')).toBe(true);
  await pick(page, 'Side', 'Comparison');
  expect((await issues(2)).map((row) => [row['Source Row'], row['Original Value']]).sort()).toEqual([['2', '#N/A'], ['3', '#N/A']]);
  await pick(page, 'Side', 'Reference');
  expect((await issues(1)).map((row) => [row['Source Row'], row['Original Value']])).toEqual([['2', '#REF!']]);
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await pick(page, 'Issue type', 'Partly blank key (0)');
  expect(await issues(0)).toEqual([]);
  await expect(page.getByTestId('data-issues-table')).toContainText('No data issues match the filter.');
});

test('RS-07 Duplicate Review opened from the Duplicates section', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  const run = await runSetupToResults(page, setupPath('RS-07'));
  expectResults(run, 'DU-12');
  await openResultsTab(page, 'Duplicates');
  const rows = tableRecords(await readTableWithRows(page, 'duplicates-table', 2));
  expect(rows).toContainEqual({ Key: 'T9201', 'Repeats in': 'Comparison and Reference', 'Comparison rows': '2', 'Reference rows': '2', 'Handling Applied': 'Excluded' });
  expect(rows).toContainEqual({ Key: 'T9203', 'Repeats in': 'Comparison', 'Comparison rows': '2', 'Reference rows': '1', 'Handling Applied': 'Excluded' });

  const review = page.getByRole('dialog', { name: 'Duplicate Review' });
  await page.getByTestId('duplicates-table').getByRole('button', { name: 'T9203', exact: true }).click();
  await expect(review).toBeVisible();
  await expect(review.locator('[data-testid=review-key][data-active]')).toHaveText('T9203 — Comparison: 2, Reference: 1');
  await expect(review.getByTestId('review-row').locator('td:first-child')).toHaveText(['Comparison row 5', 'Comparison row 6', 'Reference row 5']);
  await expect(review.getByTestId('review-same')).toHaveText(
    'Same in every row: Trade ID, Notional / Notional Amt, Quantity, Counterparty, Book, Trader, Region, Status',
  );
  await expect(review.getByTestId('review-differing-column')).toHaveCount(0);
  // Read-only: no inputs.
  await expect(review.locator('input, select, textarea')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(review).toHaveCount(0);

  await page.getByTestId('duplicates-table').getByRole('button', { name: 'T9201', exact: true }).click();
  await expect(review).toBeVisible();
  await expect(review.locator('[data-testid=review-key][data-active]')).toHaveText('T9201 — Comparison: 2, Reference: 2');
  await expect(review.getByTestId('review-same')).toHaveText('Same in every row: Trade ID, Quantity, Counterparty, Book, Region');
  await expect(review.getByTestId('review-differing-column')).toHaveText(['Notional / Notional Amt', 'Trader', 'Status']);
  const stacked = await review.getByTestId('review-row').evaluateAll((trs) => trs.map((tr) => Array.from(tr.querySelectorAll('td'), (td) => td.textContent)));
  expect(stacked).toEqual([
    ['Comparison row 2', '1,000,000.00', 'A. Shah', ''],
    ['Comparison row 3', '1,250,000.00', 'R. Iyer', ''],
    ['Reference row 2', '1,000,000.00', '', 'Live'],
    ['Reference row 3', '1000000', '', 'Amended'],
  ]);
  await page.keyboard.press('Escape');
  await expect(review).toHaveCount(0);

  // Closing returns to the results screen, unchanged.
  await expect(page.getByTestId('results-screen')).toBeVisible();
  expect(tableRecords(await readTableWithRows(page, 'duplicates-table', 2))).toEqual(rows);
});

test('AG-16 drill-down from an aggregated row', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await runSetupToResults(page, setupPath('AG-16'));
  const row = tableRecords(await readResultsGrid(page)).find((r) => r.Key === 'T0703')!;
  expect([row.Notional_Reference, row.Notional_Comparison, row.Notional_Match]).toEqual(['550000', '600000', 'FALSE']);

  const drill = page.getByTestId('drill-down');
  const sideRows = (side: string) =>
    drill
      .locator(`[data-testid=drill-down-side][data-side=${side}] [data-testid=drill-down-row]`)
      .evaluateAll((trs) => trs.map((tr) => [tr.querySelector('[data-testid=drill-down-row-number]')!.textContent, tr.querySelector('[data-testid=drill-down-value]')!.textContent]));
  const result = (side: string) => drill.locator(`[data-testid=drill-down-side][data-side=${side}]`).getByTestId('drill-down-result-value');

  await page.getByTestId('results-grid').getByRole('gridcell', { name: 'T0703', exact: true }).click();
  await expect(drill).toBeVisible();
  await expect(drill).toHaveAttribute('data-key', 'T0703');
  expect(await sideRows('Comparison')).toEqual([['5', '300000'], ['6', '200000'], ['7', '100000']]);
  await expect(result('Comparison')).toHaveText('600000');
  expect(await sideRows('Reference')).toEqual([['4', '300000'], ['6', '250000']]);
  await expect(result('Reference')).toHaveText('550000');
  await page.keyboard.press('Escape');
  await expect(drill).toHaveCount(0);

  // Only the Comparison side aggregated: the Reference side shows its single source row.
  await backToSetup(page);
  await runSetupToResults(page, setupPath('AG-06'));
  await page.getByTestId('results-grid').getByRole('gridcell', { name: 'T0602', exact: true }).click();
  await expect(drill).toHaveAttribute('data-key', 'T0602');
  expect(await sideRows('Comparison')).toEqual([['3', '600000'], ['4', '400000']]);
  await expect(result('Comparison')).toHaveText('1000000');
  expect(await sideRows('Reference')).toEqual([['3', '1000000']]);
  await expect(result('Reference')).toHaveCount(0);
});

test('the drill-down opens from any cell of a row, every time, when no side is aggregated (decision F16)', async ({ page, folder }) => {
  await folder.fill({ only: ['Comparison.xlsx', 'Reference.xlsx'] });
  await folder.choose();
  await runSetupToResults(page, setupPath('Main'));
  const grid = page.getByTestId('results-grid');
  const drill = page.getByTestId('drill-down');
  const row = (key: string) => grid.locator(`.ag-row[row-id="${key}"]`);
  const cell = (key: string, column: string) => row(key).locator(`.ag-cell[col-id="${column}"]`);
  const close = async () => {
    await page.keyboard.press('Escape');
    await expect(drill).toHaveCount(0);
  };
  const t1005 = (await lastRun(page)).results.grid.find((line) => line.key === 'T1005|IR-NYC')!.compositeKey;
  const t1001 = (await lastRun(page)).results.grid.find((line) => line.key === 'T1001|FX-LDN')!.compositeKey;
  // The same row from each kind of cell, twice over: the pinned Key, the FALSE All Match, a value and a Match cell.
  for (let round = 0; round < 2; round++) {
    for (const column of ['Key', 'All Match', 'Notional_Reference', 'Notional_Match', 'Rate_Comparison']) {
      await cell(t1005, column).click();
      await expect(drill, `click on ${column}`).toHaveAttribute('data-key', 'T1005|IR-NYC');
      await close();
    }
  }
  // Another row, then the keyboard.
  await cell(t1001, 'Counterparty_Comparison').click();
  await expect(drill).toHaveAttribute('data-key', 'T1001|FX-LDN');
  const side = (name: string) => drill.locator(`[data-testid=drill-down-side][data-side=${name}] [data-testid=drill-down-row-number]`);
  await expect(side('Comparison')).toHaveText(['2']);
  await expect(side('Reference')).toHaveText(['2']);
  await close();
  await cell(t1005, 'Key').focus();
  await page.keyboard.press('Enter');
  await expect(drill).toHaveAttribute('data-key', 'T1005|IR-NYC');
});

test('the results screens make no requests to other origins', async ({ page, folder }) => {
  const origins = new Set<string>();
  page.on('request', (request) => origins.add(new URL(request.url()).origin));
  await folder.fill();
  await folder.choose();
  await runSetupToResults(page, setupPath('RS-07'));
  for (const tab of ['Duplicates', 'Exceptions', 'Data issues', 'Results grid'] as const) {
    await openResultsTab(page, tab);
    await readTable(page, tab === 'Results grid' ? 'results-grid' : tab === 'Duplicates' ? 'duplicates-table' : tab === 'Exceptions' ? 'exceptions-table' : 'data-issues-table');
  }
  const own = new URL(page.url()).origin;
  expect([...origins].filter((origin) => origin !== own && !origin.startsWith('blob:') && origin !== 'null')).toEqual([]);
});
