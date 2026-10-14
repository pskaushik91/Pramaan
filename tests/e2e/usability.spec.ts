/**
 * The owner's usability changes after testing Phase 5 (decisions F19 to F21, F23 to F25 and F27, docs/phase-5-report.md
 * §4.4 to §4.7 and §4.9): the example key under the Key Pairs table, the group count in the Aggregation section, the
 * Exceptions description, where the page scrolls to when the results open and when a results tab is chosen, the sheet
 * count in the folder panel, the merged-cells note, where Save setup sits and the side labels next to the role words. Chromium runs live folder mode, WebKit
 * read-only folder mode. F22's load pop-up is tested with the other setup tests, in setups.spec.ts.
 */
import { expect, test } from './support/fixtures';
import { backToSetup, chooseFileAndSheet, clickRun, combo, keyCheckLines, loadFromDisk, openResultsTab, pairLabel, pick, setAggregation } from './support/app';
import { setupPath } from './support/expect-results';

const MAIN_FILES = ['Comparison.xlsx', 'Reference.xlsx'];

test('F19 the example key shows what the composite key looks like, and follows the Key Pairs', async ({ page, folder }) => {
  await folder.fill({ only: MAIN_FILES });
  await folder.choose();
  await loadFromDisk(page, setupPath('Main'));
  const example = page.getByTestId('example-key');
  await expect(example).toContainText('2 parts, joined with |: Trade ID | Book');
  await expect(example.getByTestId('example-key-value')).toHaveText(['T1001|FX-LDN', 'T1001|FX-LDN']);
  await expect(example.getByTestId('example-key-line')).toHaveText(['T1001|FX-LDNComparison.xlsx row 2', 'T1001|FX-LDNReference.xlsx row 2']);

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
  await expect(groups).toHaveText('Comparison.xlsx: 20 rows → 20 groups after aggregation');
  // The live key check under Key Pairs keeps the same line (SPEC §6.4).
  expect(await keyCheckLines(page)).toContain('Comparison.xlsx: 20 rows → 20 groups after aggregation');
  await expect(page.getByTestId('aggregation-groups-reference')).toHaveCount(0);
  await setAggregation(page, 'comparison', 'None');
  await expect(groups).toHaveCount(0);
});

test('F17, F29 the Exceptions and Duplicates tabs say plainly what they list, in an info box', async ({ page, folder }) => {
  await folder.fill({ only: MAIN_FILES });
  await folder.choose();
  await loadFromDisk(page, setupPath('Main'));
  await clickRun(page);
  await openResultsTab(page, 'Exceptions');
  const description = page.getByTestId('exceptions-description');
  await expect(description.getByTestId('section-note-title')).toHaveText('Keys found only in Reference.xlsx');
  await expect(description.getByTestId('section-note-text')).toHaveText(
    'These keys are in Reference.xlsx · Main but not in Comparison.xlsx · Main. The Results grid does not show them, because there is no row to compare them with.',
  );
  // The file names stand out from the sentence.
  await expect(description.locator('[data-testid=section-note-text] strong')).toHaveText(['Reference.xlsx · Main', 'Comparison.xlsx · Main']);
  await expect(description.getByTestId('section-note-term')).toHaveText(['Source Row', 'Other columns']);
  await expect(description.getByTestId('section-note-definition')).toHaveText([
    'The row number of the key in Reference.xlsx.',
    'The values in Reference.xlsx for the compared columns.',
  ]);

  await openResultsTab(page, 'Duplicates');
  await expect(page.getByTestId('duplicates-description').getByTestId('section-note-text')).toHaveText(
    'Keys that repeat on a side that is not aggregated. Click a key to open the Duplicate Review screen.',
  );
});

test('F29 an empty Exceptions table names the Reference side by its label', async ({ page, folder }) => {
  await folder.fill({ only: MAIN_FILES });
  await folder.choose();
  // LB-04 compares a sheet with itself, so no key is only on the Reference side.
  await loadFromDisk(page, setupPath('LB-04'));
  await clickRun(page);
  await openResultsTab(page, 'Exceptions');
  await expect(page.getByTestId('exceptions-table')).toContainText('No keys are only in Comparison ·…(Reference).');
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

test('F23 the folder panel shows how many sheets each file has, as plain text', async ({ page, folder }) => {
  await folder.fill({ only: [...MAIN_FILES, 'Large Reference.xlsx', 'Corrupt.xlsx'] });
  await folder.choose();
  const row = (name: string) => page.locator(`[data-testid=folder-file][data-name="${name}"]`);
  await expect(row('Large Reference.xlsx').getByTestId('sheet-count')).toHaveText('1 sheet');
  await expect(row('Comparison.xlsx').getByTestId('sheet-count')).toHaveText(/^\d+ sheets$/);
  await expect(row('Comparison.xlsx')).not.toContainText('KY-01');
  await expect(row('Corrupt.xlsx')).toContainText("Can't read this file");
});

test('F24 a selected sheet with merged cells says they were unmerged and filled; one without says nothing', async ({ page, folder }) => {
  await folder.fill({ only: MAIN_FILES });
  await folder.choose();
  await chooseFileAndSheet(page, 'Comparison', 'Comparison.xlsx', 'IN-16');
  await chooseFileAndSheet(page, 'Reference', 'Reference.xlsx', 'Main');
  await expect(page.getByTestId('merged-note-comparison')).toHaveText(
    'This sheet has 1 merged range (C2:C4). Before comparing, it is unmerged and every cell in it is filled with the merged value.',
  );
  await expect(page.getByTestId('merged-note-reference')).toHaveCount(0);
  await chooseFileAndSheet(page, 'Comparison', 'Comparison.xlsx', 'Main');
  await expect(page.getByTestId('merged-note-comparison')).toHaveCount(0);
});

test('F25 Save setup is next to Run, and its notice shows there; Load setup stays in the folder panel', async ({ page, folder, browserName }) => {
  await folder.fill({ only: MAIN_FILES });
  await folder.choose();
  const save = page.getByRole('button', { name: 'Save setup', exact: true });
  await expect(save).toHaveCount(1);
  await expect(page.getByTestId('run-panel').getByRole('button', { name: 'Save setup', exact: true })).toBeVisible();
  await expect(page.getByTestId('folder-panel').getByRole('button', { name: 'Load setup from disk' })).toBeVisible();

  await loadFromDisk(page, setupPath('Main'));
  if (browserName === 'chromium') {
    await save.click();
  } else {
    const download = page.waitForEvent('download');
    await save.click();
    await download;
  }
  const notice = page.getByTestId('run-panel').getByTestId('save-setup-notice');
  await expect(notice).toContainText('Saved Pramaan.pramaan.json to');
  await expect(page.getByTestId('folder-panel').getByTestId('setup-notice')).toHaveCount(0);
});

test('F27 the setup sections name each side by its label next to the role words, and follow Swap', async ({ page, folder }) => {
  await folder.fill({ only: MAIN_FILES });
  await folder.choose();
  const tags = page.getByTestId('side-tag');
  await chooseFileAndSheet(page, 'Comparison', 'Reference.xlsx', 'Main');
  // Until both sides have a file and a sheet, only the role words show.
  await expect(tags).toHaveCount(0);
  await chooseFileAndSheet(page, 'Reference', 'Comparison.xlsx', 'Main');

  const expectTags = async (comparison: string, reference: string) => {
    for (const where of ['table-keyPairs', 'aggregation-panel', 'table-comparePairs', 'settings-panel']) {
      const scope = page.getByTestId(where);
      await expect(scope.locator('[data-testid=side-tag][data-side=comparison]'), where).toHaveText(comparison);
      await expect(scope.locator('[data-testid=side-tag][data-side=reference]'), where).toHaveText(reference);
    }
  };
  await expectTags('Reference.xlsx', 'Comparison.xlsx');
  // The controls keep their role-word names.
  await expect(combo(page, 'Duplicate handling: Comparison')).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: 'Reference', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Swap', exact: true }).click();
  await expectTags('Comparison.xlsx', 'Reference.xlsx');
});

test('F28 the Threshold description says which values it applies to', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('settings-panel')).toContainText(
    'The maximum difference between two numbers that still gives a match. Use 0 for an exact match. Threshold applies only when both values are numbers, including numbers in text format, such as "1,000". It does not apply to dates, text, alphanumeric codes, TRUE/FALSE values, blanks or Excel errors.',
  );
});
