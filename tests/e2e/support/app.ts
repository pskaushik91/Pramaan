/** Driving the setup screen from tests, through its labels and roles as a user would. */
import path from 'node:path';
import { expect, type Locator, type Page } from '@playwright/test';
import type { Results, Setup } from '../../../src/engine';
import { setupFileOf } from '../../../src/setup/setup-file';
import { TEST_DATA } from './folder';

/** A dropdown, by its label. */
export function combo(page: Page, label: string): Locator {
  return page.getByRole('combobox', { name: label, exact: true });
}

/** Opens a dropdown by its label and picks an option by its exact text. */
export async function pick(page: Page, label: string, option: string): Promise<void> {
  await combo(page, label).click();
  await page.getByRole('option', { name: option, exact: true }).first().click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
}

/** The value a dropdown shows. */
export async function shown(page: Page, label: string): Promise<string> {
  return combo(page, label).inputValue();
}

/** The options a dropdown offers, in order (it is opened and closed again). */
export async function options(page: Page, label: string): Promise<string[]> {
  await combo(page, label).click();
  const listbox = page.getByRole('listbox');
  await expect(listbox).toBeVisible();
  const texts = await listbox.getByRole('option').allTextContents();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  return texts;
}

export async function chooseFileAndSheet(page: Page, side: 'Comparison' | 'Reference', file: string, sheet: string): Promise<void> {
  await pick(page, `${side} file`, file);
  if ((await shown(page, `${side} sheet`)) !== sheet) await pick(page, `${side} sheet`, sheet);
}

export async function loadSaved(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: `Load ${name}`, exact: true }).click();
  await expect(page.getByTestId('setup-notice')).toContainText(`Loaded ${name}`);
}

/** Load setup with a setup file picked from disk: a test-data/setups/ Setup (C16), or any file path. */
export async function loadFromDisk(page: Page, run: string): Promise<void> {
  const file = run.includes('/') ? run : path.join(TEST_DATA, 'setups', `${run}.pramaan.json`);
  await page.getByTestId('setup-file-input').setInputFiles(file);
  await expect(page.getByTestId('setup-notice')).toContainText(`Loaded ${path.basename(file)}`);
}

export function keyCheck(page: Page): Locator {
  return page.getByTestId('key-check-text');
}

export async function keyCheckLines(page: Page): Promise<string[]> {
  return keyCheck(page).allTextContents();
}

export async function clickRun(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Run', exact: true }).click();
}

/** Clicks Run and waits for the results screen (no duplicate pop-up expected). */
export async function runToResults(page: Page): Promise<{ setup: Setup; results: Results }> {
  await clickRun(page);
  await expect(page.getByTestId('results-screen')).toBeVisible();
  return lastRun(page);
}

export async function lastRun(page: Page): Promise<{ setup: Setup; results: Results }> {
  const run = await page.evaluate(() => (window as unknown as { __PRAMAAN_E2E__: { lastRun?: unknown } }).__PRAMAAN_E2E__.lastRun);
  expect(run, 'a run has finished').toBeTruthy();
  return run as { setup: Setup; results: Results };
}

export async function runFailures(page: Page): Promise<string[]> {
  return page.getByTestId('run-failure').allTextContents();
}

export async function backToSetup(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Back to setup' }).click();
  await expect(page.getByTestId('results-screen')).toHaveCount(0);
}

/** A cell of a pair table: `table` is Key Pairs or Compare Pairs, `row` 1-based. */
export function pairLabel(table: 'Key Pairs' | 'Compare Pairs', row: number, column: 'Comparison header' | 'Reference header' | 'Aggregation function'): string {
  return `${table} row ${row} ${column}`;
}

/** Sets a side's aggregation through its segmented control. */
export async function setAggregation(page: Page, side: 'comparison' | 'reference', value: 'None' | 'Aggregate by key'): Promise<void> {
  await page.getByTestId(`aggregation-${side}`).getByText(value, { exact: true }).click();
}

/** The Setup on screen, as Save setup would write it: saved with a name and read back from the download or folder. */
export function setupFileFromSetup(setup: Setup) {
  return setupFileOf(setup);
}

/**
 * Save setup (decision F22: no name is asked; the folder keeps one setup file), and the saved file's JSON: read back
 * from the folder (live folder mode with write access), or from the browser download (read-only folder mode, or
 * write access denied). `fileName` is the file it is expected to write.
 */
export async function saveSetup(page: Page, expectWhere: 'folder' | 'download', fileName = 'Pramaan.pramaan.json'): Promise<unknown> {
  const button = page.getByRole('button', { name: 'Save setup', exact: true });
  if (expectWhere === 'download') {
    const download = page.waitForEvent('download');
    await button.click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe(fileName);
    await expect(page.getByTestId('save-setup-notice')).toContainText(`Saved ${fileName} to your Downloads folder, because Pramaan can't save into the folder`);
    const { readFileSync } = await import('node:fs');
    return JSON.parse(readFileSync(await saved.path(), 'utf8'));
  }
  await button.click();
  await expect(page.getByTestId('save-setup-notice')).toHaveText(`Saved ${fileName} to the folder test-data.`);
  return JSON.parse(
    await page.evaluate(async (file) => {
      const root = await navigator.storage.getDirectory();
      const dir = await root.getDirectoryHandle('test-data');
      return (await (await dir.getFileHandle(file)).getFile()).text();
    }, fileName),
  );
}

/** A table of the results screen as rendered: its column headers and, per row, each cell's text and background. */
export interface ScreenTable {
  headers: string[];
  /** `index` is the row's position in the table (AG Grid's `row-index`). */
  rows: { index: number; texts: string[]; backgrounds: string[] }[];
}

/**
 * Reads an AG Grid table (by its test id) from the DOM: headers and cells in column order (`aria-colindex`), rows in
 * row order (`row-index`), merging the pinned and the scrolling parts of each row. Every row of a short table is in
 * the DOM (it grows to fit its rows) and every column is rendered.
 */
export async function readTable(page: Page, testId: string): Promise<ScreenTable> {
  return page.getByTestId(testId).evaluate((root) => {
    const colIndex = (el: Element) => Number(el.getAttribute('aria-colindex'));
    const headerCells = [...root.querySelectorAll('.ag-header-row-column .ag-header-cell[aria-colindex]')].sort((a, b) => colIndex(a) - colIndex(b));
    const headers = headerCells.map((cell) => cell.querySelector('.ag-header-cell-text')?.textContent ?? '');
    const byRow = new Map<number, Element[]>();
    for (const rowEl of root.querySelectorAll('.ag-row[row-index]')) {
      const index = Number(rowEl.getAttribute('row-index'));
      byRow.set(index, [...(byRow.get(index) ?? []), ...rowEl.querySelectorAll('.ag-cell[aria-colindex]')]);
    }
    const rows = [...byRow.entries()]
      .sort(([a], [b]) => a - b)
      .map(([index, cells]) => {
        const ordered = cells.sort((a, b) => colIndex(a) - colIndex(b));
        return {
          index,
          texts: ordered.map((cell) => cell.textContent ?? ''),
          backgrounds: ordered.map((cell) => getComputedStyle(cell).backgroundColor),
        };
      });
    return { headers, rows };
  });
}

/** Waits until a table shows `count` rows, then reads it. */
export async function readTableWithRows(page: Page, testId: string, count: number): Promise<ScreenTable> {
  await expect.poll(async () => (await readTable(page, testId)).rows.length, { message: `${testId} rows` }).toBe(count);
  return readTable(page, testId);
}

/** The rows of a table as records keyed by column header. */
export function tableRecords(table: ScreenTable): Record<string, string>[] {
  return table.rows.map((row) => Object.fromEntries(table.headers.map((header, i) => [header, row.texts[i] ?? ''])));
}

/** The results grid as shown: waits until it shows as many rows as its row count says, then reads it. */
export async function readResultsGrid(page: Page): Promise<ScreenTable> {
  const count = page.getByTestId('grid-count');
  await expect(count).toHaveText(/^Showing [\d,]+ of [\d,]+ rows?$/);
  const shown = Number((await count.textContent())!.match(/^Showing ([\d,]+)/)![1]!.replace(/,/g, ''));
  return readTableWithRows(page, 'results-grid', shown);
}

/** The Key column of the results grid as shown. */
export async function gridKeys(page: Page): Promise<string[]> {
  return tableRecords(await readResultsGrid(page)).map((row) => row.Key!);
}

/** Opens a section of the results screen by its tab. */
export async function openResultsTab(page: Page, tab: 'Results grid' | 'Duplicates' | 'Exceptions' | 'Data issues'): Promise<void> {
  await page.getByRole('tab', { name: new RegExp(`^${tab}`) }).click();
}

/** A value of the Summary panel, by its group and label. */
export function summaryValue(page: Page, group: string, label: string): Locator {
  return page
    .getByTestId('summary-panel')
    .locator(`[data-testid=summary-line][data-group="${group}"][data-label="${label}"]`)
    .getByTestId('summary-value');
}

/**
 * Loads a run's Setup file from disk (`test-data/setups/<run>.pramaan.json`, or the file at the test-data root, C16),
 * clicks Run, clicks Proceed at the duplicate pop-up if one appears, and waits for the results screen.
 */
export async function runSetupToResults(page: Page, setupFile: string): Promise<{ setup: Setup; results: Results }> {
  await loadFromDisk(page, setupFile);
  await clickRun(page);
  const proceed = page.getByRole('dialog').getByRole('button', { name: 'Proceed' });
  const results = page.getByTestId('results-screen');
  await expect(results.or(proceed)).toBeVisible();
  if (await proceed.isVisible()) await proceed.click();
  await expect(results).toBeVisible();
  return lastRun(page);
}

/** Above this many rows a table scrolls in a fixed frame and AG Grid renders only the rows in view (Phase 4 E11). */
const GROWS_TO_FIT = 100;

/**
 * The whole results grid as shown, however long: a table that scrolls in its frame is read in steps, scrolling its
 * viewport from top to bottom and merging the rows rendered at each step.
 */
export async function readWholeResultsGrid(page: Page): Promise<ScreenTable> {
  const count = page.getByTestId('grid-count');
  await expect(count).toHaveText(/^Showing [\d,]+ of [\d,]+ rows?$/);
  const shown = Number((await count.textContent())!.match(/^Showing ([\d,]+)/)![1]!.replace(/,/g, ''));
  if (shown <= GROWS_TO_FIT) return readTableWithRows(page, 'results-grid', shown);
  const viewport = page.getByTestId('results-grid').locator('.ag-grid-viewport').first();
  await viewport.evaluate((el) => {
    el.scrollTop = 0;
  });
  const rows = new Map<number, ScreenTable['rows'][number]>();
  let headers: string[] = [];
  for (let step = 0; step < 10_000; step++) {
    await page.waitForTimeout(80);
    const part = await readTable(page, 'results-grid');
    headers = part.headers;
    for (const row of part.rows) if (row.texts.length === headers.length) rows.set(row.index, row);
    if (rows.size >= shown) break;
    const moved = await viewport.evaluate((el) => {
      const before = el.scrollTop;
      el.scrollTop = before + Math.max(1, Math.floor(el.clientHeight * 0.75));
      return el.scrollTop !== before;
    });
    if (!moved && step > 0) {
      await page.waitForTimeout(200);
      for (const row of (await readTable(page, 'results-grid')).rows) rows.set(row.index, row);
      break;
    }
  }
  expect(rows.size, 'rows read from the results grid').toBe(shown);
  return { headers, rows: [...rows.values()].sort((a, b) => a.index - b.index) };
}

/** A row filter's block in the Row filters section (F31): `n` is 1-based, per side. */
export function filterBlock(page: Page, side: 'comparison' | 'reference', n: number): Locator {
  return page.getByTestId(`filter-${side}-${n}`);
}

/** A row filter's effect line (design §7.1). */
export function filterEffect(page: Page, side: 'comparison' | 'reference', n: number): Locator {
  return page.getByTestId(`filter-effect-${side}-${n}`);
}

/** A side's total next to its heading in the Row filters section (design §7.2). */
export function filterTotal(page: Page, side: 'comparison' | 'reference'): Locator {
  return page.getByTestId(`filters-total-${side}`);
}

/** A row filter's value box (an input, whichever control the condition uses). */
export function filterValue(page: Page, side: 'comparison' | 'reference', n: number): Locator {
  const role = side === 'comparison' ? 'Comparison' : 'Reference';
  return filterBlock(page, side, n).locator(`input[aria-label="${role} filter ${n} value"]`);
}

/** The tags of a list filter's value box (In list, Not in list). */
export function filterPills(page: Page, side: 'comparison' | 'reference', n: number): Locator {
  return filterBlock(page, side, n).locator('.mantine-TagsInput-pill');
}

/** Pastes text into an input as the clipboard would, for example a column copied from Excel. */
export async function pasteInto(input: Locator, text: string): Promise<void> {
  await input.focus();
  await input.evaluate((el, pasted) => {
    const data = new DataTransfer();
    data.setData('text/plain', pasted);
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, text);
}
