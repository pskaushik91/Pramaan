/**
 * The owner's usability changes after testing Phase 5 (decisions F19 to F21, docs/phase-5-report.md §4.4): the example
 * key under the Key Pairs table, the group count in the Aggregation section, the Exceptions description, and where
 * the page scrolls to when the results open and when a results tab is chosen. Chromium runs live folder mode,
 * WebKit read-only folder mode.
 */
import { expect, test } from './support/fixtures';
import { backToSetup, clickRun, keyCheckLines, loadFromDisk, openResultsTab, pairLabel, pick, setAggregation } from './support/app';
import { setupPath } from './support/expect-results';

const MAIN_FILES = ['Comparison.xlsx', 'Reference.xlsx'];

test('F19 the example key shows what the composite key looks like, and follows the Key Pairs', async ({ page, folder }) => {
  await folder.fill({ only: MAIN_FILES });
  await folder.choose();
  await loadFromDisk(page, setupPath('Main'));
  const example = page.getByTestId('example-key');
  await expect(example).toContainText('2 parts, joined with |: Trade ID | Book');
  await expect(example.getByTestId('example-key-value')).toHaveText(['T1001|FX-LDN', 'T1001|FX-LDN']);
  await expect(example.getByTestId('example-key-line')).toHaveText(['T1001|FX-LDNComparison row 2', 'T1001|FX-LDNReference row 2']);

  await page.getByRole('button', { name: 'Add Key Pair' }).click();
  await pick(page, pairLabel('Key Pairs', 3, 'Comparison header'), 'Counterparty');
  await expect(example).toContainText('3 parts, joined with |: Trade ID | Book | Counterparty');
  await expect(example.getByTestId('example-key-value')).toHaveText(['T1001|FX-LDN|Barclays', 'T1001|FX-LDN|Barclays']);
});

test('F20 the Aggregation section shows the group count of a side set to Aggregate by key', async ({ page, folder }) => {
  await folder.fill({ only: MAIN_FILES });
  await folder.choose();
  await loadFromDisk(page, setupPath('Main'));
  const groups = page.getByTestId('aggregation-groups-comparison');
  await expect(groups).toHaveCount(0);
  await setAggregation(page, 'comparison', 'Aggregate by key');
  await expect(groups).toHaveText('Comparison: 20 rows → 20 groups after aggregation');
  // The live key check under Key Pairs keeps the same line (SPEC §6.4).
  expect(await keyCheckLines(page)).toContain('Comparison: 20 rows → 20 groups after aggregation');
  await expect(page.getByTestId('aggregation-groups-reference')).toHaveCount(0);
  await setAggregation(page, 'comparison', 'None');
  await expect(groups).toHaveCount(0);
});

test('F17 the Exceptions tab says plainly what an exception is', async ({ page, folder }) => {
  await folder.fill({ only: MAIN_FILES });
  await folder.choose();
  await loadFromDisk(page, setupPath('Main'));
  await clickRun(page);
  await openResultsTab(page, 'Exceptions');
  await expect(page.getByTestId('exceptions-description')).toHaveText(
    [
      'Keys found only in the Reference sheet',
      'These keys are in Reference.xlsx · Main but not in Comparison.xlsx · Main, so there was nothing to compare them with. That is why they are not in the Results grid.',
      "Source Row is the key's row number in the Reference sheet. The other columns show its Reference values for the compared columns.",
    ].join(''),
  );
});

test('F21 the results open at the top, and a results tab stays in view when chosen', async ({ page, folder }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await folder.fill({ only: MAIN_FILES });
  await folder.choose();
  await loadFromDisk(page, setupPath('Main'));
  const scrollY = () => page.evaluate(() => window.scrollY);

  // Run is at the bottom of the setup screen.
  await page.getByRole('button', { name: 'Run', exact: true }).scrollIntoViewIfNeeded();
  expect(await scrollY()).toBeGreaterThan(200);
  await clickRun(page);
  await expect(page.getByTestId('results-screen')).toBeVisible();
  await expect.poll(scrollY, { message: 'the results open at the top' }).toBe(0);

  // Wherever the page is scrolled, a chosen tab is shown from the top: the tab bar at the top of the window.
  const tabs = page.getByTestId('results-tabs');
  const tabsTop = () => tabs.evaluate((el) => el.getBoundingClientRect().top);
  for (const [name, from] of [['Exceptions', 'bottom'], ['Duplicates', 'bottom'], ['Data issues', 'top'], ['Results grid', 'bottom'], ['Exceptions', 'top']] as const) {
    await page.evaluate((where) => window.scrollTo(0, where === 'top' ? 0 : document.documentElement.scrollHeight), from);
    await openResultsTab(page, name);
    await expect.poll(async () => Math.abs(await tabsTop()), { message: `the tab bar is at the top after choosing ${name} from the ${from}` }).toBeLessThanOrEqual(20);
    await expect(page.getByRole('tab', { name: new RegExp(`^${name}`) })).toBeInViewport();
  }
  await openResultsTab(page, 'Results grid');
  await expect(page.getByTestId('results-grid')).toBeInViewport();

  // Back to setup opens the setup screen at the top.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await backToSetup(page);
  await expect.poll(scrollY).toBe(0);
});
