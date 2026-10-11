/**
 * Runs test-data Setups through the engine and projects the engine's output onto the shape of
 * `test-data/expected/` (scripts/test-data/expected-schema.ts), so scenario tests can compare the two.
 *
 * Phase 1 compares what preparation produces (SPEC §12 Phase 1): source rows, skipped empty rows, row numbers,
 * composite key parts, displayed keys, original values, data issues and duplicate keys. Statuses, duplicate
 * handling, the grid, exceptions and the summary come from Phase 2.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  loadSheets,
  prepare,
  type DataIssue,
  type PreparedData,
  type PreparedSide,
  type Setup,
  type ValidationFailure,
  type Value,
} from '../../src/engine';
import {
  expectedFileSchema,
  type DataIssue as ExpectedDataIssue,
  type ExpectedFile,
  type RunExpectation,
  type Value as ExpectedValue,
} from '../../scripts/test-data/expected-schema';
import { setupFileSchema, type SetupFile } from '../../scripts/test-data/setup-schema';

export const TEST_DATA = path.resolve(import.meta.dirname, '../../test-data');

export function loadExpected(id: string): ExpectedFile {
  return expectedFileSchema.parse(JSON.parse(readFileSync(path.join(TEST_DATA, 'expected', `${id}.json`), 'utf8')));
}

/** A run's Setup: `setups/<run>.pramaan.json`, or `<run>.pramaan.json` at the top level (C16). */
export function loadSetup(run: string): SetupFile {
  for (const candidate of [path.join(TEST_DATA, 'setups', `${run}.pramaan.json`), path.join(TEST_DATA, `${run}.pramaan.json`)]) {
    try {
      return setupFileSchema.parse(JSON.parse(readFileSync(candidate, 'utf8')));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
  throw new Error(`no Setup for run ${run}`);
}

export function readTestFile(name: string): Uint8Array | null {
  try {
    return new Uint8Array(readFileSync(path.join(TEST_DATA, name)));
  } catch {
    return null;
  }
}

export type RunOutcome =
  | { kind: 'blocked'; failures: ValidationFailure[] }
  | { kind: 'prepared'; setup: Setup; prepared: PreparedData };

/** Reads a run's files and prepares it, as the app does at Run (re-read, header checks, prepare). */
export function runSetup(run: string): RunOutcome {
  const setup = loadSetup(run);
  const files = {
    comparison: { name: setup.comparison.file, bytes: readTestFile(setup.comparison.file) },
    reference: { name: setup.reference.file, bytes: readTestFile(setup.reference.file) },
  };
  const loaded = loadSheets(setup, files);
  if (!loaded.ok) return { kind: 'blocked', failures: loaded.failures };
  return { kind: 'prepared', setup, prepared: prepare(setup, loaded) };
}

/** Finds a run's expectation across all expected files. */
export function findRunExpectation(run: string, files: ExpectedFile[]): RunExpectation {
  for (const file of files) {
    const found = file.runs.find((candidate) => candidate.run === run);
    if (found && found.scope !== 'sameResultsAs') return found;
    if (found && found.scope === 'sameResultsAs') return findRunExpectation(found.sameResultsAs, files);
  }
  throw new Error(`no expectation for run ${run}`);
}

// ---- projections ---------------------------------------------------------------------------------------------

export function projectValue(value: Value): ExpectedValue {
  switch (value.type) {
    case 'blank':
      return { type: 'blank' };
    case 'text':
      return { type: 'text', text: value.text };
    case 'number':
      return { type: 'number', number: value.number, display: value.display };
    case 'date':
      return value.time === undefined
        ? { type: 'date', date: value.date, display: value.display }
        : { type: 'date', date: value.date, time: value.time, display: value.display };
    case 'boolean':
      return { type: 'boolean', boolean: value.boolean };
    case 'error':
      return { type: 'error', error: value.error };
  }
}

/** The display text of an expected value, as defined by convention C18. */
export function expectedDisplay(value: ExpectedValue): string {
  switch (value.type) {
    case 'blank':
      return '';
    case 'text':
      return value.text;
    case 'number':
    case 'date':
      return value.display;
    case 'boolean':
      return value.boolean ? 'TRUE' : 'FALSE';
    case 'error':
      return value.error;
  }
}

type Mode = 'typed' | 'display';

function valueIn(mode: Mode, value: ExpectedValue): unknown {
  return mode === 'typed' ? value : expectedDisplay(value);
}

/** The comparable form of a prepared side: everything but statuses and Groups. */
export function preparedSideShape(side: PreparedSide, headers: string[], mode: Mode) {
  return {
    sourceRows: side.sourceRows,
    skippedEmptyRows: side.skippedEmptyRows,
    rows: side.rows.map((row) => ({
      row: row.row,
      keyParts: row.keyParts.map((part) => part.toLowerCase()),
      displayedKey: row.displayedKey,
      values: Object.fromEntries(headers.map((header, i) => [header, valueIn(mode, projectValue(row.values[i]!))])),
    })),
  };
}

export function expectedSideShape(side: Extract<RunExpectation, { scope: 'full' }>['prepared']['comparison'], mode: Mode) {
  return {
    sourceRows: side.sourceRows,
    skippedEmptyRows: side.skippedEmptyRows,
    rows: side.rows.map((row) => ({
      row: row.row,
      keyParts: row.keyParts.map((part) => part.toLowerCase()),
      displayedKey: row.displayedKey,
      values: Object.fromEntries(Object.entries(row.values).map(([header, value]) => [header, valueIn(mode, value)])),
    })),
  };
}

function sortByJson<T>(items: T[]): T[] {
  return items.map((item) => [JSON.stringify(item), item] as const).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, item]) => item);
}

export function dataIssuesShape(issues: DataIssue[], mode: Mode) {
  return sortByJson(
    issues.map((issue) => ({
      side: issue.side,
      rows: issue.rows,
      column: issue.column,
      value: valueIn(mode, projectValue(issue.value)),
      type: issue.type,
    })),
  );
}

export function expectedDataIssuesShape(issues: ExpectedDataIssue[], mode: Mode) {
  return sortByJson(issues.map((issue) => ({ ...issue, value: valueIn(mode, issue.value) })));
}

export function duplicatesShape(prepared: PreparedData) {
  return sortByJson(prepared.duplicates.map(({ displayedKey, repeatsOn, rows }) => ({ displayedKey, repeatsOn, rows })));
}

export function expectedDuplicatesShape(expectation: Extract<RunExpectation, { scope: 'full' }>) {
  return sortByJson(expectation.duplicates.map(({ displayedKey, repeatsOn, rows }) => ({ displayedKey, repeatsOn, rows })));
}

export function sideHeaders(setup: Setup, side: 'comparison' | 'reference'): string[] {
  return setup.comparePairs.map((pair) => pair[side] ?? '');
}
