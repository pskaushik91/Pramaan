/**
 * Run: validation shown on the setup screen (SPEC §4.8), and files read again at Run (SPEC §3): UI-08, IN-19, IN-20,
 * IN-21, UI-17, UI-18, UI-23.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './support/fixtures';
import { clickRun, combo, lastRun, loadFromDisk, loadSaved, pairLabel, readResultsGrid, runFailures, runToResults, shown, tableRecords } from './support/app';
import { expectResults } from './support/expect-results';
import { loadExpected } from '../engine/harness';

const FILE_CHANGED = 'A file has changed since you chose the folder. Choose the folder again.';

/** Run is blocked: the failures are shown together, no pop-up appears and no results are produced. */
async function runBlocked(page: Page): Promise<string[]> {
  await clickRun(page);
  await expect(page.getByTestId('run-failures')).toBeVisible();
  await expect(page.getByTestId('duplicate-popup')).toHaveCount(0);
  await expect(page.getByTestId('results-screen')).toHaveCount(0);
  return runFailures(page);
}

/** Each expected failure is shown once: every message names what `mustMention` lists; no other failure is shown. */
function expectFailures(messages: string[], expected: { mustMention: string[]; message?: string }[]) {
  expect(messages, messages.join(' | ')).toHaveLength(expected.length);
  const unmatched = [...messages];
  for (const want of expected) {
    const index = unmatched.findIndex((message) =>
      want.message !== undefined ? message === want.message : want.mustMention.every((text) => message.toLowerCase().includes(text.toLowerCase())),
    );
    expect(index, `a failure naming ${want.mustMention.join(', ')} in: ${messages.join(' | ')}`).toBeGreaterThanOrEqual(0);
    unmatched.splice(index, 1);
  }
}

function validationAssertion(id: string, run: string) {
  const assertion = loadExpected(id).assertions!.find((a) => a.type === 'validation' && a.run === run);
  if (!assertion || assertion.type !== 'validation') throw new Error(`no validation assertion ${id} ${run}`);
  return assertion.failures;
}

function blockedRun(id: string) {
  const run = loadExpected(id).runs[0]!;
  if (run.scope !== 'blocked') throw new Error(`${id} is not blocked`);
  return run.validation;
}

test('UI-08 every validation failure is shown at once, naming the table or sheet, the row and the problem', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await loadFromDisk(page, 'UI-08');
  expect(await shown(page, pairLabel('Key Pairs', 3, 'Comparison header'))).toBe('');
  expect(await shown(page, pairLabel('Key Pairs', 3, 'Reference header'))).toBe('Currency');
  await expect(page.getByLabel('Threshold')).toHaveValue('-1');
  await expect(page.getByTestId('same-sheet-warning')).toHaveCount(0);
  expectFailures(await runBlocked(page), validationAssertion('UI-08', 'UI-08'));
  // Fixing one problem and clicking Run again shows the remaining ones.
  await page.getByLabel('Threshold').fill('0');
  const remaining = validationAssertion('UI-08', 'UI-08').filter((failure) => failure.problem !== 'threshold-invalid');
  expectFailures(await runBlocked(page), remaining);

  await loadFromDisk(page, 'UI-08-no-pairs');
  expectFailures(await runBlocked(page), validationAssertion('UI-08', 'UI-08-no-pairs'));

  await loadFromDisk(page, 'UI-08-aggregation');
  await expect(combo(page, pairLabel('Compare Pairs', 4, 'Aggregation function'))).toHaveValue('');
  await expect(combo(page, pairLabel('Compare Pairs', 4, 'Aggregation function'))).toBeEnabled();
  expectFailures(await runBlocked(page), validationAssertion('UI-08', 'UI-08-aggregation'));
});

test('UI-08 a Threshold that is not a number, or empty, blocks the run', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await loadSaved(page, 'Main.pramaan.json');
  const threshold = validationAssertion('UI-08', 'UI-08').filter((failure) => failure.problem === 'threshold-invalid');
  await page.getByLabel('Threshold').fill('abc');
  expectFailures(await runBlocked(page), threshold);
  await page.getByLabel('Threshold').fill('');
  expectFailures(await runBlocked(page), threshold);
  await page.getByLabel('Threshold').fill('0');
  expectResults(await runToResults(page), 'Main');
});

test('UI-08 files that can no longer be read, or a sheet that is gone, at Run', async ({ page, folder, browserName }) => {
  test.skip(browserName !== 'chromium', 'Live folder mode; read-only folder mode reports the change instead (UI-23)');
  await folder.fill();
  await folder.choose();
  await loadSaved(page, 'Main.pramaan.json');
  await folder.put('Comparison.xlsx', 'Corrupt.xlsx');
  await folder.put('Reference.xlsx', 'Dates 1904.xlsx');
  expectFailures(await runBlocked(page), [
    { mustMention: ['Comparison', 'Comparison.xlsx', "can't be read"] },
    { mustMention: ['Reference', 'Main'] },
  ]);
});

for (const id of ['IN-19', 'IN-20'] as const) {
  test(`${id} a header row problem is shown under the sheet's dropdown and blocks the run`, async ({ page, folder }) => {
    await folder.fill();
    await folder.choose();
    await loadFromDisk(page, id);
    const [failure] = blockedRun(id);
    await expect(page.getByTestId('side-comparison')).toContainText(failure!.message!);
    expectFailures(await runBlocked(page), blockedRun(id));
  });
}

test('IN-21 a header that appears twice in row 1 blocks the run, naming the sheet and the header', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await loadFromDisk(page, 'IN-21');
  expectFailures(await runBlocked(page), blockedRun('IN-21'));
});

test('UI-17 a file edited after the folder scan: Run uses the new values', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await loadFromDisk(page, 'UI-17');
  await folder.put('Comparison.csv', 'UI-17 Comparison edited.csv');
  if (folder.mode === 'read-only') await folder.refresh(); // the browser sees the edit only when the folder is chosen again
  const run = await runToResults(page);
  expectResults(run, 'UI-17-edited');
  const row = run.results.grid.find((gridRow) => gridRow.key === 'T1005|IR-NYC')!;
  expect(row.allMatch).toBe(true);
  expect(row.columns.find((column) => column.column === 'Notional')!.comparison).toMatchObject({ type: 'text', text: '3,000,500.00' });
  expect(tableRecords(await readResultsGrid(page)).find((record) => record.Key === 'T1005|IR-NYC')!['Notional_Comparison.csv']).toBe('3,000,500.00');
});

test('UI-18 a header renamed or a sheet deleted after setup: validation message, no run', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await loadSaved(page, 'Main.pramaan.json');
  await folder.put('Reference.xlsx', 'Comparison.xlsx');
  if (folder.mode === 'live') {
    expectFailures(await runBlocked(page), validationAssertion('UI-18', 'UI-18-header'));
  } else {
    await folder.refresh();
    expect(await shown(page, pairLabel('Compare Pairs', 1, 'Reference header'))).toBe('');
    expectFailures(await runBlocked(page), [{ mustMention: ['Compare Pairs', 'row 1', 'Reference header'] }]);
  }

  await folder.put('Reference.xlsx');
  if (folder.mode === 'read-only') await folder.refresh();
  await loadSaved(page, 'Main.pramaan.json');
  await folder.put('Reference.xlsx', 'Dates 1904.xlsx');
  if (folder.mode === 'live') {
    expectFailures(await runBlocked(page), validationAssertion('UI-18', 'UI-18-sheet'));
  } else {
    await folder.refresh();
    expect(await shown(page, 'Reference sheet')).toBe('');
    const messages = await runBlocked(page);
    expect(messages.some((message) => message.includes('Reference sheet'))).toBe(true);
  }
});

test('UI-18 the unchanged Main Setup gives the Main results', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await loadSaved(page, 'Main.pramaan.json');
  expectResults(await runToResults(page), 'UI-18');
});

test('UI-23 read-only folder mode: a file that can no longer be read stops the run', async ({ page, folder }) => {
  test.skip(folder.mode !== 'read-only', 'UI-23 names read-only folder mode (WebKit)');
  await folder.fill();
  await folder.choose();
  await loadSaved(page, 'Main.pramaan.json');
  await page.evaluate(() => ((window as unknown as { __PRAMAAN_FAIL_READ__?: string }).__PRAMAAN_FAIL_READ__ = 'Comparison.xlsx'));
  expect(await runBlocked(page)).toEqual([FILE_CHANGED]);
  expect(await shown(page, 'Comparison file')).toBe('Comparison.xlsx');
  expect(await shown(page, 'Comparison sheet')).toBe('Main');
  await page.evaluate(() => delete (window as unknown as { __PRAMAAN_FAIL_READ__?: string }).__PRAMAAN_FAIL_READ__);
  await folder.refresh();
  const run = await runToResults(page);
  expectResults(run, 'Main');
  void lastRun;
});
