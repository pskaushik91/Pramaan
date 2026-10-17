/** Files, sheets, pairs, aggregation and Swap on the setup screen: UI-03 to UI-07, UI-09, UI-10, UI-12, UI-13. */
import { expect, test } from './support/fixtures';
import {
  chooseFileAndSheet,
  clickRun,
  combo,
  lastRun,
  keyCheckLines,
  loadFromDisk,
  loadSaved,
  options,
  pairLabel,
  pick,
  runToResults,
  saveSetup,
  setAggregation,
  shown,
  readResultsGrid,
} from './support/app';
import { expectedSetup, expectResults } from './support/expect-results';
import { loadExpected } from '../engine/harness';
import type { Page } from '@playwright/test';
import type { Setup } from '../../src/engine';
import { setupFileOf } from '../../src/setup/setup-file';

const where = (browserName: string) => (browserName === 'chromium' ? 'folder' : 'download');

/** The Setup the app ran, as a setup file's contents (format version 1 without row filters, F31 M5). */
const asSetupFile = (setup: Setup) => setupFileOf(setup);

async function rowValues(page: Page, table: 'Key Pairs' | 'Compare Pairs') {
  const count = await page.getByTestId(table === 'Key Pairs' ? 'keyPairs-row' : 'comparePairs-row').count();
  const rows: [string, string][] = [];
  for (let row = 1; row <= count; row++) {
    rows.push([await shown(page, pairLabel(table, row, 'Comparison header')), await shown(page, pairLabel(table, row, 'Reference header'))]);
  }
  return rows;
}

test('UI-03 sheet dropdowns show only the selected file\'s sheets', async ({ page, folder }) => {
  const in01 = loadExpected('IN-01').assertions!.find((a) => a.type === 'workbookSheets' && a.file === 'Comparison.xlsx');
  const comparisonSheets = in01 && in01.type === 'workbookSheets' ? in01.sheets : [];
  await folder.fill();
  await folder.choose();
  await pick(page, 'Comparison file', 'Comparison.xlsx');
  expect(await options(page, 'Comparison sheet')).toEqual(comparisonSheets);
  for (const [file, sheets] of [
    ['Dates 1904.xlsx', ['IN-15']],
    ['Comparison.csv', ['Comparison']],
    ['Société.xlsx', ['Opérations', 'Référence']],
    ['Large Comparison.xlsx', ['Trades']],
  ] as const) {
    await pick(page, 'Comparison file', file);
    expect(await options(page, 'Comparison sheet')).toEqual(sheets);
  }
  await pick(page, 'Reference file', 'Dates 1904.xlsx');
  expect(await options(page, 'Reference sheet')).toEqual(['IN-15']);
  await pick(page, 'Reference file', 'Société.xlsx');
  expect(await options(page, 'Reference sheet')).toEqual(['Opérations', 'Référence']);
  expect(await options(page, 'Comparison sheet')).toEqual(['Trades']);
});

test('UI-04 a selected CSV file is previewed as raw text', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await pick(page, 'Comparison file', 'Comparison.csv');
  const preview = page.getByTestId('csv-preview-comparison');
  const rows = preview.getByTestId('csv-preview-row');
  await expect(rows.first()).toBeVisible();
  const cells = await rows.evaluateAll((trs) => trs.map((tr) => Array.from(tr.querySelectorAll('td'), (td) => td.textContent)));
  expect(cells[0]).toEqual(['Trade ID', 'Book', 'Notional', 'Trade Date', 'Counterparty', 'Rate', 'Currency']);
  expect(cells[1]).toEqual(['T1001', 'FX-LDN', '1,250,000.00', '01/03/2027', 'Barclays', '4.25%', 'USD']);
  expect(cells.map((row) => row[0])).toEqual(expect.arrayContaining(['T1002', 'T1003', 'T1004']));
  expect(cells.map((row) => row[0])).not.toContain('T1006');
  expect(cells.every((row) => row.length === 7)).toBe(true);

  await pick(page, 'Comparison file', 'Semicolon.csv');
  const semicolon = await rows.evaluateAll((trs) => trs.map((tr) => Array.from(tr.querySelectorAll('td'), (td) => td.textContent)));
  expect(semicolon).toHaveLength(4);
  expect(semicolon.every((row) => row.length === 4)).toBe(true);
  expect(semicolon.flat()).toContain('1,250,000.00');
  expect(semicolon.map((row) => row[0])).toEqual(['Trade ID', 'T2001', 'T2002', 'T2003']);

  await pick(page, 'Comparison file', 'Windows-1252.csv');
  for (const text of ['Société Générale', 'Crédit Agricole', 'Zürich']) await expect(preview).toContainText(text);

  await loadFromDisk(page, 'UI-04');
  expectResults(await runToResults(page), 'UI-04');
});

test('UI-05 matching headers are auto-filled', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await chooseFileAndSheet(page, 'Comparison', 'Comparison.xlsx', 'UI-05');
  await chooseFileAndSheet(page, 'Reference', 'Reference.xlsx', 'UI-05');
  await pick(page, pairLabel('Key Pairs', 1, 'Comparison header'), 'Trade ID');
  expect(await shown(page, pairLabel('Key Pairs', 1, 'Reference header'))).toBe('TRADE ID');
  await pick(page, pairLabel('Compare Pairs', 1, 'Comparison header'), 'notional');
  expect(await shown(page, pairLabel('Compare Pairs', 1, 'Reference header'))).toBe('Notional ');
  await page.getByRole('button', { name: 'Add Compare Pair' }).click();
  await pick(page, pairLabel('Compare Pairs', 2, 'Comparison header'), 'Trade Date');
  expect(await shown(page, pairLabel('Compare Pairs', 2, 'Reference header'))).toBe('Trade Date');
  await page.getByRole('button', { name: 'Add Compare Pair' }).click();
  await pick(page, pairLabel('Compare Pairs', 3, 'Comparison header'), 'Book');
  expect(await shown(page, pairLabel('Compare Pairs', 3, 'Reference header'))).toBe('');
  await page.getByRole('button', { name: 'Remove Compare Pairs row 3' }).click();
  const run = await runToResults(page);
  expect(asSetupFile(run.setup)).toEqual(expectedSetup('UI-05'));
  expectResults(run, 'UI-05');
});

test('UI-06 headers with different names are paired by hand', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await chooseFileAndSheet(page, 'Comparison', 'Comparison.xlsx', 'Main');
  await chooseFileAndSheet(page, 'Reference', 'Reference.xlsx', 'Main');
  await pick(page, pairLabel('Key Pairs', 1, 'Comparison header'), 'Trade ID');
  await page.getByRole('button', { name: 'Add Key Pair' }).click();
  await pick(page, pairLabel('Key Pairs', 2, 'Comparison header'), 'Book');
  await pick(page, pairLabel('Compare Pairs', 1, 'Comparison header'), 'Notional');
  expect(await shown(page, pairLabel('Compare Pairs', 1, 'Reference header'))).toBe('');
  expect(await options(page, pairLabel('Compare Pairs', 1, 'Reference header'))).toEqual(['Trade ID', 'Book', 'Trade Date', 'Counterparty', 'Notional Amt', 'Rate', 'Currency']);
  await pick(page, pairLabel('Compare Pairs', 1, 'Reference header'), 'Notional Amt');
  for (const [row, header] of [[2, 'Trade Date'], [3, 'Counterparty'], [4, 'Rate']] as const) {
    await page.getByRole('button', { name: 'Add Compare Pair' }).click();
    await pick(page, pairLabel('Compare Pairs', row, 'Comparison header'), header);
    expect(await shown(page, pairLabel('Compare Pairs', row, 'Reference header'))).toBe(header);
  }
  // A filled header cell, opened again, still offers every header of its sheet.
  expect(await options(page, pairLabel('Key Pairs', 1, 'Comparison header'))).toEqual(['Trade ID', 'Book', 'Notional', 'Trade Date', 'Counterparty', 'Rate', 'Currency']);
  expect(await options(page, pairLabel('Compare Pairs', 1, 'Reference header'))).toEqual(['Trade ID', 'Book', 'Trade Date', 'Counterparty', 'Notional Amt', 'Rate', 'Currency']);
  const run = await runToResults(page);
  expect(asSetupFile(run.setup)).toEqual(expectedSetup('UI-06'));
  expectResults(run, 'UI-06');
});

/** Drags a pair row by its handle onto another row's position, moving the pointer gradually as a user would. */
async function drag(page: Page, from: string, to: string) {
  const handle = page.getByRole('button', { name: from });
  await handle.scrollIntoViewIfNeeded();
  const source = (await handle.boundingBox())!;
  const target = (await page.getByRole('button', { name: to }).boundingBox())!;
  const x = source.x + source.width / 2;
  const y = source.y + source.height / 2;
  const distance = target.y - source.y + (target.y < source.y ? -4 : 4);
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let step = 1; step <= 20; step++) {
    await page.mouse.move(x, y + (distance * step) / 20);
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
  await page.waitForTimeout(250);
}

test('UI-07 add, remove and reorder pairs: key parts follow the Key Pairs order', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await loadSaved(page, 'Main.pramaan.json');
  // By drag and drop
  await drag(page, 'Drag Key Pairs row 2', 'Drag Key Pairs row 1');
  expect(await rowValues(page, 'Key Pairs')).toEqual([['Book', 'Book'], ['Trade ID', 'Trade ID']]);
  // and with the move buttons
  await page.getByRole('button', { name: 'Move Key Pairs row 1 down' }).click();
  expect(await rowValues(page, 'Key Pairs')).toEqual([['Trade ID', 'Trade ID'], ['Book', 'Book']]);
  await page.getByRole('button', { name: 'Move Key Pairs row 2 up' }).click();
  expect(await rowValues(page, 'Key Pairs')).toEqual([['Book', 'Book'], ['Trade ID', 'Trade ID']]);

  await page.getByRole('button', { name: 'Remove Compare Pairs row 1' }).click(); // Notional
  await page.getByRole('button', { name: 'Add Compare Pair' }).click();
  await pick(page, pairLabel('Compare Pairs', 4, 'Comparison header'), 'Currency');
  expect(await shown(page, pairLabel('Compare Pairs', 4, 'Reference header'))).toBe('Currency');
  await drag(page, 'Drag Compare Pairs row 3', 'Drag Compare Pairs row 1'); // Rate to row 1
  // UI-07's Setup also has Counterparty above Trade Date (its listed steps alone give Rate, Trade Date, Counterparty).
  await page.getByRole('button', { name: 'Move Compare Pairs row 3 up' }).click();
  expect((await rowValues(page, 'Compare Pairs')).map(([comparison]) => comparison)).toEqual(['Rate', 'Counterparty', 'Trade Date', 'Currency']);

  const run = await runToResults(page);
  expect(asSetupFile(run.setup)).toEqual(expectedSetup('UI-07'));
  expectResults(run, 'UI-07');
  const keys = run.results.grid.map((row) => row.key);
  expect(keys).toEqual(expect.arrayContaining(['FX-LDN|T1001', 'FX-LDN|T1002', 'IR-LDN|T1003']));
  expect(keys.some((key) => key.startsWith('T1'))).toBe(false);
  expect(run.results.grid.filter((row) => row.keyStatus === 'Only in Comparison').map((row) => row.key)).toEqual(['FX-LDN|T1011', 'IR-NYC|T1015']);
  expect(run.results.exceptions.map((row) => row.key)).toEqual(['IR-LDN|T1015', 'FX-LDN|T1021']);
  expect((await readResultsGrid(page)).headers).toEqual([
    'Key', 'Key Status', 'Duplicate Note', 'All Match',
    'Rate_Reference.xlsx', 'Rate_Comparison.xlsx', 'Rate_Match',
    'Counterparty_Reference.xlsx', 'Counterparty_Comparison.xlsx', 'Counterparty_Match',
    'Trade Date_Reference.xlsx', 'Trade Date_Comparison.xlsx', 'Trade Date_Match',
    'Currency_Reference.xlsx', 'Currency_Comparison.xlsx', 'Currency_Match',
  ]);
});

test('UI-09 the same file and sheet on both sides gives a warning, not a failure', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await loadFromDisk(page, 'UI-09');
  const warning = page.getByTestId('same-sheet-warning');
  await expect(warning).toBeVisible();
  const run = await runToResults(page);
  expectResults(run, 'UI-09');
  await page.getByRole('button', { name: 'Back to setup' }).click();
  await pick(page, 'Reference file', 'Reference.xlsx');
  expect(await shown(page, 'Reference sheet')).toBe('Main');
  await expect(warning).toHaveCount(0);
  await pick(page, 'Reference file', 'Comparison.xlsx');
  await pick(page, 'Reference sheet', 'IN-17');
  await expect(warning).toHaveCount(0);
});

test('UI-10 Swap exchanges everything that belongs to a side', async ({ page, folder, browserName }) => {
  await folder.fill();
  await folder.choose();
  await loadFromDisk(page, 'UI-10');
  expect(await keyCheckLines(page)).toContain('Comparison.xlsx: 4 rows → 3 groups after aggregation');
  await page.getByRole('button', { name: 'Swap', exact: true }).click();
  expect(await shown(page, 'Comparison file')).toBe('Reference.xlsx');
  expect(await shown(page, 'Comparison sheet')).toBe('UI-10b');
  expect(await shown(page, 'Reference file')).toBe('Comparison.xlsx');
  expect(await shown(page, 'Reference sheet')).toBe('UI-10a');
  expect(await rowValues(page, 'Key Pairs')).toEqual([['TradeRef', 'Trade ID'], ['Portfolio', 'Book']]);
  expect(await rowValues(page, 'Compare Pairs')).toEqual([['Notional Amt', 'Notional'], ['Cpty Name', 'Counterparty']]);
  await expect(combo(page, 'Duplicate handling: Reference')).toBeDisabled();
  await expect(combo(page, 'Duplicate handling: Comparison')).toBeEnabled();
  await expect(combo(page, pairLabel('Compare Pairs', 1, 'Aggregation function'))).toBeEnabled();
  // The aggregated file is now on the Reference side; its line still names it (F26).
  expect(await keyCheckLines(page)).toContain('Comparison.xlsx: 4 rows → 3 groups after aggregation');
  expect(await saveSetup(page, where(browserName))).toEqual(expectedSetup('UI-10-swapped'));
  await page.getByRole('button', { name: 'Swap', exact: true }).click();
  expect(await saveSetup(page, where(browserName))).toEqual(expectedSetup('UI-10'));
});

test('UI-12 the aggregation function column is enabled only when a side is aggregated, defaulting to Sum', async ({ page, folder, browserName }) => {
  await folder.fill();
  await folder.choose();
  await loadFromDisk(page, 'UI-12');
  const fn = (row: number) => combo(page, pairLabel('Compare Pairs', row, 'Aggregation function'));
  for (const row of [1, 2]) {
    await expect(fn(row)).toBeDisabled();
    await expect(fn(row)).toHaveValue('');
  }
  await setAggregation(page, 'comparison', 'Aggregate by key');
  for (const row of [1, 2]) {
    await expect(fn(row)).toBeEnabled();
    await expect(fn(row)).toHaveValue('Sum');
  }
  expect(await saveSetup(page, where(browserName))).toEqual(expectedSetup('DU-09-aggregated'));
  await setAggregation(page, 'reference', 'Aggregate by key');
  for (const row of [1, 2]) await expect(fn(row)).toHaveValue('Sum');
  await setAggregation(page, 'comparison', 'None');
  for (const row of [1, 2]) {
    await expect(fn(row)).toBeEnabled();
    await expect(fn(row)).toHaveValue('Sum');
  }
  expect(await saveSetup(page, where(browserName))).toEqual(expectedSetup('UI-12-reference-aggregated'));
  await clickRun(page);
  await page.getByRole('button', { name: 'Proceed' }).click(); // the Comparison side has duplicate keys
  await expect(page.getByTestId('results-screen')).toBeVisible();
  expectResults(await lastRun(page), 'UI-12-reference-aggregated');
  await page.getByRole('button', { name: 'Back to setup' }).click();
  await setAggregation(page, 'reference', 'None');
  for (const row of [1, 2]) await expect(fn(row)).toBeDisabled();

  await loadFromDisk(page, 'UI-12');
  await setAggregation(page, 'reference', 'Aggregate by key');
  for (const row of [1, 2]) {
    await expect(fn(row)).toBeEnabled();
    await expect(fn(row)).toHaveValue('Sum');
  }
});

test('UI-13 duplicate handling is disabled on an aggregated side', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await loadFromDisk(page, 'UI-13');
  await expect(combo(page, 'Duplicate handling: Comparison')).toBeDisabled();
  await expect(combo(page, 'Duplicate handling: Comparison')).toHaveValue('First occurrence');
  await expect(combo(page, 'Duplicate handling: Reference')).toBeEnabled();
  await setAggregation(page, 'reference', 'Aggregate by key');
  await expect(combo(page, 'Duplicate handling: Reference')).toBeDisabled();
  await setAggregation(page, 'comparison', 'None');
  await expect(combo(page, 'Duplicate handling: Comparison')).toBeEnabled();
  await expect(combo(page, 'Duplicate handling: Comparison')).toHaveValue('First occurrence');

  await loadFromDisk(page, 'UI-13');
  const run = await runToResults(page); // no duplicate pop-up
  expectResults(run, 'UI-13');
  expect(run.results.grid.every((row) => row.duplicateNote === '')).toBe(true);
  expect(run.results.summary.duplicateNotUsedRows).toBe(0);
});
