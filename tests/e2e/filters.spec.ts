/**
 * The Row filters section of the setup screen (F31, SPEC §4.2a, design §8): RF-04, RF-09, RF-17, RF-18 and RF-19 on screen. Chromium
 * runs live folder mode, WebKit read-only folder mode.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './support/fixtures';
import { chooseFileAndSheet, combo, filterBlock, filterEffect, filterPills, filterTotal, filterValue, keyCheck, loadFromDisk, pasteInto, pick, runSetupToResults, summaryValue } from './support/app';
import { exportAsDownload, exportToFolder } from './support/export';
import { openWorkbook, sheetTable, cellShape, fillOf, sheetRecords } from '../export/read-export';
import { loadExpected } from '../engine/harness';

function liveKeyCheckLines(id: string): string[] {
  const assertion = loadExpected(id).assertions!.find((a) => a.type === 'liveKeyCheck' && a.run === id);
  if (!assertion || assertion.type !== 'liveKeyCheck') throw new Error(`no liveKeyCheck for ${id}`);
  return assertion.lines;
}

function filterLines(id: string, side: 'Comparison' | 'Reference'): { total: string; lines: string[] } {
  const assertion = loadExpected(id).assertions!.find((a) => a.type === 'filterLines' && a.run === id && a.side === side);
  if (!assertion || assertion.type !== 'filterLines') throw new Error(`no filterLines for ${id} ${side}`);
  return { total: assertion.total, lines: assertion.lines };
}

/** The live key check shows each of these lines (expected lines are a subset, as in keycheck.spec.ts). */
async function expectKeyCheckHas(page: Page, lines: string[]) {
  for (const line of lines) await expect(keyCheck(page).filter({ hasText: line })).toHaveCount(1);
}

/** Removes filter `n` of a side through its Remove button. */
async function removeFilter(page: Page, side: 'comparison' | 'reference', n: number) {
  await filterBlock(page, side, n).getByRole('button', { name: `Remove filter ${n}`, exact: true }).click();
}

test('F31 Row filters is step 3, between Files and sheets and Key Pairs, and starts empty', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  const panel = page.getByTestId('filters-panel');
  await expect(panel.getByTestId('section-step')).toHaveText('3');
  await expect(panel).toContainText('Optional');
  await expect(panel).toContainText(
    'Each side compares only the rows its filters keep. A filter can use any column of its sheet.',
  );
  // The sections in order, with the later steps moved down one.
  const steps = ['folder-panel', 'files-panel', 'filters-panel', 'key-pairs-panel', 'aggregation-panel', 'compare-pairs-panel', 'settings-panel', 'run-panel'];
  for (const [i, testId] of steps.entries()) await expect(page.getByTestId(testId).getByTestId('section-step')).toHaveText(String(i + 1));
  const sections = await page.locator('main section').evaluateAll((all) => all.map((el) => el.getAttribute('data-testid')));
  expect(sections.slice(0, steps.length)).toEqual(steps);

  // Before a sheet is chosen: no Add filter.
  for (const side of ['comparison', 'reference'] as const) {
    await expect(page.getByTestId(`filters-${side}`)).toContainText('Choose a sheet first.');
    await expect(page.getByTestId(`filter-add-${side}`)).toHaveCount(0);
  }
  await chooseFileAndSheet(page, 'Comparison', 'Comparison.xlsx', 'RF-04');
  await chooseFileAndSheet(page, 'Reference', 'Reference.xlsx', 'RF-04');
  await expect(page.getByTestId('filters-comparison')).toContainText('No filters. Every row of Comparison.xlsx is compared.');
  await expect(page.getByTestId('filters-reference')).toContainText('No filters. Every row of Reference.xlsx is compared.');
  await expect(filterTotal(page, 'comparison')).toHaveText('All 3 rows');
  await expect(filterTotal(page, 'reference')).toHaveText('All 4 rows');
  await expect(page.getByTestId('filter-add-comparison')).toBeVisible();
});

test('F31 RF-04 adding Desk Equal to FX-LDN on Comparison through the screen, with suggestions', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  // Ruling R2: the RF-04 Setup has this filter already; remove it, then add it back.
  await loadFromDisk(page, 'RF-04');
  await removeFilter(page, 'comparison', 1);
  await expect(page.getByTestId('filters-comparison')).toContainText('No filters. Every row of Comparison.xlsx is compared.');
  await expect(filterTotal(page, 'comparison')).toHaveText('All 3 rows');
  await expect(keyCheck(page)).toHaveText(['✓ Key is unique in both files (3 and 4 rows)']);

  await page.getByTestId('filter-add-comparison').click();
  // A new filter has no column and Equal to, and its Column has the focus.
  await expect(combo(page, 'Comparison filter 1 column')).toBeFocused();
  await expect(combo(page, 'Comparison filter 1 column')).toHaveValue('');
  await expect(combo(page, 'Comparison filter 1 condition')).toHaveValue('Equal to');
  await expect(filterEffect(page, 'comparison', 1)).toHaveText('Choose a column.');
  await pick(page, 'Comparison filter 1 column', 'Desk');
  await expect(filterEffect(page, 'comparison', 1)).toHaveText('Enter a value.');

  // Suggestions show each value with its row count; choosing one stores the value alone (RF-17 hand-off).
  const value = filterValue(page, 'comparison', 1);
  await value.click();
  await expect(page.getByRole('option', { name: 'FX-LDN · 2', exact: true })).toBeVisible();
  await expect(page.getByRole('option', { name: 'IR-LDN · 1', exact: true })).toBeVisible();
  await value.fill('FX');
  await expect(page.getByRole('option')).toHaveText(['FX-LDN · 2']);
  await page.getByRole('option', { name: 'FX-LDN · 2', exact: true }).click();
  await expect(value).toHaveValue('FX-LDN');

  await expect(filterEffect(page, 'comparison', 1)).toHaveText('✓ Keeps 2 of 3 rows.');
  await expect(filterTotal(page, 'comparison')).toHaveText('Keeps 2 of 3 rows');
  await expect(keyCheck(page)).toHaveText(liveKeyCheckLines('RF-04'));
  await expect(page.locator('[data-testid=key-check-line][data-kind=stranded]')).toHaveCount(1);
});

test('F31 RF-17 effect lines, totals, key check and Copy', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await loadFromDisk(page, 'RF-17');
  const comparison = filterLines('RF-17', 'Comparison');
  const reference = filterLines('RF-17', 'Reference');
  for (const [i, line] of comparison.lines.entries()) await expect(filterEffect(page, 'comparison', i + 1)).toHaveText(line);
  await expect(filterBlock(page, 'comparison', comparison.lines.length + 1)).toHaveCount(0);
  await expect(filterTotal(page, 'comparison')).toHaveText(comparison.total);
  await expect(filterTotal(page, 'reference')).toHaveText(reference.total);
  await expect(page.getByTestId('filters-reference')).toContainText('No filters. Every row of Reference.xlsx is compared.');
  await expectKeyCheckHas(page, liveKeyCheckLines('RF-17'));

  // Filter 3 (Is not null) has no value box.
  await expect(filterValue(page, 'comparison', 3)).toHaveCount(0);

  // Copy is disabled on filter 5 (Reference has no Type), and its tooltip says why (ruling R11).
  const copyType = filterBlock(page, 'comparison', 5).getByRole('button', { name: 'Reference.xlsx has no column named Type.', exact: true });
  await expect(copyType).toBeDisabled();
  await copyType.hover();
  await expect(page.getByRole('tooltip')).toHaveText('Reference.xlsx has no column named Type.');
  await copyType.click({ force: true });
  await expect(page.getByTestId('filters-reference')).toContainText('No filters.');
  // The RF-17 Reference sheet has only Trade ID and Notional, so Copy is disabled on the Desk filters too.
  await expect(filterBlock(page, 'comparison', 1).getByRole('button', { name: 'Reference.xlsx has no column named Desk.', exact: true })).toBeDisabled();
  // A filter without a column can't be copied either.
  await expect(filterBlock(page, 'comparison', 6).getByRole('button', { name: 'Choose a column first.', exact: true })).toBeDisabled();
});

test('F31 RF-09 In list: a pasted column gives one tag per line, and commas do not split', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await loadFromDisk(page, 'RF-09');
  await removeFilter(page, 'comparison', 1);
  await page.getByTestId('filter-add-comparison').click();
  await pick(page, 'Comparison filter 1 column', 'Desk');
  await pick(page, 'Comparison filter 1 condition', 'In list');
  const value = filterValue(page, 'comparison', 1);
  await pasteInto(value, 'FX-LDN\nEQ-TKY\n');
  await expect(filterPills(page, 'comparison', 1)).toHaveText(['FX-LDN', 'EQ-TKY']);
  const expected = filterLines('RF-09', 'Comparison');
  await expect(filterEffect(page, 'comparison', 1)).toHaveText(expected.lines[0]!);
  await expect(filterTotal(page, 'comparison')).toHaveText(expected.total);

  // A typed value with a comma is one tag.
  await value.fill('1,250.00');
  await value.press('Enter');
  await expect(filterPills(page, 'comparison', 1)).toHaveText(['FX-LDN', 'EQ-TKY', '1,250.00']);
});

test('F31 RF-09 Copy adds the filter to the other side', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await loadFromDisk(page, 'RF-09');
  await filterBlock(page, 'comparison', 1).getByRole('button', { name: 'Copy to Reference', exact: true }).click();
  await expect(filterBlock(page, 'reference', 2)).toBeVisible();
  await expect(combo(page, 'Reference filter 2 column')).toHaveValue('Desk');
  await expect(combo(page, 'Reference filter 2 condition')).toHaveValue('In list');
  await expect(filterPills(page, 'reference', 2)).toHaveText(['FX-LDN', 'EQ-TKY']);
  await expect(filterEffect(page, 'reference', 2)).toHaveText('⚠ 1 of 2 values is not in Desk: EQ-TKY. Keeps 2 of 4 rows.');
  // The Reference filters together: Not in list IR-NYC, CR-HKG and In list FX-LDN, EQ-TKY keep rows 2 and 5.
  await expect(filterTotal(page, 'reference')).toHaveText('Keeps 2 of 4 rows');
});

test('F31 the value box is hidden for the null conditions and kept for the others', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await loadFromDisk(page, 'RF-04');
  const value = filterValue(page, 'comparison', 1);
  await expect(value).toHaveValue('FX-LDN');
  await pick(page, 'Comparison filter 1 condition', 'Is null');
  await expect(value).toHaveCount(0);
  await expect(filterEffect(page, 'comparison', 1)).toHaveText('⚠ No row passes this filter. It removes all 3 rows.');
  await pick(page, 'Comparison filter 1 condition', 'Contains');
  await expect(value).toHaveValue('');
  await value.fill('LDN');
  await expect(filterEffect(page, 'comparison', 1)).toHaveText('ⓘ Removes no rows.');
  // The condition dropdown shows a hint for each condition.
  await combo(page, 'Comparison filter 1 condition').click();
  await expect(page.getByRole('option', { name: 'Is null', exact: true })).toContainText('the cell is empty');
  await expect(page.getByRole('option', { name: 'Contains', exact: true })).toContainText('the value as shown in the file contains this text');
  await page.keyboard.press('Escape');
});

test('F31 Swap moves the filters with their file', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await loadFromDisk(page, 'RF-09');
  const comparison = filterLines('RF-09', 'Comparison');
  const reference = filterLines('RF-09', 'Reference');
  await page.getByRole('button', { name: 'Swap', exact: true }).click();
  await expect(combo(page, 'Comparison filter 1 condition')).toHaveValue('Not in list');
  await expect(filterPills(page, 'comparison', 1)).toHaveText(['IR-NYC', 'CR-HKG']);
  await expect(filterEffect(page, 'comparison', 1)).toHaveText(reference.lines[0]!);
  await expect(filterTotal(page, 'comparison')).toHaveText(reference.total);
  await expect(combo(page, 'Reference filter 1 condition')).toHaveValue('In list');
  await expect(filterPills(page, 'reference', 1)).toHaveText(['FX-LDN', 'EQ-TKY']);
  await expect(filterEffect(page, 'reference', 1)).toHaveText(comparison.lines[0]!);
  await expect(filterTotal(page, 'reference')).toHaveText(comparison.total);
  await expect(page.getByTestId('filters-comparison').locator('[data-testid=side-tag]')).toHaveText('Reference.xlsx');
});

test('F31c RF-18 two Equal to filters on one column keep both values, with no warning', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await loadFromDisk(page, 'RF-18');
  const comparison = filterLines('RF-18', 'Comparison');
  for (const [i, line] of comparison.lines.entries()) await expect(filterEffect(page, 'comparison', i + 1)).toHaveText(line);
  await expect(filterTotal(page, 'comparison')).toHaveText(comparison.total);
  await expect(filterTotal(page, 'reference')).toHaveText(filterLines('RF-18', 'Reference').total);
  await expect(page.getByTestId('filters-comparison')).not.toContainText('⚠');
  await expect(keyCheck(page)).toHaveText(liveKeyCheckLines('RF-18'));

  // Removing the Deutsche Bank filter leaves Barclays (T1801) on FX-LDN; removing Barclays too leaves Counterparty with
  // only its exclude filter (Not equal to HSBC), so FX-LDN rows other than HSBC pass.
  await removeFilter(page, 'comparison', 2);
  await expect(filterTotal(page, 'comparison')).toHaveText('Keeps 1 of 6 rows');
  await removeFilter(page, 'comparison', 1);
  await expect(filterTotal(page, 'comparison')).toHaveText('Keeps 4 of 6 rows');
});

test('F31d RF-19 several values separated by semicolons: typed, chosen from suggestions, and in a list', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await loadFromDisk(page, 'RF-19');
  const comparison = filterLines('RF-19', 'Comparison');
  const reference = filterLines('RF-19', 'Reference');
  for (const [i, line] of comparison.lines.entries()) await expect(filterEffect(page, 'comparison', i + 1)).toHaveText(line);
  for (const [i, line] of reference.lines.entries()) await expect(filterEffect(page, 'reference', i + 1)).toHaveText(line);
  await expect(filterTotal(page, 'comparison')).toHaveText(comparison.total);
  await expect(filterTotal(page, 'reference')).toHaveText(reference.total);
  await expect(keyCheck(page)).toHaveText(liveKeyCheckLines('RF-19'));
  // The stored list value `HSBC; Citi` shows as the two values it holds.
  await expect(filterPills(page, 'reference', 1)).toHaveText(['HSBC', 'Citi']);

  // Typing two values into an Equal to box keeps rows with either.
  const value = filterValue(page, 'comparison', 1);
  await value.fill('Barclays; Deutsche Bank');
  await expect(filterEffect(page, 'comparison', 1)).toHaveText('✓ Keeps 3 of 5 rows.');
  await expect(filterTotal(page, 'comparison')).toHaveText('Keeps 2 of 5 rows');

  // The suggestions narrow on the value after the last semicolon, and choosing one replaces only that value.
  await value.click();
  await value.fill('Barclays; hs');
  await expect(page.getByRole('option')).toHaveText(['HSBC · 1']);
  await page.getByRole('option', { name: 'HSBC · 1', exact: true }).click();
  await expect(value).toHaveValue('Barclays; HSBC');
  await expect(filterEffect(page, 'comparison', 1)).toHaveText('✓ Keeps 3 of 5 rows.');
  await value.fill('Barclays;');
  await expect(page.getByRole('option')).toHaveCount(4);

  // Switching Equal to with several values to In list gives one tag per value, and back joins them (ruling M10).
  await value.fill('Barclays; Deutsche Bank');
  await pick(page, 'Comparison filter 1 condition', 'In list');
  await expect(filterPills(page, 'comparison', 1)).toHaveText(['Barclays', 'Deutsche Bank']);
  await expect(filterEffect(page, 'comparison', 1)).toHaveText('✓ Keeps 3 of 5 rows.');
  await pick(page, 'Comparison filter 1 condition', 'Equal to');
  await expect(filterValue(page, 'comparison', 1)).toHaveValue('Barclays; Deutsche Bank');

  // In an In list box, a semicolon makes a tag as it is typed; a comma does not.
  await pick(page, 'Comparison filter 2 condition', 'In list');
  const list = filterValue(page, 'comparison', 2);
  await expect(filterPills(page, 'comparison', 2)).toHaveText(['Smith, John']);
  await list.click();
  await list.pressSequentially('HSBC;');
  await expect(filterPills(page, 'comparison', 2)).toHaveText(['Smith, John', 'HSBC']);
  await expect(list).toHaveValue('');
  await pasteInto(list, 'Citi; Jones, Amy\nLloyds');
  await expect(filterPills(page, 'comparison', 2)).toHaveText(['Smith, John', 'HSBC', 'Citi', 'Jones, Amy', 'Lloyds']);
  // Every Trader is Smith, John or Jones, Amy, so the list removes no rows.
  await expect(filterEffect(page, 'comparison', 2)).toHaveText('⚠ 3 of 5 values are not in Trader: HSBC, Citi, Lloyds. Removes no rows.');
});

test('F31d the semicolon note shows under Equal to, Not equal to, In list and Not in list only', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await loadFromDisk(page, 'RF-04');
  const note = filterBlock(page, 'comparison', 1).getByTestId('filter-semicolon-note');
  for (const condition of ['Equal to', 'Not equal to', 'In list', 'Not in list']) {
    await pick(page, 'Comparison filter 1 condition', condition);
    await expect(note, condition).toHaveText('Separate several values with a semicolon (;).');
    await expect(note, condition).toBeVisible();
  }
  for (const condition of ['Contains', 'Does not contain', 'Is null', 'Is not null', 'Is null or empty', 'Is not null or empty']) {
    await pick(page, 'Comparison filter 1 condition', condition);
    await expect(note, condition).toHaveCount(0);
  }
});

test('F31 RF-04 results Summary and the export: the filtered-out row is marked and the filter is a run setting (RF-16)', async ({ page, folder, browserName }) => {
  await folder.fill();
  await folder.choose();
  await runSetupToResults(page, 'RF-04');

  // The Summary panel (SPEC §7.4).
  const side = (name: 'Comparison' | 'Reference') => page.locator(`[data-testid=summary-side][data-side=${name}]`);
  await expect(side('Comparison').getByTestId('summary-line')).toHaveText(['Source rows3', 'Removed by row filters1', 'Rows compared2', 'Duplicate keys0', 'Duplicate rows0', 'Hidden or filtered in Excel0']);
  await expect(side('Reference').getByTestId('summary-line')).toHaveText(['Source rows4', 'Removed by row filters0', 'Rows compared4', 'Duplicate keys0', 'Duplicate rows0', 'Hidden or filtered in Excel0']);
  await expect(summaryValue(page, 'keys', 'Only in Reference.xlsx')).toHaveText('2');
  const sub = page.locator('[data-testid=summary-line][data-sub=true]');
  await expect(sub).toHaveCount(1);
  await expect(sub).toHaveText('of which match rows the row filters removed from Comparison.xlsx1');
  await expect(page.getByTestId('summary-hidden-note')).toHaveText('Neither sheet has rows hidden or filtered in Excel. The row filters were then applied.');
  const filters = page.getByTestId('summary-filters');
  await expect(filters.getByTestId('summary-filter-table')).toHaveCount(1);
  await expect(filters.getByTestId('summary-filter')).toHaveText(['1Desk Equal to FX-LDN']);
  await expect(filters.locator('[data-testid=side-tag]')).toHaveText('Comparison.xlsx');

  // The export.
  const exported = browserName === 'chromium' ? await exportToFolder(page, folder) : await exportAsDownload(page);
  const workbook = await openWorkbook(exported.bytes);
  const annotated = sheetTable(workbook.getWorksheet('Annotated Comparison')!);
  expect(annotated.headers).toEqual(['Key', 'Key Status', 'Duplicate Note', 'Trade ID', 'Desk', 'Notional', 'Notional_Reference.xlsx', 'Notional_Match']);
  // Sheet row 3 is source row 3, which the row filter removed.
  const row3 = annotated.rows[3 - 2]!;
  expect(row3.map(cellShape)).toEqual([
    { type: 'text', text: 'T0402' },
    { type: 'text', text: 'Filtered out' },
    { type: 'empty' },
    { type: 'text', text: 'T0402' },
    { type: 'text', text: 'IR-LDN' },
    { type: 'number', number: 2, numFmt: 'General' },
    { type: 'empty' },
    { type: 'empty' },
  ]);
  expect(row3.map(fillOf)).toEqual(annotated.headers.map(() => null));
  const records = sheetRecords(workbook.getWorksheet('Summary')!);
  const value = (section: string, item: string) => records.find((record) => record.Section === section && record.Item === item)?.Value;
  expect(value('Row counts', 'Comparison.xlsx: Removed by row filters')).toBe('1');
  expect(value('Key counts', 'Only in Reference.xlsx, of which match rows the row filters removed from Comparison.xlsx')).toBe('1');
  expect(value('Run settings', 'Row filter 1: Comparison (Comparison.xlsx)')).toBe('Desk Equal to FX-LDN');
  expect(value('Note', 'Hidden and filtered rows')).toBe('Neither sheet has rows hidden or filtered in Excel. The row filters were then applied.');
});
