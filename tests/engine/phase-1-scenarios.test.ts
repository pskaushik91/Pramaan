/**
 * Phase 1 scenario tests (SPEC §12 Phase 1): the test-data files run through the engine, and the prepared rows,
 * composite keys, displayed keys, duplicate keys and data issues are compared with `test-data/expected/`.
 * Scenarios IN-01 to IN-20, IN-22 to IN-25, KY-01 to KY-13 and DU-01 to DU-03.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { headerTexts, listSheets, readSheet } from '../../src/engine';
import { classifyEntry } from '../../src/folder';
import type { ExpectedFile, RunExpectation } from '../../scripts/test-data/expected-schema';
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
  readTestFile,
  runSetup,
  sideHeaders,
} from './harness';
import { PHASE_1_IDS } from './phase-1-ids';


const expectedFiles: ExpectedFile[] = readdirSync(path.join(TEST_DATA, 'expected'))
  .filter((name) => name.endsWith('.json'))
  .map((name) => loadExpected(name.replace(/\.json$/, '')));

type FullExpectation = Extract<RunExpectation, { scope: 'full' }>;

/** Compares a prepared run with a `full` expectation: typed values, or display text for `sameResultsAs` (C18). */
function expectPreparedRun(run: string, expectation: FullExpectation, mode: 'typed' | 'display') {
  const outcome = runSetup(run);
  expect(outcome.kind, `run ${run} should not be blocked`).toBe('prepared');
  if (outcome.kind !== 'prepared') return;
  const { setup, prepared } = outcome;
  expect(preparedSideShape(prepared.comparison, sideHeaders(setup, 'comparison'), mode), 'Comparison side').toEqual(
    expectedSideShape(expectation.prepared.comparison, mode),
  );
  expect(preparedSideShape(prepared.reference, sideHeaders(setup, 'reference'), mode), 'Reference side').toEqual(
    expectedSideShape(expectation.prepared.reference, mode),
  );
  expect(dataIssuesShape(prepared.dataIssues, mode), 'data issues').toEqual(expectedDataIssuesShape(expectation.dataIssues, mode));
  expect(duplicatesShape(prepared), 'duplicate keys').toEqual(expectedDuplicatesShape(expectation));
}

/** The folder scan at engine level: top-level files only, classified by name, unreadable files marked. */
function scanTestData() {
  const listed: string[] = [];
  const unreadable: string[] = [];
  const savedSetups: string[] = [];
  for (const entry of readdirSync(TEST_DATA, { withFileTypes: true })) {
    if (!entry.isFile()) continue; // subfolders are never scanned
    const kind = classifyEntry(entry.name);
    if (kind === 'setup') savedSetups.push(entry.name);
    if (kind !== 'spreadsheet') continue;
    const sheets = listSheets(entry.name, readTestFile(entry.name)!);
    (sheets.ok ? listed : unreadable).push(entry.name);
  }
  return { listed, unreadable, savedSetups };
}

const sourceHashes = new Map<string, string>();
const hashFile = (name: string) => createHash('sha256').update(readFileSync(path.join(TEST_DATA, name))).digest('hex');

beforeAll(() => {
  for (const name of ['Comparison.xlsx', 'Reference.xlsx']) sourceHashes.set(name, hashFile(name));
});

describe.each(PHASE_1_IDS)('%s', (id) => {
  const file = expectedFiles.find((candidate) => candidate.id === id)!;

  for (const run of file.runs) {
    if (run.scope === 'full') {
      it(`run ${run.run}: prepared rows, keys, data issues and duplicate keys`, () => {
        expectPreparedRun(run.run, run, 'typed');
      });
    } else if (run.scope === 'sameResultsAs') {
      it(`run ${run.run}: same results as ${run.sameResultsAs} (C18)`, () => {
        const target = findRunExpectation(run.sameResultsAs, expectedFiles);
        expect(target.scope).toBe('full');
        if (target.scope === 'full') expectPreparedRun(run.run, target, 'display');
      });
    } else if (run.scope === 'blocked') {
      it(`run ${run.run}: blocked with the expected messages`, () => {
        const outcome = runSetup(run.run);
        expect(outcome.kind).toBe('blocked');
        if (outcome.kind !== 'blocked') return;
        expect(outcome.failures).toHaveLength(run.validation.length);
        for (const expected of run.validation) {
          const failure = outcome.failures.find((candidate) => candidate.problem === expected.problem);
          expect(failure, expected.problem).toBeDefined();
          expect(failure!.table).toBe(expected.table);
          if (expected.row !== undefined) expect(failure!.row).toBe(expected.row);
          if (expected.message !== undefined) expect(failure!.message).toBe(expected.message);
          for (const text of expected.mustMention) expect(failure!.message.toLowerCase()).toContain(text.toLowerCase());
        }
      });
    }
  }

  for (const assertion of file.assertions ?? []) {
    if (assertion.type === 'workbookSheets') {
      it(`lists the sheets of ${assertion.file}`, () => {
        expect(listSheets(assertion.file, readTestFile(assertion.file)!)).toEqual({ ok: true, sheetNames: assertion.sheets });
      });
    } else if (assertion.type === 'headers') {
      it(`reads the row-1 headers of ${assertion.file} exactly`, () => {
        const result = readSheet(assertion.file, readTestFile(assertion.file)!, assertion.sheet);
        expect(result.ok).toBe(true);
        if (result.ok) expect(headerTexts(result.sheet)).toEqual(assertion.headers);
      });
    } else if (assertion.type === 'folderListing') {
      it('folder scan: listed, unreadable and not listed files', () => {
        const scan = scanTestData();
        for (const name of assertion.listed) expect(scan.listed, name).toContain(name);
        for (const name of assertion.unreadable) expect(scan.unreadable, name).toContain(name);
        for (const name of assertion.notListed) {
          expect(scan.listed, name).not.toContain(name);
          expect(scan.unreadable, name).not.toContain(name);
        }
        for (const name of assertion.savedSetups ?? []) expect(scan.savedSetups, name).toContain(name);
      });
    } else if (assertion.type === 'message' && assertion.text === "Can't read this file") {
      it('marks unreadable files "Can\'t read this file"', async () => {
        const { UNREADABLE_MESSAGE } = await import('../../src/engine');
        expect(UNREADABLE_MESSAGE).toBe(assertion.text);
      });
    }
  }
});

describe('IN-22: no date shifts under either time zone', () => {
  it(`runs under TZ=${process.env.TZ}, and Main row 2 keeps Trade Date 2027-03-01 (01/03/2027)`, () => {
    expect(['Asia/Kolkata', 'UTC']).toContain(process.env.TZ);
    const outcome = runSetup('Main-tz');
    expect(outcome.kind).toBe('prepared');
    if (outcome.kind !== 'prepared') return;
    const row = outcome.prepared.comparison.rows.find((candidate) => candidate.row === 2)!;
    expect(row.displayedKey).toBe('T1001|FX-LDN');
    expect(row.values[1]).toMatchObject({ type: 'date', date: '2027-03-01', display: '01/03/2027' });
  });
});

describe('IN-23: source files are never modified', () => {
  it('prepares every Phase 1 run without changing the source workbooks', () => {
    for (const id of PHASE_1_IDS) {
      for (const run of expectedFiles.find((candidate) => candidate.id === id)!.runs) runSetup(run.run);
    }
  });

  afterAll(() => {
    for (const [name, hash] of sourceHashes) expect(hashFile(name), name).toBe(hash);
  });
});
