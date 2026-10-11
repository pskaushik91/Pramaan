/** Saving and loading setups (SPEC §4.9), and keeping the Setup when the folder changes (§4.1): UI-14, UI-15, UI-16, UI-22, UI-24, UI-25. */
import { mkdtempSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './support/fixtures';
import {
  chooseFileAndSheet,
  combo,
  loadFromDisk,
  loadSaved,
  pairLabel,
  pick,
  runToResults,
  saveSetupAs,
  setAggregation,
  shown,
} from './support/app';
import { expectedSetup, expectResults, setupPath } from './support/expect-results';
import { TEST_DATA, type TestFolder } from './support/folder';

const asSetupFile = (setup: object) => ({ format: 'pramaan-setup', formatVersion: 1, ...setup });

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

test('UI-14 Save setup, then Load setup: every choice restored; overwriting asks first', async ({ page, folder, browserName }) => {
  await folder.fill();
  await folder.choose();
  await buildUi14(page);
  if (browserName === 'webkit') {
    // Read-only folder mode: the setup is a download, and loading it picked from disk restores every choice.
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Save setup', exact: true }).click();
    await page.getByRole('dialog').getByLabel('Setup name').fill('UI-14 Saved');
    await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
    const file = path.join(mkdtempSync(path.join(os.tmpdir(), 'pramaan-download-')), 'UI-14 Saved.pramaan.json');
    await (await download).saveAs(file);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(expectedSetup('UI-14'));
    await page.reload();
    await folder.choose();
    await loadFromDisk(page, file);
    await expect(page.getByTestId('not-restored')).toHaveCount(0);
    expect(await setupOnScreen(page)).toEqual(expectedSetup('UI-14'));
    return;
  }
  expect(await saveSetupAs(page, 'UI-14 Saved', 'folder')).toEqual(expectedSetup('UI-14'));
  await page.reload();
  await folder.choose();
  expect(await savedSetups(page)).toContain('UI-14 Saved.pramaan.json');
  await loadSaved(page, 'UI-14 Saved.pramaan.json');
  await expect(page.getByTestId('setup-notice')).toHaveText('Loaded UI-14 Saved.pramaan.json.');
  await expect(combo(page, 'Duplicate handling: Reference')).toBeDisabled();
  await expect(combo(page, 'Duplicate handling: Reference')).toHaveValue('First occurrence');
  expect(await setupOnScreen(page)).toEqual(expectedSetup('UI-14'));

  // Saving again under the same name asks before overwriting: Cancel leaves the file, Overwrite rewrites it.
  await page.getByLabel('Threshold').fill('0.02');
  await page.getByRole('button', { name: 'Save setup', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Setup name').fill('UI-14 Saved');
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  const confirm = page.getByRole('dialog', { name: 'Replace the saved setup?' });
  await expect(confirm).toContainText('UI-14 Saved.pramaan.json already exists');
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  expect(JSON.parse((await folder.read('UI-14 Saved.pramaan.json')).toString('utf8')).threshold).toBe(0.01);
  await page.getByRole('button', { name: 'Save setup', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Setup name').fill('UI-14 Saved');
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('dialog', { name: 'Replace the saved setup?' }).getByRole('button', { name: 'Overwrite' }).click();
  await expect(page.getByTestId('setup-notice')).toHaveText('Saved UI-14 Saved.pramaan.json to the folder.');
  expect(JSON.parse((await folder.read('UI-14 Saved.pramaan.json')).toString('utf8'))).toEqual({ ...(expectedSetup('UI-14') as object), threshold: 0.02 });
  await expectSourceFilesUnchanged(folder, ['Comparison.xlsx', 'Reference.xlsx']);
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
    expect(await saveSetupAs(page, 'UI-16 Saved', 'download')).toEqual(expectedSetup('Main'));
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
  await expect(page.locator('[data-testid=folder-file][data-name="Large Reference.xlsx"]')).toContainText('Trades');
  await expect(page.getByTestId('not-restored')).toHaveCount(0);
  expect(await saveSetupAs(page, 'UI-22 step 2', 'download')).toEqual(expectedSetup('Main'));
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

test('UI-24 read-only folder mode: the saved setup downloads, and loads once the folder is chosen with it', async ({ page, folder }) => {
  test.skip(folder.mode !== 'read-only', 'UI-24 names read-only folder mode (WebKit)');
  await folder.fill();
  await folder.choose();
  await buildUi14(page);
  const saved = await saveSetupAs(page, 'UI-24 Saved', 'download');
  expect(saved).toEqual(expectedSetup('UI-24'));
  expect(await folder.names()).not.toContain('UI-24 Saved.pramaan.json');
  await page.reload();
  await folder.putBytes('UI-24 Saved.pramaan.json', Buffer.from(`${JSON.stringify(saved, null, 2)}\n`));
  await folder.choose();
  expect(await savedSetups(page)).toEqual(
    expect.arrayContaining(['Main.pramaan.json', 'UI-15 Renamed header.pramaan.json', 'UI-25 Société.pramaan.json', 'UI-24 Saved.pramaan.json']),
  );
  await loadSaved(page, 'UI-24 Saved.pramaan.json');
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

