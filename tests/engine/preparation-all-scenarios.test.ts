/**
 * Preparation of every other run with a known expected result. The Phase 1 acceptance list is in
 * phase-1-scenarios.test.ts; this file checks the same preparation output (rows, keys, original values, duplicate
 * keys) for every remaining run, so reading and key rules are exercised on all the test data, including the data
 * issues Phase 2 added (`Possible decimal comma`, `Non-numeric value in aggregated column`).
 */
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ExpectedFile, RunExpectation } from '../../scripts/test-data/expected-schema';
import { hasFilters } from '../../src/engine';
import {
  TEST_DATA,
  dataIssuesShape,
  duplicatesShape,
  expectedDataIssuesShape,
  expectedDuplicatesShape,
  expectedSideShape,
  findRunExpectation,
  loadExpected,
  preparedSideShape,
  runSetup,
  sideHeaders,
} from './harness';
import { PHASE_1_IDS } from './phase-1-ids';

const expectedFiles: ExpectedFile[] = readdirSync(path.join(TEST_DATA, 'expected'))
  .filter((name) => name.endsWith('.json'))
  .map((name) => loadExpected(name.replace(/\.json$/, '')));

function fullExpectation(run: RunExpectation): Extract<RunExpectation, { scope: 'full' }> | null {
  const target = run.scope === 'sameResultsAs' ? findRunExpectation(run.sameResultsAs, expectedFiles) : run;
  return target.scope === 'full' ? target : null;
}

/** Every run outside the Phase 1 list whose expected prepared rows are known (directly or through sameResultsAs). */
const runs = expectedFiles
  .filter((file) => !PHASE_1_IDS.includes(file.id))
  .flatMap((file) => file.runs.map((run) => ({ id: file.id, run, expectation: fullExpectation(run) })))
  .filter((entry): entry is typeof entry & { expectation: NonNullable<typeof entry.expectation> } => entry.expectation !== null);

describe.each(runs)('$id run $run.run', ({ run, expectation }) => {
  const mode = run.scope === 'full' ? 'typed' : 'display';
  it('prepares rows, keys, values, data issues and duplicate keys as expected', () => {
    const outcome = runSetup(run.run);
    expect(outcome.kind).toBe('prepared');
    if (outcome.kind !== 'prepared') return;
    const { setup, prepared } = outcome;
    const filtered = hasFilters(setup);
    expect(preparedSideShape(prepared.comparison, sideHeaders(setup, 'comparison'), mode, filtered)).toEqual(
      expectedSideShape(expectation.prepared.comparison, mode),
    );
    expect(preparedSideShape(prepared.reference, sideHeaders(setup, 'reference'), mode, filtered)).toEqual(
      expectedSideShape(expectation.prepared.reference, mode),
    );
    expect(dataIssuesShape(prepared.dataIssues, mode)).toEqual(
      expectedDataIssuesShape(expectation.dataIssues, mode),
    );
    expect(duplicatesShape(prepared)).toEqual(expectedDuplicatesShape(expectation));
  });
});
