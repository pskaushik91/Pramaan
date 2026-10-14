/** The live key check (SPEC §6.4), the duplicate pop-up (§6.5) and Duplicate Review (§6.7): UI-11, UI-19, DU-09 to DU-12. */
import type { Page } from '@playwright/test';
import { expect, test } from './support/fixtures';
import {
  chooseFileAndSheet,
  clickRun,
  combo,
  keyCheck,
  keyCheckLines,
  lastRun,
  loadFromDisk,
  loadSaved,
  pairLabel,
  pick,
  runToResults,
  saveSetup,
  setAggregation,
} from './support/app';
import { expectedSetup, expectResults } from './support/expect-results';
import { loadExpected } from '../engine/harness';

/** Waits until the live key check shows exactly these lines (in this order). */
async function expectLines(page: Page, lines: string[]) {
  await expect(keyCheck(page)).toHaveText(lines);
}

function liveKeyCheckAssertion(id: string, run: string): string[] {
  const assertion = loadExpected(id).assertions!.find((a) => a.type === 'liveKeyCheck' && a.run === run);
  if (!assertion || assertion.type !== 'liveKeyCheck') throw new Error(`no liveKeyCheck for ${id} ${run}`);
  return assertion.lines;
}

test('UI-11 live key check lines for each listed run', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  for (const run of ['UI-11', 'DU-09', 'DU-10', 'DU-09-aggregated', 'KY-11', 'UI-11-sheet', 'UI-11-files', 'UI-11-book-key', 'UI-11-aggregated']) {
    if (run === 'UI-11') await loadSaved(page, 'Main.pramaan.json');
    else await loadFromDisk(page, run);
    const lines = await keyCheckLines(page);
    for (const line of liveKeyCheckAssertion('UI-11', run)) expect(lines, `run ${run}`).toContain(line);
    // Each duplicate line carries [Review] and [Aggregate this side]; the check never disables Run.
    for (const line of await page.getByTestId('key-check-line').all()) {
      const isDuplicate = (await line.getAttribute('data-kind')) === 'duplicates';
      await expect(line.getByRole('button', { name: 'Review' })).toHaveCount(isDuplicate ? 1 : 0);
      await expect(line.getByRole('button', { name: 'Aggregate this side' })).toHaveCount(isDuplicate ? 1 : 0);
    }
    await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeEnabled();
  }
  // The check sits directly under the Key Pairs table.
  await expect(page.getByTestId('key-pairs-panel').getByTestId('key-check')).toBeVisible();
});

test('UI-11 the live key check refreshes on every change, without Run', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  const unique = '✓ Key is unique in both files (20 and 20 rows)';
  // (1) Load
  await loadSaved(page, 'Main.pramaan.json');
  await expectLines(page, [unique]);
  // (2) Sheet
  await pick(page, 'Comparison sheet', 'IN-17');
  await expect(keyCheck(page)).toContainText(['✓ Key is unique in both files (4 and 20 rows)']);
  // (3) Sheet back, then file
  await pick(page, 'Comparison sheet', 'Main');
  await chooseFileAndSheet(page, 'Reference', 'Large Reference.xlsx', 'Trades');
  await expect(keyCheck(page)).toContainText(['✓ Key is unique in both files (20 and 1,198 rows)']);
  // (4) Key Pairs
  await loadSaved(page, 'Main.pramaan.json');
  await page.getByRole('button', { name: 'Remove Key Pairs row 1' }).click();
  await expectLines(page, liveKeyCheckAssertion('UI-11', 'UI-11-book-key'));
  // (5) Duplicate handling
  await pick(page, 'Duplicate handling: Comparison', 'First occurrence');
  await expect(keyCheck(page).first()).toHaveText('⚠ 5 keys repeat in Comparison.xlsx (20 rows). Handling: First occurrence.');
  // (6) Aggregation
  await setAggregation(page, 'reference', 'Aggregate by key');
  await expectLines(page, liveKeyCheckAssertion('UI-11', 'UI-11-aggregated'));
  // (7) Back to None
  await setAggregation(page, 'reference', 'None');
  await expect(keyCheck(page).nth(1)).toHaveText('⚠ 5 keys repeat in Reference.xlsx (20 rows). Handling: Exclude.');
  // (8) Trade ID back, moved to row 1
  await page.getByRole('button', { name: 'Add Key Pair' }).click();
  await pick(page, pairLabel('Key Pairs', 2, 'Comparison header'), 'Trade ID');
  await page.getByRole('button', { name: 'Move Key Pairs row 2 up' }).click();
  await expectLines(page, [unique]);
});

test('UI-19 the live key check updates within 300 ms at 1,000+ rows per side', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await loadFromDisk(page, 'UI-19');
  await expectLines(page, liveKeyCheckAssertion('UI-19', 'UI-19'));

  /** Time from the change event to the moment the key check shows the expected lines, measured in the page. */
  async function timed(change: () => Promise<void>, lines: string[]) {
    await page.evaluate((want) => {
      const w = window as unknown as { __timing?: { start: number; end?: number; observer?: MutationObserver } };
      const read = () => Array.from(document.querySelectorAll('[data-testid=key-check-text]'), (element) => element.textContent);
      const done = () => JSON.stringify(read()) === JSON.stringify(want);
      w.__timing = { start: 0 };
      const capture = () => (w.__timing!.start = performance.now());
      document.addEventListener('pointerdown', capture, { capture: true, once: true });
      document.addEventListener('keydown', capture, { capture: true, once: true });
      w.__timing.observer = new MutationObserver(() => {
        if (w.__timing!.start > 0 && w.__timing!.end === undefined && done()) w.__timing!.end = performance.now();
      });
      w.__timing.observer.observe(document.body, { subtree: true, childList: true, characterData: true });
    }, lines);
    await change();
    await expectLines(page, lines);
    const ms = await page.evaluate(() => {
      const t = (window as unknown as { __timing: { start: number; end?: number; observer: MutationObserver } }).__timing;
      t.observer.disconnect();
      return t.end! - t.start;
    });
    test.info().annotations.push({ type: "live key check update (ms)", description: ms.toFixed(1) });
    console.log(`live key check update: ${ms.toFixed(1)} ms`);
    expect(ms, `live key check update took ${ms} ms`).toBeLessThanOrEqual(300);
  }

  const unique = '✓ Key is unique in both files (1,204 and 1,198 rows)';
  // (1) Remove Key Pair row 1 (Trade ID)
  await timed(() => page.getByRole('button', { name: 'Remove Key Pairs row 1' }).click(), liveKeyCheckAssertion('UI-19', 'UI-19-book-key'));
  // (2) Add Trade ID back as row 1
  await page.getByRole('button', { name: 'Add Key Pair' }).click();
  await combo(page, pairLabel('Key Pairs', 2, 'Comparison header')).click();
  await timed(() => page.getByRole('option', { name: 'Trade ID', exact: true }).click(), [unique]);
  await page.getByRole('button', { name: 'Move Key Pairs row 2 up' }).click();
  await expectLines(page, [unique]);
  // (3) Aggregate the Comparison side
  await timed(() => setAggregation(page, 'comparison', 'Aggregate by key'), [
    'Large Comparison: 1,204 rows → 1,204 groups after aggregation',
    '✓ Key is unique in Large Reference (1,198 rows)',
  ]);
  // (4) Back to None
  await timed(() => setAggregation(page, 'comparison', 'None'), [unique]);
  // (5) Reference file Reference.xlsx, sheet Main (reading it the first time is not measured)
  await pick(page, 'Reference file', 'Reference.xlsx');
  await combo(page, 'Reference sheet').click();
  await page.getByRole('option', { name: 'Main', exact: true }).hover();
  await timed(() => page.getByRole('option', { name: 'Main', exact: true }).click(), ['✓ Key is unique in both files (1,204 and 20 rows)']);
  // (6) Back to Large Reference.xlsx (already read); its only sheet, Trades, is chosen with it
  await combo(page, 'Reference file').click();
  await timed(() => page.getByRole('option', { name: 'Large Reference.xlsx', exact: true }).click(), [unique]);
  await expect(combo(page, 'Reference sheet')).toHaveValue('Trades');

  await loadFromDisk(page, 'UI-19');
  expectResults(await runToResults(page), 'UI-19');
});

test('DU-09 [Aggregate this side] aggregates the side, with Sum as the default', async ({ page, folder, browserName }) => {
  await folder.fill();
  await folder.choose();
  await loadFromDisk(page, 'DU-09');
  const line = page.getByTestId('key-check-line').filter({ hasText: '⚠ 2 keys repeat in Comparison.xlsx (5 rows). Handling: Exclude.' });
  await expect(line).toHaveCount(1);
  await line.getByRole('button', { name: 'Aggregate this side' }).click();
  await expect(page.getByTestId('aggregation-comparison').locator('input:checked')).toHaveValue('Aggregate by key');
  for (const row of [1, 2]) await expect(combo(page, pairLabel('Compare Pairs', row, 'Aggregation function'))).toHaveValue('Sum');
  await expect(combo(page, 'Duplicate handling: Comparison')).toBeDisabled();
  await expect(combo(page, 'Duplicate handling: Comparison')).toHaveValue('Exclude');
  await expect(combo(page, 'Duplicate handling: Reference')).toBeEnabled();
  await expect(keyCheck(page)).toContainText(['Comparison.xlsx: 7 rows → 4 groups after aggregation']);
  await expect(page.getByTestId('key-check')).not.toContainText('repeat');
  expect(await saveSetup(page, browserName === 'chromium' ? 'folder' : 'download')).toEqual(expectedSetup('DU-09-aggregated'));
  expectResults(await runToResults(page), 'DU-09-aggregated');
});

test('DU-10 duplicates at Run: the pop-up; Cancel returns, Proceed runs', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await loadFromDisk(page, 'DU-10');
  await clickRun(page);
  const popup = page.getByRole('dialog');
  await expect(popup).toBeVisible();
  await expect(page.getByTestId('duplicate-popup-text')).toHaveText('There are 5 duplicate keys (Comparison.xlsx: 3, Reference.xlsx: 2). Do you want to proceed?');
  await expect(popup.getByRole('button')).toHaveText(['Proceed', 'Cancel']);
  await expect(popup.locator('h1, h2, h3, h4')).toHaveCount(0);
  await popup.getByRole('button', { name: 'Cancel' }).click();
  await expect(popup).toHaveCount(0);
  await expect(page.getByTestId('results-screen')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __PRAMAAN_E2E__: { lastRun?: unknown } }).__PRAMAAN_E2E__.lastRun)).toBeUndefined();
  await expect(combo(page, 'Duplicate handling: Comparison')).toHaveValue('First occurrence');

  await clickRun(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Proceed' }).click();
  await expect(page.getByTestId('results-screen')).toBeVisible();
  const run = await lastRun(page);
  expectResults(run, 'DU-10');
  const notes = run.results.grid.filter((row) => row.duplicateNote !== '').map((row) => [row.key, row.duplicateNote]);
  expect(notes).toEqual([
    ['T9002', 'Comparison: first of 2 rows used'],
    ['T9003', 'Comparison: first of 2 rows used'],
    ['T9004', 'Comparison: first of 2 rows used'],
  ]);
});

test('DU-11 no duplicates: no pop-up', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await loadFromDisk(page, 'DU-11');
  await expect(keyCheck(page)).toHaveText(['✓ Key is unique in both files (3 and 3 rows)']);
  await clickRun(page);
  await expect(page.getByTestId('results-screen')).toBeVisible();
  await expect(page.getByTestId('duplicate-popup')).toHaveCount(0);
  expectResults(await lastRun(page), 'DU-11');
});

test('DU-12 the Duplicate Review screen', async ({ page, folder }) => {
  await folder.fill();
  await folder.choose();
  await loadFromDisk(page, 'DU-12');
  const line = page.getByTestId('key-check-line').filter({ hasText: '⚠ 2 keys repeat in Comparison.xlsx (4 rows). Handling: Exclude.' });
  await line.getByRole('button', { name: 'Review' }).click();
  const review = page.getByRole('dialog', { name: 'Duplicate Review' });
  await expect(review).toBeVisible();
  await expect(review.getByTestId('review-key')).toHaveText(['T9201 — Comparison.xlsx: 2, Reference.xlsx: 2', 'T9203 — Comparison.xlsx: 2, Reference.xlsx: 1']);
  // Read-only: no inputs.
  await expect(review.locator('input, select, textarea')).toHaveCount(0);

  await expect(review.getByTestId('review-same')).toHaveText('Same in every row: Trade ID, Quantity, Counterparty, Book, Region');
  await expect(review.getByTestId('review-differing-column')).toHaveText(['Notional / Notional Amt', 'Trader', 'Status']);
  const rows = await review.getByTestId('review-row').evaluateAll((trs) => trs.map((tr) => Array.from(tr.querySelectorAll('td'), (td) => td.textContent)));
  expect(rows).toEqual([
    ['Comparison.xlsx row 2', '1,000,000.00', 'A. Shah', ''],
    ['Comparison.xlsx row 3', '1,250,000.00', 'R. Iyer', ''],
    ['Reference.xlsx row 2', '1,000,000.00', '', 'Live'],
    ['Reference.xlsx row 3', '1000000', '', 'Amended'],
  ]);
  // The differing columns, and only they, are highlighted.
  const highlighted = await review.getByTestId('review-differing-column').evaluateAll((ths) => ths.map((th) => getComputedStyle(th).backgroundColor));
  const plain = await review.locator('th').first().evaluate((th) => getComputedStyle(th).backgroundColor);
  for (const color of highlighted) expect(color).not.toBe(plain);

  await review.getByTestId('review-key').nth(1).click();
  await expect(review.getByTestId('review-same')).toHaveText('Same in every row: Trade ID, Notional / Notional Amt, Quantity, Counterparty, Book, Trader, Region, Status');
  await expect(review.getByTestId('review-differing-column')).toHaveCount(0);
  await expect(review.getByTestId('review-row').locator('td:first-child')).toHaveText(['Comparison.xlsx row 5', 'Comparison.xlsx row 6', 'Reference.xlsx row 5']);
  await page.keyboard.press('Escape');
  await expect(review).toHaveCount(0);

  await clickRun(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Proceed' }).click();
  await expect(page.getByTestId('results-screen')).toBeVisible();
  expectResults(await lastRun(page), 'DU-12');
});
