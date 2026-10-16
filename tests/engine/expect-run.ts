/**
 * Checks one expected run against a full engine run (Phase 2): `full` runs compare the whole results model,
 * `sameResultsAs` runs compare it by display text (C18), `summary` runs compare the summary counts and `blocked` runs
 * compare the validation failures.
 */
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { expect } from 'vitest';
import type { ValidationFailure } from '../../src/engine';
import type { ExpectedFile, RunExpectation, ValidationFailure as ExpectedFailure } from '../../scripts/test-data/expected-schema';
import { TEST_DATA, expectedResultsShape, findRunExpectation, loadExpected, resultsShape, runFull, summaryShape } from './harness';

export const expectedFiles: ExpectedFile[] = readdirSync(path.join(TEST_DATA, 'expected'))
  .filter((name) => name.endsWith('.json'))
  .map((name) => loadExpected(name.replace(/\.json$/, '')));

/** Compares a run's results with an expectation; `sameResultsAs` follows its chain to the end (C18). */
export function expectRun(expectation: RunExpectation, run = expectation.run, mode: 'typed' | 'display' = 'typed'): void {
  if (expectation.scope === 'sameResultsAs') {
    expectRun(findRunExpectation(expectation.sameResultsAs, expectedFiles), run, 'display');
    return;
  }
  const outcome = runFull(run);
  if (expectation.scope === 'blocked') {
    expect(outcome.kind, `run ${run} should be blocked`).toBe('blocked');
    if (outcome.kind === 'blocked') expectFailures(outcome.failures, expectation.validation);
    return;
  }
  expect(outcome.kind, `run ${run} should not be blocked: ${outcome.kind === 'blocked' ? outcome.failures.map((f) => f.message).join(' | ') : ''}`).toBe('results');
  if (outcome.kind !== 'results') return;
  if (expectation.scope === 'summary') {
    expect(summaryShape(outcome.results), 'summary').toEqual(expectation.summary);
    return;
  }
  const actual = resultsShape(outcome.setup, outcome.results, mode);
  const expected = expectedResultsShape(expectation, mode);
  expect(actual.prepared.comparison, 'prepared Comparison side').toEqual(expected.prepared.comparison);
  expect(actual.prepared.reference, 'prepared Reference side').toEqual(expected.prepared.reference);
  expect(actual.dataIssues, 'data issues').toEqual(expected.dataIssues);
  expect(actual.duplicates, 'duplicates').toEqual(expected.duplicates);
  expect(actual.grid, 'grid').toEqual(expected.grid);
  expect(actual.exceptions, 'exceptions').toEqual(expected.exceptions);
  expect(actual.summary, 'summary').toEqual(expected.summary);
}

/**
 * Exactly the expected failures, each with its problem, table, row and header, the verbatim message where SPEC
 * quotes one, and every `mustMention` string (case-insensitive).
 */
export function expectFailures(actual: ValidationFailure[], expected: ExpectedFailure[]): void {
  const describe = (failures: { problem: string; table?: string; row?: number; side?: string }[]) =>
    failures.map((f) => `${f.problem}/${f.table}/${f.row ?? '-'}/${f.side ?? '-'}`).sort();
  expect(describe(actual), 'failures').toEqual(describe(expected));
  for (const want of expected) {
    const failure = actual.find((f) => f.problem === want.problem && f.table === want.table && f.row === want.row && f.side === want.side)!;
    if (want.header !== undefined) expect(failure.header, `${want.problem} header`).toBe(want.header);
    if (want.message !== undefined) expect(failure.message, `${want.problem} message`).toBe(want.message);
    for (const text of want.mustMention) {
      expect(failure.message.toLowerCase(), `${want.problem} message mentions "${text}"`).toContain(text.toLowerCase());
    }
  }
}
