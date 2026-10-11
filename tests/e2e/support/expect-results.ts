/** Compares a run made in the app with the expected results (test-data/expected), using the engine tests' projections. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect } from '@playwright/test';
import type { Results, Setup } from '../../../src/engine';
import type { ExpectedFile, RunExpectation } from '../../../scripts/test-data/expected-schema';
import { expectedResultsShape, findRunExpectation, loadExpected, resultsShape, summaryShape, TEST_DATA } from '../../engine/harness';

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
