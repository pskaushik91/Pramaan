/**
 * Saving and loading setups (SPEC §4.9, with decision F22: one setup per folder, found by content and offered when
 * the folder is chosen), and keeping the Setup when the folder changes (§4.1): UI-14, UI-15, UI-16, UI-22, UI-24, UI-25.
 */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Page } from '@playwright/test';
import type { Setup } from '../../src/engine';
import { setupFileOf } from '../../src/setup/setup-file';
import { expect, test } from './support/fixtures';
import {
  chooseFileAndSheet,
  combo,
  loadFromDisk,
  loadSaved,
  pairLabel,
  pick,
  runToResults,
  saveSetup,
  setAggregation,
  shown,
} from './support/app';
import { expectedSetup, expectResults, setupPath } from './support/expect-results';
import { TEST_DATA, type TestFolder } from './support/folder';

/** The Setup the app ran, as a setup file's contents (format version 1 without row filters, F31 M5). */
const asSetupFile = (setup: Setup) => setupFileOf(setup);

/** Builds the Setup of runs UI-14 and UI-24 on screen, from an empty setup screen. */
async function buildUi14(page: Page) {
  await chooseFileAndSheet(page, 'Comparison', 'Comparison.xlsx', 'Main');
  await chooseFileAndSheet(page, 'Reference', 'Reference.xlsx', 'Main');
  await pick(page, pairLabel('Key Pairs', 1, 'Comparison header'), 'Book');
  await page.getByRole('button', { name: 'Add Key Pair' }).click();
  await pick(page, pairLabel('Key Pairs', 2, 'Comparison header'), 'Trade ID');
  await pick(page, 'Duplicate handling: Comparison', 'Last occurrence');
  await pick(page, 'Duplicate handling: Reference', 'First occurrence');
  await setAggregation(page, 'reference', 'Aggregate by key');
  await expect(combo(page, 'Duplicate handling: Reference')).toBeDisabled();
  const compares: [string, string | null, string][] = [
    ['Rate', null, 'Avg'],
    ['Notional', 'Notional Amt', 'Sum'],
    ['Counterparty', null, 'Count'],
    ['Trade Date', null, 'Count'],
  ];
  for (const [i, [comparison, reference, fn]] of compares.entries()) {
    const row = i + 1;
    if (row > 1) await page.getByRole('button', { name: 'Add Compare Pair' }).click();
    await pick(page, pairLabel('Compare Pairs', row, 'Comparison header'), comparison);
    if (reference) await pick(page, pairLabel('Compare Pairs', row, 'Reference header'), reference);
    await pick(page, pairLabel('Compare Pairs', row, 'Aggregation function'), fn);
  }
  await page.getByLabel('Threshold').fill('0.01');
  await page.getByLabel('Ignore sign').check();
}

async function expectSourceFilesUnchanged(folder: TestFolder, names: string[]) {
  for (const name of names) expect((await folder.read(name)).equals(readFileSync(path.join(TEST_DATA, name))), `${name} unchanged`).toBe(true);
}

/** The Setup on screen, read by clicking Run (no pop-up expected) and going back to the setup screen. */
async function setupOnScreen(page: Page) {
  const run = await runToResults(page);
  await page.getByRole('button', { name: 'Back to setup' }).click();
  return asSetupFile(run.setup);
}

const savedSetups = (page: Page) => page.getByTestId('saved-setup').evaluateAll((elements) => elements.map((element) => element.getAttribute('data-name')!));

const offer = (page: Page) => page.getByRole('dialog', { name: 'Load a saved setup?' });

test('UI-14 Save setup, then Load setup: every choice restored; saving again overwrites without asking (F22)', async ({ page, folder, browserName }) => {
  await folder.fill();
  await folder.choose();
  await buildUi14(page);
  if (browserName === 'webkit') {
    // Read-only folder mode: the setup is a download, and loading it picked from disk restores every choice.
    const saved = await saveSetup(page, 'download');
    expect(saved).toEqual(expectedSetup('UI-14'));
    const file = path.join(mkdtempSync(path.join(os.tmpdir(), 'pramaan-download-')), 'Pramaan.pramaan.json');
    writeFileSync(file, `${JSON.stringify(saved, null, 2)}\n`);
    await page.reload();
    await folder.choose();
    await loadFromDisk(page, file);
    await expect(page.getByTestId('not-restored')).toHaveCount(0);
    expect(await setupOnScreen(page)).toEqual(expectedSetup('UI-14'));
    return;
  }
  const setupsBefore = (await folder.names()).filter((name) => name.endsWith('.json')).length;
  expect(await saveSetup(page, 'folder')).toEqual(expectedSetup('UI-14'));
  await page.reload();
  // The folder now holds four setups: the pop-up asks which to load, the one saved last first and chosen.
  await folder.choose('keep');
  await expect(offer(page)).toContainText('This folder has 4 saved setups. Choose the one to load.');
  await expect(offer(page).getByRole('radio').first()).toHaveAttribute('value', 'Pramaan.pramaan.json');
  await expect(offer(page).getByRole('radio', { name: 'Pramaan.pramaan.json' })).toBeChecked();
  await offer(page).getByRole('button', { name: 'Load setup' }).click();
  await expect(page.getByTestId('setup-notice')).toHaveText('Loaded Pramaan.pramaan.json.');
  await expect(page.locator('[data-testid=saved-setup][data-name="Pramaan.pramaan.json"]').getByTestId('setup-in-use')).toBeVisible();
  await expect(combo(page, 'Duplicate handling: Reference')).toBeDisabled();
  await expect(combo(page, 'Duplicate handling: Reference')).toHaveValue('First occurrence');
  expect(await setupOnScreen(page)).toEqual(expectedSetup('UI-14'));

  // Saving again overwrites the setup in use without asking, and adds no file.
  await page.getByLabel('Threshold').fill('0.02');
  expect(await saveSetup(page, 'folder')).toEqual({ ...(expectedSetup('UI-14') as object), threshold: 0.02 });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect((await folder.names()).filter((name) => name.endsWith('.json'))).toHaveLength(setupsBefore + 1);
  // Rescan doesn't offer the setup that was just saved.
  await folder.refresh('keep');
  await expect(page.getByTestId('folder-panel')).toHaveAttribute('data-setup-offer', 'false');
  await expectSourceFilesUnchanged(folder, ['Comparison.xlsx', 'Reference.xlsx']);
});

test.describe('F22 the load pop-up', () => {
  const mainSetup = () => readFileSync(setupPath('Main'));

  test('a folder with one saved setup offers it when chosen; Load setup restores it', async ({ page, folder }) => {
    await folder.fill({ only: ['Comparison.xlsx', 'Reference.xlsx'] });
    // Found by content: a numbered download (Safari adds -2, Chrome " (1)") is still the folder's setup.
    await folder.putBytes('Pramaan.pramaan-2.json', mainSetup());
    await folder.choose('keep');
    await expect(offer(page)).toContainText(/This folder has a saved setup, Pramaan\.pramaan-2\.json \(saved .+\)\. Do you want to load it\?/);
    await offer(page).getByRole('button', { name: 'Load setup' }).click();
    await expect(page.getByTestId('setup-notice')).toHaveText('Loaded Pramaan.pramaan-2.json.');
    expect(await setupOnScreen(page)).toEqual(expectedSetup('Main'));
    // Scanning the folder again doesn't ask about the same file again.
    await folder.refresh('keep');
    await expect(page.getByTestId('folder-panel')).toHaveAttribute('data-setup-offer', 'false');
    expect(await shown(page, 'Comparison sheet')).toBe('Main');
  });

  test('Not now leaves the setup screen as it was', async ({ page, folder }) => {
    await folder.fill({ only: ['Comparison.xlsx', 'Reference.xlsx'] });
    await folder.putBytes('Pramaan.pramaan.json', mainSetup());
    await folder.choose('keep');
    await offer(page).getByRole('button', { name: 'Not now' }).click();
    await expect(offer(page)).toHaveCount(0);
    expect(await shown(page, 'Comparison file')).toBe('');
    await expect(page.getByTestId('saved-setup')).toHaveCount(1);
  });

  test('a folder without a saved setup asks nothing; other JSON files are not setups', async ({ page, folder }) => {
    await folder.fill({ only: ['Comparison.xlsx', 'Reference.xlsx'] });
    await folder.putBytes('notes.json', Buffer.from('{"format": "something-else"}\n'));
    await folder.choose('keep');
    await expect(page.getByTestId('folder-panel')).toHaveAttribute('data-setup-offer', 'false');
    await expect(page.getByTestId('saved-setup')).toHaveCount(0);
    await expect(page.getByText('No saved setup in this folder.')).toBeVisible();
  });
});

test('UI-15 Load setup after a header was renamed: everything else restored, the message names the header', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  expect(await savedSetups(page)).toContain('UI-15 Renamed header.pramaan.json');
  await page.getByRole('button', { name: 'Load UI-15 Renamed header.pramaan.json' }).click();
  const items = page.getByTestId('not-restored').locator('li');
  await expect(items).toHaveCount(1);
  await expect(items).toContainText('Notional Amount');
  await expect(page.getByTestId('setup-notice')).not.toContainText(/Trade ID|Book|Trade Date|Counterparty|Rate|Comparison\.xlsx|Reference\.xlsx/);
  expect(await shown(page, pairLabel('Compare Pairs', 1, 'Comparison header'))).toBe('Notional');
  expect(await shown(page, pairLabel('Compare Pairs', 1, 'Reference header'))).toBe('');
  await pick(page, pairLabel('Compare Pairs', 1, 'Reference header'), 'Notional Amt');
  const run = await runToResults(page);
  expect(asSetupFile(run.setup)).toEqual(expectedSetup('Main'));
  expectResults(run, 'Main');
});

test.describe('UI-16 write access denied', () => {
  test.use({ denyWrite: true });
  test('Save setup is offered as a download; nothing is written to the folder', async ({ page, folder, browserName }) => {
    test.skip(browserName !== 'chromium', 'Live folder mode with write access denied (Chromium)');
    await folder.fill();
    await folder.choose();
    await loadSaved(page, 'Main.pramaan.json');
    const before = (await folder.names()).sort();
    expect(await saveSetup(page, 'download')).toEqual(expectedSetup('Main'));
    expect((await folder.names()).sort()).toEqual(before);
    await expectSourceFilesUnchanged(folder, ['Comparison.xlsx', 'Reference.xlsx', 'Main.pramaan.json']);
    expectResults(await runToResults(page), 'UI-16');
  });
});

test('UI-22 read-only folder mode: Choose folder again keeps the Setup wherever it still exists', async ({ page, folder }) => {
  test.skip(folder.mode !== 'read-only', 'UI-22 names read-only folder mode (WebKit)');
  await folder.fill({ except: ['Large Reference.xlsx'] });
  await folder.choose();
  await loadSaved(page, 'Main.pramaan.json');
  // (2) A file added: listed, and the Setup is unchanged.
  await folder.put('Large Reference.xlsx');
  await folder.refresh();
  await expect(page.locator('[data-testid=folder-file][data-name="Large Reference.xlsx"]')).toContainText('1 sheet');
  await expect(page.getByTestId('not-restored')).toHaveCount(0);
  expect(await saveSetup(page, 'download')).toEqual(expectedSetup('Main'));
  // (3) Reference.xlsx replaced by a copy whose sheet Main has Notional, not Notional Amt.
  await folder.put('Reference.xlsx', 'Comparison.xlsx');
  await folder.refresh();
  expect([await shown(page, 'Comparison file'), await shown(page, 'Comparison sheet'), await shown(page, 'Reference file'), await shown(page, 'Reference sheet')]).toEqual([
    'Comparison.xlsx', 'Main', 'Reference.xlsx', 'Main',
  ]);
  for (const row of [1, 2]) expect(await shown(page, pairLabel('Key Pairs', row, 'Reference header'))).not.toBe('');
  expect(await shown(page, pairLabel('Compare Pairs', 1, 'Comparison header'))).toBe('Notional');
  expect(await shown(page, pairLabel('Compare Pairs', 1, 'Reference header'))).toBe('');
  for (const [row, header] of [[2, 'Trade Date'], [3, 'Counterparty'], [4, 'Rate']] as const) {
    expect(await shown(page, pairLabel('Compare Pairs', row, 'Comparison header'))).toBe(header);
    expect(await shown(page, pairLabel('Compare Pairs', row, 'Reference header'))).toBe(header);
  }
  // (4) Reference.xlsx gone: the Reference side is emptied; the Comparison side and the settings are kept.
  await page.getByLabel('Threshold').fill('0.5');
  await folder.remove('Reference.xlsx');
  await folder.refresh();
  expect(await shown(page, 'Reference file')).toBe('');
  expect(await shown(page, 'Reference sheet')).toBe('');
  for (const row of [1, 2]) expect(await shown(page, pairLabel('Key Pairs', row, 'Reference header'))).toBe('');
  for (const row of [1, 2, 3, 4]) expect(await shown(page, pairLabel('Compare Pairs', row, 'Reference header'))).toBe('');
  expect(await shown(page, 'Comparison file')).toBe('Comparison.xlsx');
  expect(await shown(page, pairLabel('Key Pairs', 1, 'Comparison header'))).toBe('Trade ID');
  await expect(page.getByLabel('Threshold')).toHaveValue('0.5');
  // Run UI-22: the Main Setup before any change.
  await folder.put('Reference.xlsx');
  await folder.refresh();
  await loadSaved(page, 'Main.pramaan.json');
  expectResults(await runToResults(page), 'UI-22');
});

test('UI-24 read-only folder mode: the saved setup downloads, and is offered once the folder is chosen with it', async ({ page, folder }) => {
  test.skip(folder.mode !== 'read-only', 'UI-24 names read-only folder mode (WebKit)');
  await folder.fill();
  await folder.choose();
  await buildUi14(page);
  const saved = await saveSetup(page, 'download');
  expect(saved).toEqual(expectedSetup('UI-24'));
  expect(await folder.names()).not.toContain('Pramaan.pramaan.json');
  await page.reload();
  // Moved into the folder under the name a repeated download gets: still found, by content (F22).
  await folder.putBytes('Pramaan.pramaan-2.json', Buffer.from(`${JSON.stringify(saved, null, 2)}\n`));
  await folder.choose('keep');
  await expect(offer(page)).toContainText('This folder has 4 saved setups.');
  await offer(page).getByRole('radio', { name: 'Pramaan.pramaan-2.json' }).check();
  await offer(page).getByRole('button', { name: 'Load setup' }).click();
  await expect(page.getByTestId('setup-notice')).toHaveText('Loaded Pramaan.pramaan-2.json.');
  await expect(page.getByTestId('not-restored')).toHaveCount(0);
  expect(await setupOnScreen(page)).toEqual(expectedSetup('UI-24'));
});

test('UI-25 a setup naming its file and sheets in NFD is matched and restored', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  const raw = JSON.parse(readFileSync(setupPath('UI-25 Société'), 'utf8'));
  expect(raw.comparison.file).toBe('Société.xlsx'.normalize('NFD'));
  expect(await savedSetups(page)).toContain('UI-25 Société.pramaan.json');
  await loadSaved(page, 'UI-25 Société.pramaan.json');
  await expect(page.getByTestId('not-restored')).toHaveCount(0);
  expect(await shown(page, 'Comparison file')).toBe('Société.xlsx');
  expect(await shown(page, 'Comparison sheet')).toBe('Opérations');
  expect(await shown(page, 'Reference file')).toBe('Société.xlsx');
  expect(await shown(page, 'Reference sheet')).toBe('Référence');
  expect(await shown(page, pairLabel('Key Pairs', 1, 'Comparison header'))).toBe('Trade ID');
  expect(await shown(page, pairLabel('Compare Pairs', 1, 'Comparison header'))).toBe('Counterparty');
  expect(await shown(page, pairLabel('Compare Pairs', 2, 'Comparison header'))).toBe('Notional');
  expectResults(await runToResults(page), 'UI-25 Société');
});

