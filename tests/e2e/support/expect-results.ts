/** Compares a run made in the app with the expected results (test-data/expected), using the engine tests' projections. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect } from '@playwright/test';
import type { Results, Setup } from '../../../src/engine';
import type { ExpectedFile, RunExpectation, Summary } from '../../../scripts/test-data/expected-schema';
import { expectedDisplay, expectedResultsShape, findRunExpectation, loadExpected, resultsShape, summaryShape, TEST_DATA } from '../../engine/harness';

const expectedFiles: ExpectedFile[] = readdirSync(path.join(TEST_DATA, 'expected'))
  .filter((name) => name.endsWith('.json'))
  .map((name) => loadExpected(name.replace(/\.json$/, '')));

/** The expectation a run is checked against, following `sameResultsAs` to its end; `display` when it was followed. */
function expectationFor(run: string): { expectation: RunExpectation; mode: 'typed' | 'display' } {
  for (const file of expectedFiles) {
    const found = file.runs.find((candidate) => candidate.run === run);
    if (found?.scope === 'sameResultsAs') return { expectation: findRunExpectation(found.sameResultsAs, expectedFiles), mode: 'display' };
    if (found) return { expectation: found, mode: 'typed' };
  }
  throw new Error(`no expectation for run ${run}`);
}

/** The app's run gives the results expected for `run`: the whole results model for `full`, the counts for `summary`. */
export function expectResults(actual: { setup: Setup; results: Results }, run: string): void {
  const { expectation, mode } = expectationFor(run);
  if (expectation.scope === 'summary') {
    expect(summaryShape(actual.results), `summary of run ${run}`).toEqual(expectation.summary);
    return;
  }
  if (expectation.scope !== 'full') throw new Error(`run ${run} has no results to compare (${expectation.scope})`);
  const got = resultsShape(actual.setup, actual.results, mode);
  const want = expectedResultsShape(expectation, mode);
  expect(got.prepared, `prepared rows of run ${run}`).toEqual(want.prepared);
  expect(got.dataIssues, `data issues of run ${run}`).toEqual(want.dataIssues);
  expect(got.duplicates, `duplicates of run ${run}`).toEqual(want.duplicates);
  expect(got.grid, `grid of run ${run}`).toEqual(want.grid);
  expect(got.exceptions, `exceptions of run ${run}`).toEqual(want.exceptions);
  expect(got.summary, `summary of run ${run}`).toEqual(want.summary);
}

export function expectedSetup(run: string): unknown {
  return JSON.parse(readFileSync(setupPath(run), 'utf8'));
}

export function setupPath(run: string): string {
  const deep = path.join(TEST_DATA, 'setups', `${run}.pramaan.json`);
  return existsSync(deep) ? deep : path.join(TEST_DATA, `${run}.pramaan.json`);
}

/** The summary counts expected for a run (its own, or at the end of its `sameResultsAs` chain). */
export function expectedSummary(run: string): Summary {
  const { expectation } = expectationFor(run);
  if (expectation.scope !== 'full' && expectation.scope !== 'summary') throw new Error(`run ${run} has no summary (${expectation.scope})`);
  return expectation.summary;
}

/** The results grid expected for a run, as display text (convention C18), keyed by the grid's column headers. */
export function expectedGridTexts(run: string): { headers: string[]; rows: Record<string, string>[] } {
  const { expectation } = expectationFor(run);
  if (expectation.scope !== 'full') throw new Error(`run ${run} has no expected grid (${expectation.scope})`);
  const columns = expectation.grid[0]?.columns.map((column) => column.column) ?? Object.keys(expectation.summary.mismatchesByColumn);
  const headers = ['Key', 'Key Status', 'Duplicate Note', 'All Match', ...columns.flatMap((c) => [`${c}_Reference`, `${c}_Comparison`, `${c}_Match`])];
  const matchText = (match: boolean | null) => (match === null ? '' : match ? 'TRUE' : 'FALSE');
  const rows = expectation.grid.map((row) => {
    const texts: Record<string, string> = {
      Key: row.key,
      'Key Status': row.keyStatus,
      'Duplicate Note': row.duplicateNote,
      'All Match': row.allMatch === 'Only in Comparison' ? 'Only in Comparison' : row.allMatch ? 'TRUE' : 'FALSE',
    };
    for (const column of row.columns) {
      texts[`${column.column}_Reference`] = column.reference === null ? '' : expectedDisplay(column.reference);
      texts[`${column.column}_Comparison`] = expectedDisplay(column.comparison);
      texts[`${column.column}_Match`] = matchText(column.match);
    }
    return texts;
  });
  return { headers, rows };
}

/**
 * The runs of a scenario whose expected grid is known (RS-08): a `full` run, or a `sameResultsAs` run whose chain
 * ends at a `full` expectation.
 */
export function runsWithExpectedGrid(id: string): string[] {
  return loadExpected(id)
    .runs.filter((run) => {
      if (run.scope === 'full') return true;
      if (run.scope !== 'sameResultsAs') return false;
      return findRunExpectation(run.sameResultsAs, expectedFiles).scope === 'full';
    })
    .map((run) => run.run);
}

/**
 * The runs of a scenario that produce a results grid (EX-07): every run whose expectation, or the end of its
 * `sameResultsAs` chain, is `full` or `summary`.
 */
export function runsWithGrid(id: string): string[] {
  return loadExpected(id)
    .runs.filter((run) => {
      if (run.scope === 'full' || run.scope === 'summary') return true;
      if (run.scope !== 'sameResultsAs') return false;
      const end = findRunExpectation(run.sameResultsAs, expectedFiles).scope;
      return end === 'full' || end === 'summary';
    })
    .map((run) => run.run);
}
