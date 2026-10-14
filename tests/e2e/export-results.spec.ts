/**
 * EX-07: for every scenario that EX-07 references, every run that produces a results grid is loaded as a setup file
 * picked from disk, run (Proceed at the duplicate pop-up when one appears), exported, and the exported Results sheet
 * is compared with the rendered grid: the same columns, rows in the same order, the same values as display text,
 * typed Match and All Match cells, and fills where the screen highlights. Where the run's expected grid is known (as in
 * RS-08) the sheet is also compared with it. Chromium only (live folder mode), as `expected/EX-07.json` says.
 */
import { readFileSync } from 'node:fs';
import { loadExpected } from '../engine/harness';
import { cellDisplay, cellShape, fillOf, openWorkbook, sheetTable } from '../export/read-export';
import { expect, test } from './support/fixtures';
import { backToSetup, readWholeResultsGrid, runSetupToResults } from './support/app';
import { onlyInText, screenLabels, sideLabels } from '../../src/ui/state/labels';
import { gridColumns, gridRowTexts } from '../../src/ui/state/results';
import { expectedGridTexts, runsWithExpectedGrid, runsWithGrid, setupPath } from './support/expect-results';
import { exportToFolder } from './support/export';

const references = loadExpected('EX-07').references ?? [];

/** The fill the export gives a cell with this on-screen background, as ARGB. */
const SCREEN_FILLS: Record<string, string> = {
  'rgb(255, 199, 206)': 'FFFFC7CE',
  'rgb(255, 235, 156)': 'FFFFEB9C',
};

test('EX-07 references every scenario with a results grid', () => {
  expect(references.length).toBeGreaterThan(120);
  for (const id of references) expect(runsWithGrid(id), id).not.toEqual([]);
});

function setupFiles(run: string): string[] {
  const setup = JSON.parse(readFileSync(setupPath(run), 'utf8')) as { comparison: { file: string }; reference: { file: string } };
  return [setup.comparison.file, setup.reference.file];
}

for (const id of references) {
  test(`EX-07 Results sheet of ${id}`, async ({ page, folder, browserName }) => {
    test.skip(browserName !== 'chromium', 'EX-07 runs in Chromium (live folder mode)');
    const runs = runsWithGrid(id);
    const withExpectedGrid = new Set(runsWithExpectedGrid(id));
    test.setTimeout(30_000 + 30_000 * runs.length);
    await folder.fill({ only: [...new Set(runs.flatMap(setupFiles))] });
    await folder.choose();
    for (const [i, run] of runs.entries()) {
      if (i > 0) await backToSetup(page);
      const { setup, results: ran } = await runSetupToResults(page, setupPath(run));
      const screen = await readWholeResultsGrid(page);
      const exported = await exportToFolder(page, folder);
      const results = (await openWorkbook(exported.bytes)).getWorksheet('Results')!;
      const sheet = sheetTable(results);

      // The screen shows the side labels shortened, the export in full (F26): runs UI-09 and UI-18, with the same
      // file and sheet on both sides, have labels longer than 24 characters. Columns are matched by position.
      const full = sideLabels(setup);
      const short = screenLabels(setup);
      const fullColumns = gridColumns(ran.compareColumns, full);
      expect(sheet.headers, `columns of run ${run}`).toEqual(fullColumns.map((column) => column.header));
      expect(screen.headers, `screen columns of run ${run}`).toEqual(gridColumns(ran.compareColumns, short).map((column) => column.header));
      expect(sheet.rows.map((row) => cellDisplay(row[0]!)), `rows of run ${run}`).toEqual(screen.rows.map((row) => row.texts[0]));
      screen.rows.forEach((row, r) => {
        const gridRow = ran.grid[r]!;
        const fullTexts = gridRowTexts(gridRow, full);
        const shortTexts = gridRowTexts(gridRow, short);
        fullColumns.forEach(({ id, header }, c) => {
          const cell = sheet.rows[r]![c]!;
          const where = `run ${run}, key ${row.texts[0]}, column ${header}`;
          expect(row.texts[c], `screen ${where}`).toBe(shortTexts[id]);
          expect(cellDisplay(cell), where).toBe(fullTexts[id]);
          expect(fillOf(cell), `fill of ${where}`).toBe(SCREEN_FILLS[row.backgrounds[c]!] ?? null);
          if (id === 'All Match' || id.endsWith('_Match')) {
            const shape = cellShape(cell);
            const typed = shape.type === 'boolean' || shape.type === 'empty' || (shape.type === 'text' && shape.text === onlyInText(full.comparison));
            expect(typed, `type of ${where}`).toBe(true);
          }
        });
      });

      if (!withExpectedGrid.has(run)) continue;
      const expected = expectedGridTexts(run, full);
      expect(sheet.headers, `columns of run ${run}`).toEqual(expected.headers);
      expected.rows.forEach((want, r) => {
        for (const header of expected.headers) {
          const got = cellDisplay(sheet.rows[r]![sheet.headers.indexOf(header)]!);
          expect(got, `run ${run}, key ${want.Key}, column ${header} (expected grid)`).toBe(want[header]);
        }
      });
    }
  });
}
