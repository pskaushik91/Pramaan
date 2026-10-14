/**
 * RS-08: for every scenario that RS-08 references, every run whose expected grid is known (a `full` run, or a
 * `sameResultsAs` chain that ends at one) is loaded as a setup file picked from disk, run (Proceed at the duplicate
 * pop-up when one appears), and the rendered results grid is read from the screen and compared, cell by cell as
 * display text (convention C18), with the expected grid. Chromium runs live folder mode, WebKit read-only folder mode.
 */
import { readFileSync } from 'node:fs';
import { loadExpected } from '../engine/harness';
import { expect, test } from './support/fixtures';
import { backToSetup, readResultsGrid, runSetupToResults, tableRecords } from './support/app';
import { screenLabels } from '../../src/ui/state/labels';
import { expectedGridTexts, runsWithExpectedGrid, setupPath } from './support/expect-results';

const references = loadExpected('RS-08').references ?? [];

test('RS-08 references every scenario with a known grid', () => {
  expect(references.length).toBeGreaterThan(100);
  for (const id of references) expect(runsWithExpectedGrid(id), id).not.toEqual([]);
});

/** The input files a run's Setup names; the test folder holds only these, so each folder scan stays quick. */
function setupFiles(run: string): string[] {
  const setup = JSON.parse(readFileSync(setupPath(run), 'utf8')) as { comparison: { file: string }; reference: { file: string } };
  return [setup.comparison.file, setup.reference.file];
}

for (const id of references) {
  test(`RS-08 grid of ${id}`, async ({ page, folder }) => {
    const runs = runsWithExpectedGrid(id);
    test.setTimeout(30_000 + 10_000 * runs.length);
    await folder.fill({ only: [...new Set(runs.flatMap(setupFiles))] });
    await folder.choose();
    for (const [i, run] of runs.entries()) {
      if (i > 0) await backToSetup(page);
      const { setup } = await runSetupToResults(page, setupPath(run));
      // The screen shows the side labels shortened (F26): run UI-18's same-file labels are longer than 24 characters.
      const expected = expectedGridTexts(run, screenLabels(setup));
      const table = await readResultsGrid(page);
      expect(table.headers, `columns of run ${run}`).toEqual(expected.headers);
      const rows = tableRecords(table);
      expect(rows.map((row) => row.Key), `rows of run ${run}`).toEqual(expected.rows.map((row) => row.Key));
      rows.forEach((row, r) => {
        for (const header of expected.headers) {
          expect(row[header], `run ${run}, key ${expected.rows[r]!.Key}, column ${header}`).toBe(expected.rows[r]![header]);
        }
      });
    }
  });
}
