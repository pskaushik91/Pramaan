/**
 * Runs test-data Setups through the engine and projects the engine's output onto the shape of
 * `test-data/expected/` (scripts/test-data/expected-schema.ts), so scenario tests can compare the two.
 *
 * Phase 1 compares what preparation produces (SPEC §12 Phase 1): source rows, skipped empty rows, row numbers,
 * composite key parts, displayed keys, original values, data issues and duplicate keys. Phase 2 compares the full
 * results model: row statuses, Groups, duplicate handling, the grid, exceptions and the summary (`resultsShape`).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  finishRun,
  hasFilters,
  loadSheets,
  prepare,
  round10,
  startRun,
  type DataIssue,
  type DuplicateCounts,
  type PreparedData,
  type PreparedSide,
  type Results,
  type ResultsSide,
  type Setup,
  type Sheet,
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
import { setupOfFile } from '../../src/setup/setup-file';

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

function runFiles(setup: Setup) {
  return {
    comparison: { name: setup.comparison.file, bytes: readTestFile(setup.comparison.file) },
    reference: { name: setup.reference.file, bytes: readTestFile(setup.reference.file) },
  };
}

/** Reads a run's files and prepares it (re-read, header checks, prepare), without the §4.8 pairing checks. */
export function runSetup(run: string): RunOutcome {
  const setup = setupOfFile(loadSetup(run));
  const files = runFiles(setup);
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

/**
 * The rows a side's row filters removed (F31), projected only when the run's Setup has a row filter (`filtered`), so
 * that the expectations of runs without row filters keep their shape.
 */
function filteredOutShape(filtered: boolean, rows: readonly { row: number }[]) {
  return filtered ? { filteredOutRows: rows.map((row) => row.row) } : {};
}

/** The comparable form of a prepared side: everything but statuses and Groups. */
export function preparedSideShape(side: PreparedSide, headers: string[], mode: Mode, filtered = false) {
  return {
    sourceRows: side.sourceRows,
    skippedEmptyRows: side.skippedEmptyRows,
    rows: side.rows.map((row) => ({
      row: row.row,
      keyParts: row.keyParts.map((part) => part.toLowerCase()),
      displayedKey: row.displayedKey,
      values: Object.fromEntries(headers.map((header, i) => [header, valueIn(mode, projectValue(row.values[i]!))])),
    })),
    ...filteredOutShape(filtered, side.filteredOutRows),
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
    ...(side.filteredOutRows ? { filteredOutRows: side.filteredOutRows } : {}),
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

// ---- Phase 2: full runs and the results model --------------------------------------------------------------------

export type FullRunOutcome =
  | { kind: 'blocked'; failures: ValidationFailure[] }
  | { kind: 'results'; setup: Setup; results: Results; duplicateCounts: DuplicateCounts; sheets: { comparison: Sheet; reference: Sheet } };

/** A whole run as the app does it: re-read, validate, prepare, then (duplicates confirmed) handle, aggregate, compare. */
export function runFull(run: string): FullRunOutcome {
  const setup = setupOfFile(loadSetup(run));
  const started = startRun(setup, runFiles(setup));
  if (!started.ok) return { kind: 'blocked', failures: started.failures };
  return {
    kind: 'results',
    setup,
    results: finishRun(setup, started.prepared),
    duplicateCounts: started.duplicateCounts,
    sheets: started.sheets,
  };
}

type FullExpectation = Extract<RunExpectation, { scope: 'full' }>;

/** Aggregated numbers are compared after rounding to 10 decimal places (convention C10). */
function roundedValue(value: ExpectedValue): ExpectedValue {
  return value.type === 'number' ? { ...value, number: round10(value.number) } : value;
}

function cellIn(mode: Mode, value: ExpectedValue | null): unknown {
  return value === null ? null : valueIn(mode, roundedValue(value));
}

function valuesByHeader(headers: string[], values: Value[], mode: Mode) {
  return Object.fromEntries(headers.map((header, i) => [header, cellIn(mode, projectValue(values[i]!))]));
}

function resultsSideShape(side: ResultsSide, headers: string[], mode: Mode, filtered: boolean) {
  return {
    sourceRows: side.sourceRows,
    skippedEmptyRows: side.skippedEmptyRows,
    rows: side.rows.map((row) => ({
      row: row.row,
      keyParts: row.keyParts.map((part) => part.toLowerCase()),
      displayedKey: row.displayedKey,
      status: row.status,
      values: valuesByHeader(headers, row.values, mode),
    })),
    ...(side.groups
      ? {
          groups: side.groups.map((group) => ({
            displayedKey: group.displayedKey,
            rows: group.rows,
            values: valuesByHeader(headers, group.values, mode),
          })),
        }
      : {}),
    ...filteredOutShape(filtered, side.filteredOutRows),
  };
}

function expectedResultsSideShape(side: FullExpectation['prepared']['comparison'], mode: Mode) {
  const values = (byHeader: Record<string, ExpectedValue>) =>
    Object.fromEntries(Object.entries(byHeader).map(([header, value]) => [header, cellIn(mode, value)]));
  return {
    sourceRows: side.sourceRows,
    skippedEmptyRows: side.skippedEmptyRows,
    rows: side.rows.map((row) => ({
      row: row.row,
      keyParts: row.keyParts.map((part) => part.toLowerCase()),
      displayedKey: row.displayedKey,
      status: row.status,
      values: values(row.values),
    })),
    ...(side.groups
      ? { groups: side.groups.map((group) => ({ displayedKey: group.displayedKey, rows: group.rows, values: values(group.values) })) }
      : {}),
    ...(side.filteredOutRows ? { filteredOutRows: side.filteredOutRows } : {}),
  };
}

/** Duplicate keys in a canonical order, whatever the key order of their objects (compared order-insensitively, C19). */
function sortDuplicates<T extends { displayedKey: string; rows: { comparison: number[]; reference: number[] } }>(items: T[]): T[] {
  const order = (item: T) => JSON.stringify([item.displayedKey, item.rows.comparison, item.rows.reference]);
  return [...items].sort((a, b) => (order(a) < order(b) ? -1 : order(a) > order(b) ? 1 : 0));
}

/** The engine's results projected onto the `full` expected shape. Data issues and duplicates are sorted (C19). */
export function resultsShape(setup: Setup, results: Results, mode: Mode) {
  const filtered = hasFilters(setup);
  return {
    prepared: {
      comparison: resultsSideShape(results.comparison, sideHeaders(setup, 'comparison'), mode, filtered),
      reference: resultsSideShape(results.reference, sideHeaders(setup, 'reference'), mode, filtered),
    },
    dataIssues: dataIssuesShape(results.dataIssues, mode),
    duplicates: sortDuplicates(
      results.duplicates.map(({ displayedKey, repeatsOn, rows, handling }) => ({ displayedKey, repeatsOn, rows, handling })),
    ),
    grid: results.grid.map((row) => ({
      key: row.key,
      keyStatus: row.keyStatus,
      duplicateNote: row.duplicateNote,
      allMatch: row.allMatch,
      columns: row.columns.map((column) => ({
        column: column.column,
        reference: cellIn(mode, column.reference && projectValue(column.reference)),
        comparison: cellIn(mode, projectValue(column.comparison)),
        match: column.match,
      })),
      sourceRows: row.sourceRows,
    })),
    exceptions: results.exceptions.map((row) => ({
      key: row.key,
      sourceRows: row.sourceRows,
      values: row.values.map((value) => ({ column: value.column, reference: cellIn(mode, projectValue(value.reference)) })),
    })),
    summary: summaryShape(results),
  };
}

export function expectedResultsShape(expectation: FullExpectation, mode: Mode) {
  return {
    prepared: {
      comparison: expectedResultsSideShape(expectation.prepared.comparison, mode),
      reference: expectedResultsSideShape(expectation.prepared.reference, mode),
    },
    dataIssues: expectedDataIssuesShape(expectation.dataIssues, mode),
    duplicates: sortDuplicates(expectation.duplicates),
    grid: expectation.grid.map((row) => ({
      ...row,
      columns: row.columns.map((column) => ({
        ...column,
        reference: cellIn(mode, column.reference),
        comparison: cellIn(mode, column.comparison),
      })),
    })),
    exceptions: expectation.exceptions.map((row) => ({
      ...row,
      values: row.values.map((value) => ({ column: value.column, reference: cellIn(mode, value.reference) })),
    })),
    summary: expectation.summary,
  };
}

/**
 * The summary counts in the expected shape (extra on-screen fields, such as hidden row counts, are left out). The row
 * filter counts are given only when the run's Setup has a row filter (F31).
 */
export function summaryShape(results: Results) {
  const { summary } = results;
  const filtered = hasFilters(results.setup);
  const side = ({ sourceRows, comparedRows, duplicateKeys, duplicateRows, filteredOutRows, strandedKeys }: Results['summary']['comparison']) => ({
    sourceRows,
    comparedRows,
    duplicateKeys,
    duplicateRows,
    ...(filtered ? { filteredOutRows, strandedKeys } : {}),
  });
  return {
    comparison: side(summary.comparison),
    reference: side(summary.reference),
    found: summary.found,
    onlyInComparison: summary.onlyInComparison,
    onlyInReference: summary.onlyInReference,
    duplicateExcludedKeys: summary.duplicateExcludedKeys,
    duplicateNotUsedRows: summary.duplicateNotUsedRows,
    mismatchesByColumn: summary.mismatchesByColumn,
    allMatchFalse: summary.allMatchFalse,
    dataIssuesByType: summary.dataIssuesByType,
  };
}
