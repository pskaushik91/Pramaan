/** Driving the setup screen from tests, through its labels and roles as a user would. */
import path from 'node:path';
import { expect, type Locator, type Page } from '@playwright/test';
import type { Results, Setup } from '../../../src/engine';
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
  return { format: 'pramaan-setup', formatVersion: 1, ...setup };
}

/**
 * Save setup with a name, and the saved file's JSON: read back from the folder (live folder mode with write access),
 * or from the browser download (read-only folder mode, or write access denied).
 */
export async function saveSetupAs(page: Page, name: string, expectWhere: 'folder' | 'download'): Promise<unknown> {
  await page.getByRole('button', { name: 'Save setup', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Save setup' });
  await dialog.getByLabel('Setup name').fill(name);
  const fileName = `${name}.pramaan.json`;
  if (expectWhere === 'download') {
    const download = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe(fileName);
    await expect(page.getByTestId('setup-notice')).toHaveText(`Saved ${fileName} as a download.`);
    const { readFileSync } = await import('node:fs');
    return JSON.parse(readFileSync(await saved.path(), 'utf8'));
  }
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByTestId('setup-notice')).toHaveText(`Saved ${fileName} to the folder.`);
  return JSON.parse(
    await page.evaluate(async (file) => {
      const root = await navigator.storage.getDirectory();
      const dir = await root.getDirectoryHandle('test-data');
      return (await (await dir.getFileHandle(file)).getFile()).text();
    }, fileName),
  );
}
