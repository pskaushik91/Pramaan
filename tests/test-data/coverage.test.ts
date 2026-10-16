import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as XLSX from 'xlsx';
import { afterEach, describe, expect, it } from 'vitest';
import { checkTestData } from '../../scripts/test-data/check';
import type { Scenario } from '../../scripts/test-data/model';
import { scenarios } from '../../scripts/test-data/scenarios/index';
import type { SetupFile } from '../../scripts/test-data/setup-schema';
import { specScenarioIds } from '../../scripts/test-data/spec-ids';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const specText = readFileSync(join(repoRoot, 'SPEC.md'), 'utf8');

describe('specScenarioIds', () => {
  const ids = specScenarioIds(specText);
  it('returns the 174 IDs of the SPEC section 13 tables, in order', () => {
    expect(ids).toHaveLength(174);
    expect(ids[0]).toBe('IN-01');
    expect(ids[ids.length - 1]).toBe('RF-19');
    expect(ids).toContain('KY-07');
    expect(new Set(ids).size).toBe(174);
  });
});

// ---------------------------------------------------------------- checkTestData fixture

const tinySpec = [
  '## 13. Test scenarios',
  '',
  '| ID | Scenario | Expected |',
  '|---|---|---|',
  '| KY-01 | Numeric key | Padded. |',
  '',
].join('\n');

function baseSetup(): SetupFile {
  return {
    format: 'pramaan-setup',
    formatVersion: 1,
    comparison: { file: 'Comparison.xlsx', sheet: 'KY-01', aggregation: 'None', duplicateHandling: 'Exclude' },
    reference: { file: 'Reference.xlsx', sheet: 'KY-01', aggregation: 'None', duplicateHandling: 'Exclude' },
    keyPairs: [{ comparison: 'Trade ID', reference: 'Trade ID' }],
    comparePairs: [{ comparison: 'Notional', reference: 'Notional', function: null }],
    threshold: 0,
    ignoreSign: false,
  };
}

function baseScenario(): Scenario {
  return {
    id: 'KY-01',
    title: 'Numeric key',
    kind: 'engine',
    runs: [{ name: 'KY-01', setup: baseSetup() }],
    outcome: 'Padded to the same key; `Found`.',
  };
}

const num = (n: number) => ({ type: 'number', number: n, display: String(n) });
const counts = (s: number, c: number) => ({ sourceRows: s, comparedRows: c, duplicateKeys: 0, duplicateRows: 0 });

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a loosely typed JSON document the tests mutate freely
type Json = Record<string, any>;

function baseExpected(): Json {
  return {
    id: 'KY-01',
    kind: 'engine',
    runs: [
      {
        run: 'KY-01',
        scope: 'full',
        prepared: {
          comparison: {
            sourceRows: 2,
            skippedEmptyRows: [3],
            rows: [
              { row: 2, keyParts: ['24'], displayedKey: '24', status: 'Found', values: { Notional: num(100) } },
              { row: 4, keyParts: ['25'], displayedKey: '25', status: 'Only in Comparison', values: { Notional: num(50) } },
            ],
          },
          reference: {
            sourceRows: 1,
            skippedEmptyRows: [],
            rows: [{ row: 2, keyParts: ['24'], displayedKey: '24', status: 'Found', values: { 'Notional ': num(100) } }],
          },
        },
        dataIssues: [
          {
            side: 'Comparison',
            rows: [4],
            column: 'Trade ID, notional',
            value: { type: 'blank' },
            type: 'Partly blank key',
          },
        ],
        duplicates: [],
        grid: [
          {
            key: '24',
            keyStatus: 'Found',
            duplicateNote: '',
            allMatch: true,
            columns: [{ column: 'Notional', reference: num(100), comparison: num(100), match: true }],
            sourceRows: { comparison: [2], reference: [2] },
          },
          {
            key: '25',
            keyStatus: 'Only in Comparison',
            duplicateNote: '',
            allMatch: 'Only in Comparison',
            columns: [{ column: 'Notional', reference: null, comparison: num(50), match: null }],
            sourceRows: { comparison: [4], reference: [] },
          },
        ],
        exceptions: [],
        summary: {
          comparison: counts(2, 2),
          reference: counts(1, 1),
          found: 1,
          onlyInComparison: 1,
          onlyInReference: 0,
          duplicateExcludedKeys: 0,
          duplicateNotUsedRows: 0,
          mismatchesByColumn: { Notional: 0 },
          allMatchFalse: 0,
          dataIssuesByType: { 'Partly blank key': 1 },
        },
      },
    ],
  };
}

interface Tweaks {
  scenario?: (s: Scenario) => void;
  expected?: (e: Json) => void;
  skipExpected?: boolean;
  skipHeading?: boolean;
  extraScenarios?: Scenario[];
  nfdFileName?: boolean;
  /** Extra files, by path relative to the test-data root (subfolders are created). */
  rootFiles?: Record<string, Buffer>;
  /** Run the orphan-file check (off by default in these fixtures, which hold hand-written files). */
  orphans?: boolean;
  /** Further SPEC section 13 IDs (besides KY-01) for the fixture's spec text. */
  specIds?: string[];
  /** Expected files of the extra scenarios, by scenario ID. */
  extraExpected?: Record<string, Json>;
}

const specWith = (ids: string[]): string =>
  [tinySpec.trimEnd(), ...ids.map((id) => `| ${id} | Scenario ${id} | Outcome. |`), ''].join('\n');

const tempDirs: string[] = [];
afterEach(() => {
  for (const d of tempDirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function writeBook(path: string, sheetName: string, aoa: unknown[][]): void {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa as never), sheetName);
  writeFileSync(path, XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer);
}

function problemsFor(tweaks: Tweaks = {}): string[] {
  const root = mkdtempSync(join(tmpdir(), 'pramaan-check-'));
  tempDirs.push(root);
  mkdirSync(join(root, 'setups'));
  mkdirSync(join(root, 'expected'));
  // Comparison row 3 is empty.
  writeBook(join(root, 'Comparison.xlsx'), 'KY-01', [['Trade ID', 'Notional'], ['24', 100], [null], ['25', 50]]);
  writeBook(join(root, 'Reference.xlsx'), 'KY-01', [['Trade ID', 'Notional '], ['24', 100]]);
  for (const [name, bytes] of Object.entries(tweaks.rootFiles ?? {})) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), bytes);
  }
  const scenario = baseScenario();
  tweaks.scenario?.(scenario);
  // The main scenario last, so its Setup wins when an extra scenario reuses its run name.
  for (const s of [...(tweaks.extraScenarios ?? []), scenario]) {
    for (const run of s.runs) {
      writeFileSync(join(root, 'setups', `${run.name}.pramaan.json`), JSON.stringify(run.setup, null, 2));
    }
  }
  const headings = (tweaks.specIds ?? []).map((id) => `### ${id} — Scenario ${id}\n`).join('');
  writeFileSync(join(root, 'SCENARIOS.md'), tweaks.skipHeading ? '# Scenarios\n' : `# Scenarios\n\n### KY-01 — Numeric key\n${headings}`);
  if (!tweaks.skipExpected) {
    const expected = baseExpected();
    tweaks.expected?.(expected);
    writeFileSync(join(root, 'expected', 'KY-01.json'), JSON.stringify(expected, null, 2));
  }
  for (const [id, json] of Object.entries(tweaks.extraExpected ?? {})) {
    writeFileSync(join(root, 'expected', `${id}.json`), JSON.stringify(json, null, 2));
  }
  return checkTestData({
    root,
    scenarios: [scenario, ...(tweaks.extraScenarios ?? [])],
    specText: tweaks.specIds ? specWith(tweaks.specIds) : tinySpec,
    checkOrphans: tweaks.orphans ?? false,
  });
}

describe('checkTestData', () => {
  it('reports no problems for a consistent fixture', () => {
    expect(problemsFor()).toEqual([]);
  });

  it('reports a missing expected file', () => {
    const p = problemsFor({ skipExpected: true });
    expect(p).toHaveLength(1);
    expect(p[0]).toContain('KY-01');
  });

  it('reports a missing SCENARIOS.md heading', () => {
    const p = problemsFor({ skipHeading: true });
    expect(p).toHaveLength(1);
    expect(p[0]).toContain('KY-01');
  });

  it('reports an unknown run name in the expected file', () => {
    const p = problemsFor({ expected: (e) => (e.runs[0].run = 'nope') });
    // the unknown name, and (check 4) the run left without an expected result
    expect(p).toHaveLength(2);
    expect(p.every((x) => x.startsWith('KY-01:'))).toBe(true);
    expect(p.some((x) => x.includes('"nope"'))).toBe(true);
  });

  it('reports an unknown run named by an assertion', () => {
    const p = problemsFor({
      expected: (e) => (e.assertions = [{ type: 'liveKeyCheck', run: 'ghost', lines: ['x'] }]),
    });
    expect(p).toHaveLength(1);
    expect(p[0]).toContain('ghost');
  });

  it('reports a setup that names a missing sheet', () => {
    const p = problemsFor({ scenario: (s) => (s.runs[0].setup.reference.sheet = 'Nope') });
    expect(p).toHaveLength(1);
    expect(p[0]).toContain('KY-01');
    expect(p[0]).toContain('Nope');
  });

  it('reports a setup that names a missing file', () => {
    const p = problemsFor({ scenario: (s) => (s.runs[0].setup.reference.file = 'Missing.xlsx') });
    expect(p).toHaveLength(1);
    expect(p[0]).toContain('Missing.xlsx');
  });

  it('skips the file and sheet existence check for a run marked allowMissing, and only for it', () => {
    const missing = (allowMissing: boolean) => (s: Scenario) => {
      s.runs[0].setup.reference.sheet = 'Deleted';
      s.runs[0].setup.comparison.file = 'Gone.xlsx';
      if (allowMissing) s.runs[0].allowMissing = true;
    };
    expect(problemsFor({ scenario: missing(true) })).toEqual([]);
    const p = problemsFor({ scenario: missing(false) });
    expect(p).toHaveLength(2);
    expect(p.some((x) => x.includes('Gone.xlsx'))).toBe(true);
    expect(p.some((x) => x.includes('Deleted'))).toBe(true);
  });

  describe('filter columns in a version 2 setup (F31)', () => {
    const withFilter = (comparison: string | null, reference: string | null, allowMissing = false) => (s: Scenario) => {
      const v1 = s.runs[0].setup;
      if (v1.formatVersion !== 1) throw new Error('fixture is version 1');
      s.runs[0].setup = {
        ...v1,
        formatVersion: 2,
        comparison: { ...v1.comparison, filters: [{ column: comparison, condition: 'Is null', values: [] }] },
        reference: { ...v1.reference, filters: [{ column: reference, condition: 'Equal to', values: ['100'] }] },
      };
      if (allowMissing) s.runs[0].allowMissing = true;
    };
    /** The expected results of a run with row filters that remove no row: the filter counts are given on both sides. */
    const nothingRemoved = (e: Json) => {
      const run = e.runs[0];
      for (const side of ['comparison', 'reference']) {
        run.prepared[side].filteredOutRows = [];
        Object.assign(run.summary[side], { filteredOutRows: 0, strandedKeys: 0 });
      }
    };

    it('accepts filter columns that are headers in their sheet, matched by the header matching rule, and empty columns', () => {
      expect(problemsFor({ scenario: withFilter('Trade ID', 'Notional'), expected: nothingRemoved })).toEqual([]);
      expect(problemsFor({ scenario: withFilter(null, null), expected: nothingRemoved })).toEqual([]);
    });

    it('reports a filter column that is not in row 1 of its sheet', () => {
      const p = problemsFor({ scenario: withFilter('Desk', 'Book'), expected: nothingRemoved });
      expect(p).toHaveLength(2);
      expect(p.some((x) => x.includes('comparison filter column "Desk"'))).toBe(true);
      expect(p.some((x) => x.includes('reference filter column "Book"'))).toBe(true);
    });

    it('does not check filter columns of a run marked allowMissing', () => {
      expect(problemsFor({ scenario: withFilter('Desk', 'Book', true), expected: nothingRemoved })).toEqual([]);
    });

    it('requires the filter counts exactly when the Setup has a row filter', () => {
      const missing = problemsFor({ scenario: withFilter('Trade ID', 'Notional') });
      expect(missing).toHaveLength(2);
      expect(missing.every((x) => x.includes('the Setup has row filters, but') && x.includes('has no filteredOutRows'))).toBe(true);
      const extra = problemsFor({ expected: nothingRemoved });
      expect(extra).toHaveLength(2);
      expect(extra.every((x) => x.includes('the Setup has no row filters, but') && x.includes('has filteredOutRows'))).toBe(true);
    });

    it('counts filtered-out rows in sourceRows and checks them against the sheet and the summary', () => {
      // Comparison keeps row 2 and filters out row 4: sourceRows stays 2, comparedRows 1, filteredOutRows 1.
      const removeRow4 = (e: Json) => {
        nothingRemoved(e);
        const run = e.runs[0];
        run.prepared.comparison.rows = run.prepared.comparison.rows.slice(0, 1);
        run.prepared.comparison.filteredOutRows = [4];
        run.grid = run.grid.slice(0, 1);
        Object.assign(run.summary, { onlyInComparison: 0 });
        Object.assign(run.summary.comparison, { comparedRows: 1, filteredOutRows: 1 });
        run.dataIssues = [];
        run.summary.dataIssuesByType = {};
      };
      expect(problemsFor({ scenario: withFilter('Trade ID', 'Notional'), expected: removeRow4 })).toEqual([]);
      const p = problemsFor({
        scenario: withFilter('Trade ID', 'Notional'),
        expected: (e) => {
          removeRow4(e);
          e.runs[0].prepared.comparison.filteredOutRows = [2, 3];
        },
      });
      expect(p.some((x) => x.includes('row 3 is not a non-empty row'))).toBe(true);
      expect(p.some((x) => x.includes('row 2 is both a prepared row and a filtered-out row'))).toBe(true);
      expect(p.some((x) => x.includes('summary.comparison.filteredOutRows is 1, but prepared.comparison.filteredOutRows gives 2'))).toBe(true);
    });
  });

  it('reports an expected row number that is empty in the sheet', () => {
    const p = problemsFor({ expected: (e) => (e.runs[0].prepared.comparison.rows[1].row = 3) });
    expect(p).toHaveLength(1);
    expect(p[0]).toContain('KY-01');
  });

  it('reports an expected row number beyond the sheet', () => {
    const p = problemsFor({ expected: (e) => (e.runs[0].grid[0].sourceRows.reference = [9]) });
    expect(p).toHaveLength(1);
  });

  it('reports a skipped-empty row that is not empty', () => {
    const p = problemsFor({ expected: (e) => (e.runs[0].prepared.comparison.skippedEmptyRows = [2]) });
    expect(p).toHaveLength(1);
  });

  it('reports an unknown header in values', () => {
    const p = problemsFor({
      expected: (e) => {
        e.runs[0].prepared.comparison.rows[0].values = { Nominal: num(100) };
      },
    });
    expect(p).toHaveLength(1);
    expect(p[0]).toContain('KY-01');
    expect(p[0]).toContain('Nominal');
  });

  it('reports an unknown header in a data issue column', () => {
    const p = problemsFor({ expected: (e) => (e.runs[0].dataIssues[0].column = 'Trade ID, Counterparty') });
    expect(p).toHaveLength(1);
    expect(p[0]).toContain('Counterparty');
  });

  it('matches headers after trim and case-fold', () => {
    // Reference header is 'Notional ' in the sheet; Comparison 'Trade ID' is matched case-insensitively.
    const p = problemsFor({
      expected: (e) => {
        e.runs[0].prepared.reference.rows[0].values = { notional: num(100) };
        e.runs[0].prepared.comparison.rows[0].values = { ' NOTIONAL': num(100) };
      },
    });
    expect(p).toEqual([]);
  });

  it('reports a scenario ID that is not in the SPEC', () => {
    const extra = { ...baseScenario(), id: 'ZZ-99' };
    const p = problemsFor({ extraScenarios: [extra] });
    expect(p.some((x) => x.includes('ZZ-99'))).toBe(true);
  });

  it('reports a duplicated scenario ID', () => {
    const p = problemsFor({ extraScenarios: [baseScenario()] });
    expect(p.some((x) => x.includes('KY-01') && /more than once/.test(x))).toBe(true);
  });

  it('reports a scenario without runs', () => {
    const p = problemsFor({ scenario: (s) => (s.runs = []) });
    expect(p.some((x) => x.includes('KY-01'))).toBe(true);
  });

  it('matches file names after Unicode NFC normalisation', () => {
    // The file on disk is NFC 'Société'; the setup names it in NFD.
    const root = mkdtempSync(join(tmpdir(), 'pramaan-nfc-'));
    tempDirs.push(root);
    mkdirSync(join(root, 'setups'));
    mkdirSync(join(root, 'expected'));
    const nfc = 'Société.xlsx';
    const nfd = nfc.normalize('NFD');
    writeBook(join(root, nfc), 'KY-01', [['Trade ID', 'Notional'], ['24', 100]]);
    writeBook(join(root, 'Reference.xlsx'), 'KY-01', [['Trade ID', 'Notional'], ['24', 100]]);
    const scenario = baseScenario();
    scenario.runs[0].setup.comparison.file = nfd;
    writeFileSync(join(root, 'setups', 'KY-01.pramaan.json'), JSON.stringify(scenario.runs[0].setup));
    writeFileSync(join(root, 'SCENARIOS.md'), '### KY-01 — Numeric key\n');
    const expected = baseExpected();
    expected.runs = [{ run: 'KY-01', scope: 'sameResultsAs', sameResultsAs: 'KY-01' }];
    writeFileSync(join(root, 'expected', 'KY-01.json'), JSON.stringify(expected));
    expect(checkTestData({ root, scenarios: [scenario], specText: tinySpec, checkOrphans: false })).toEqual([]);
  });

  it('reads a CSV sheet named after the file, in any dialect, and checks its headers and rows', () => {
    const cases: Array<[string, Buffer]> = [
      ['semi.csv', Buffer.from('Trade ID;Soci\u00e9t\u00e9\r\n24;100\r\n\r\n25;50', 'utf8')],
      ['bom.csv', Buffer.from('\uFEFFTrade ID,Soci\u00e9t\u00e9\n24,100\n\n25,50\n', 'utf8')],
      ['cp1252.csv', Buffer.concat([Buffer.from('Trade ID\tSoci', 'latin1'), Buffer.from([0xe9]), Buffer.from('t', 'latin1'), Buffer.from([0xe9]), Buffer.from('\r24\t100\r\r25\t50', 'latin1')])],
    ];
    for (const [file, bytes] of cases) {
      const root = mkdtempSync(join(tmpdir(), 'pramaan-csv-'));
      tempDirs.push(root);
      mkdirSync(join(root, 'setups'));
      mkdirSync(join(root, 'expected'));
      writeFileSync(join(root, file), bytes);
      writeBook(join(root, 'Reference.xlsx'), 'KY-01', [['Trade ID', 'Soci\u00e9t\u00e9'], ['24', 100]]);
      const sheet = file.replace('.csv', '');
      const scenario = baseScenario();
      scenario.runs[0].setup.comparison = { ...scenario.runs[0].setup.comparison, file, sheet };
      writeFileSync(join(root, 'setups', 'KY-01.pramaan.json'), JSON.stringify(scenario.runs[0].setup));
      writeFileSync(join(root, 'SCENARIOS.md'), '### KY-01 \u2014 x\n');
      const expected = baseExpected();
      const run = expected.runs[0];
      run.prepared.comparison.rows = [
        { row: 2, keyParts: ['24'], displayedKey: '24', status: 'Found', values: { 'Soci\u00e9t\u00e9': num(100) } },
        { row: 4, keyParts: ['25'], displayedKey: '25', status: 'Only in Comparison', values: { 'Soci\u00e9t\u00e9': num(50) } },
      ];
      run.prepared.reference.rows[0].values = { 'Soci\u00e9t\u00e9': num(100) };
      run.dataIssues = [];
      run.summary.dataIssuesByType = {};
      writeFileSync(join(root, 'expected', 'KY-01.json'), JSON.stringify(expected));
      expect(checkTestData({ root, scenarios: [scenario], specText: tinySpec, checkOrphans: false }), file).toEqual([]);
      // The empty record is row 3.
      run.prepared.comparison.rows[1].row = 3;
      writeFileSync(join(root, 'expected', 'KY-01.json'), JSON.stringify(expected));
      expect(checkTestData({ root, scenarios: [scenario], specText: tinySpec, checkOrphans: false }), file).toHaveLength(1);
    }
  });

  it('skips the sheet check for password-protected and corrupt files', () => {
    const root = mkdtempSync(join(tmpdir(), 'pramaan-skip-'));
    tempDirs.push(root);
    mkdirSync(join(root, 'setups'));
    mkdirSync(join(root, 'expected'));
    writeFileSync(join(root, 'Locked.xlsx'), Buffer.from('not a zip'));
    writeFileSync(join(root, 'Corrupt.xlsx'), Buffer.from('not a zip'));
    writeBook(join(root, 'Reference.xlsx'), 'KY-01', [['Trade ID'], ['24']]);
    for (const file of ['Locked.xlsx', 'Corrupt.xlsx']) {
      const scenario = baseScenario();
      scenario.runs[0].setup.comparison.file = file;
      scenario.files = [{ kind: 'xlsx', path: 'Locked.xlsx', sheets: [], password: 'pw' }];
      writeFileSync(join(root, 'setups', 'KY-01.pramaan.json'), JSON.stringify(scenario.runs[0].setup));
      writeFileSync(join(root, 'SCENARIOS.md'), '### KY-01 \u2014 x\n');
      writeFileSync(
        join(root, 'expected', 'KY-01.json'),
        JSON.stringify({ id: 'KY-01', kind: 'engine', runs: [{ run: 'KY-01', scope: 'sameResultsAs', sameResultsAs: 'KY-01' }] }),
      );
      expect(checkTestData({ root, scenarios: [scenario], specText: tinySpec, checkOrphans: false }), file).toEqual([]);
    }
    // An ordinary unreadable workbook is a problem.
    const scenario = baseScenario();
    scenario.runs[0].setup.comparison.file = 'Locked.xlsx';
    writeFileSync(join(root, 'setups', 'KY-01.pramaan.json'), JSON.stringify(scenario.runs[0].setup));
    expect(checkTestData({ root, scenarios: [scenario], specText: tinySpec, checkOrphans: false })).toHaveLength(1);
  });

  // ---- hardening (Task 4 extras)

  describe('sheet-check exemptions', () => {
    const garbage = Buffer.from('not a zip');
    const useFile = (file: string) => (s: Scenario) => (s.runs[0].setup.comparison.file = file);
    const mine = (p: string[]) => p.filter((x) => x.startsWith('KY-01:'));

    it('exempts a file that any scenario declares as raw', () => {
      const other: Scenario = { ...baseScenario(), id: 'ZZ-99', files: [{ kind: 'raw', path: 'Weird.xlsx', bytes: garbage }] };
      expect(mine(problemsFor({ rootFiles: { 'Weird.xlsx': garbage }, scenario: useFile('Weird.xlsx'), extraScenarios: [other] }))).toEqual([]);
    });

    it('exempts a file that any scenario declares with a password', () => {
      const other: Scenario = { ...baseScenario(), id: 'ZZ-99', files: [{ kind: 'xlsx', path: 'Locked.xlsx', sheets: [], password: 'pw' }] };
      expect(mine(problemsFor({ rootFiles: { 'Locked.xlsx': garbage }, scenario: useFile('Locked.xlsx'), extraScenarios: [other] }))).toEqual([]);
    });

    it('exempts the special files by name, whoever declares them', () => {
      expect(mine(problemsFor({ rootFiles: { 'Corrupt.xlsx': garbage }, scenario: useFile('Corrupt.xlsx') }))).toEqual([]);
    });

    it('still reports an unreadable file nobody declares as raw, protected or special', () => {
      const p = mine(problemsFor({ rootFiles: { 'Weird.xlsx': garbage }, scenario: useFile('Weird.xlsx') }));
      expect(p).toHaveLength(1);
      expect(p[0]).toContain('Weird.xlsx');
    });

    it('does not exempt a file merely named like a special file', () => {
      expect(mine(problemsFor({ rootFiles: { 'Corrupt2.xlsx': garbage }, scenario: useFile('Corrupt2.xlsx') }))).toHaveLength(1);
    });
  });

  describe('full-run structure', () => {
    const agg = (s: Scenario) => (s.runs[0].setup.reference.aggregation = 'Aggregate by key');
    const group = { displayedKey: '24', rows: [2], values: { 'Notional ': num(100) } };

    it('reports groups present on a side that is not aggregated', () => {
      const p = problemsFor({ expected: (e) => (e.runs[0].prepared.reference.groups = [group]) });
      expect(p).toHaveLength(1);
      expect(p[0]).toContain('KY-01');
      expect(p[0]).toMatch(/groups/);
    });

    it('reports groups missing on an aggregated side', () => {
      const p = problemsFor({ scenario: agg });
      expect(p).toHaveLength(1);
      expect(p[0]).toMatch(/groups/);
    });

    it('accepts groups on an aggregated side', () => {
      expect(problemsFor({ scenario: agg, expected: (e) => (e.runs[0].prepared.reference.groups = [group]) })).toEqual([]);
    });

    it('accepts an empty groups list on an aggregated side', () => {
      expect(problemsFor({ scenario: agg, expected: (e) => (e.runs[0].prepared.reference.groups = []) })).toEqual([]);
    });

    const dup = (handling: Json, repeatsOn: string[]) => (e: Json) => {
      e.runs[0].duplicates = [{ displayedKey: '24', repeatsOn, rows: { comparison: [2], reference: [2] }, handling }];
    };

    // These test the handling structure only; the fixture's summary does not count the added duplicate.
    const structural = (p: string[]) => p.filter((x) => !x.includes('summary'));

    it('accepts duplicate handling with exactly one entry per repeating side', () => {
      expect(structural(problemsFor({ expected: dup({ comparison: 'Excluded' }, ['Comparison']) }))).toEqual([]);
      expect(
        structural(
          problemsFor({ expected: dup({ comparison: 'First row used', reference: 'Last row used' }, ['Comparison', 'Reference']) }),
        ),
      ).toEqual([]);
    });

    it('reports a repeating side without a handling entry', () => {
      const p = structural(problemsFor({ expected: dup({ comparison: 'Excluded' }, ['Comparison', 'Reference']) }));
      expect(p).toHaveLength(1);
      expect(p[0]).toMatch(/handling/);
    });

    it('reports a handling entry for a side that does not repeat', () => {
      const p = structural(problemsFor({ expected: dup({ comparison: 'Excluded', reference: 'Excluded' }, ['Comparison']) }));
      expect(p).toHaveLength(1);
      expect(p[0]).toMatch(/handling/);
    });

    it('reports a mismatchesByColumn key that is not a Compare Pair', () => {
      const p = problemsFor({ expected: (e) => (e.runs[0].summary.mismatchesByColumn = { Notional: 0, Extra: 0 }) });
      expect(p).toHaveLength(1);
      expect(p[0]).toContain('mismatchesByColumn');
    });

    it('reports a Compare Pair missing from mismatchesByColumn', () => {
      const p = problemsFor({ expected: (e) => (e.runs[0].summary.mismatchesByColumn = {}) });
      expect(p).toHaveLength(1);
      expect(p[0]).toContain('mismatchesByColumn');
    });

    it('reports grid columns that differ from the Compare Pairs', () => {
      const p = problemsFor({ expected: (e) => (e.runs[0].grid[0].columns[0].column = 'Nominal') });
      expect(p).toHaveLength(1);
      expect(p[0]).toContain('grid');
      expect(p[0]).toContain('Nominal');
    });

    it('reports a grid row with a missing column', () => {
      const p = problemsFor({ expected: (e) => (e.runs[0].grid[0].columns = []) });
      expect(p).toHaveLength(1);
      expect(p[0]).toContain('grid');
    });

    it('reports exception columns that differ from the Compare Pairs, and accepts matching ones', () => {
      const exception = (column: string) => (e: Json) =>
        (e.runs[0].exceptions = [{ key: '26', sourceRows: [2], values: [{ column, reference: num(1) }] }]);
      // Only the column structure is under test here; the summary does not count this extra exception.
      const structural = (p: string[]) => p.filter((x) => !x.includes('summary'));
      expect(structural(problemsFor({ expected: exception('Notional') }))).toEqual([]);
      const p = structural(problemsFor({ expected: exception('Nominal') }));
      expect(p).toHaveLength(1);
      expect(p[0]).toContain('exception');
    });

    it('orders grid columns like the Compare Pairs', () => {
      const two = (s: Scenario) =>
        s.runs[0].setup.comparePairs.push({ comparison: 'Trade ID', reference: 'Trade ID', function: null });
      const cols = (names: string[]) => (e: Json) => {
        e.runs[0].summary.mismatchesByColumn = { Notional: 0, 'Trade ID': 0 };
        for (const g of e.runs[0].grid) {
          const found = g.keyStatus === 'Found';
          g.columns = names.map((column) => ({ column, reference: found ? num(1) : null, comparison: num(1), match: found ? true : null }));
        }
      };
      expect(problemsFor({ scenario: two, expected: cols(['Notional', 'Trade ID']) })).toEqual([]);
      const p = problemsFor({ scenario: two, expected: cols(['Trade ID', 'Notional']) });
      expect(p).toHaveLength(2); // one per grid row
      expect(p.every((x) => x.includes('grid'))).toBe(true);
    });
  });

  describe('summary counts agree with the rest of the full expectation', () => {
    const summaryProblems = (tweak: (e: Json) => void) => problemsFor({ expected: tweak }).filter((x) => x.includes('summary'));
    const tampered: Array<[string, (sum: Json) => void]> = [
      ['found', (sum) => (sum.found = 2)],
      ['onlyInComparison', (sum) => (sum.onlyInComparison = 0)],
      ['onlyInReference', (sum) => (sum.onlyInReference = 1)],
      ['duplicateExcludedKeys', (sum) => (sum.duplicateExcludedKeys = 1)],
      ['duplicateNotUsedRows', (sum) => (sum.duplicateNotUsedRows = 1)],
      ['mismatchesByColumn', (sum) => (sum.mismatchesByColumn = { Notional: 1 })],
      ['allMatchFalse', (sum) => (sum.allMatchFalse = 1)],
      ['dataIssuesByType', (sum) => (sum.dataIssuesByType = {})],
      ['dataIssuesByType', (sum) => (sum.dataIssuesByType = { 'Partly blank key': 2 })],
      ['dataIssuesByType', (sum) => (sum.dataIssuesByType = { 'Partly blank key': 1, 'Blank key': 1 })],
      ['comparison.sourceRows', (sum) => (sum.comparison.sourceRows = 3)],
      ['reference.sourceRows', (sum) => (sum.reference.sourceRows = 2)],
      ['comparison.comparedRows', (sum) => (sum.comparison.comparedRows = 1)],
      ['reference.comparedRows', (sum) => (sum.reference.comparedRows = 2)],
      ['comparison.duplicateKeys', (sum) => (sum.comparison.duplicateKeys = 1)],
      ['reference.duplicateRows', (sum) => (sum.reference.duplicateRows = 2)],
    ];

    it.each(tampered)('reports a summary %s that the expectation does not support', (field, tweak) => {
      const p = summaryProblems((e) => tweak(e.runs[0].summary));
      expect(p).toHaveLength(1);
      expect(p[0]).toMatch(/^KY-01: run "KY-01": summary/);
      expect(p[0]).toContain(field);
    });

    it('reports prepared sourceRows that differ from the prepared rows', () => {
      const p = summaryProblems((e) => (e.runs[0].prepared.comparison.sourceRows = 3));
      expect(p.some((x) => x.includes('comparison.sourceRows'))).toBe(true);
    });

    it('counts duplicates, excluded keys and not-used rows from the expectation', () => {
      const p = summaryProblems((e) => {
        const run = e.runs[0];
        run.duplicates = [
          { displayedKey: '24', repeatsOn: ['Comparison', 'Reference'], rows: { comparison: [2, 4], reference: [2] }, handling: { comparison: 'Excluded', reference: 'Excluded' } },
        ];
        run.prepared.comparison.rows[1].status = 'Duplicate (not used)';
        Object.assign(run.summary, { duplicateExcludedKeys: 1, duplicateNotUsedRows: 1 });
        Object.assign(run.summary.comparison, { duplicateKeys: 1, duplicateRows: 2 });
        Object.assign(run.summary.reference, { duplicateKeys: 1, duplicateRows: 1 });
      });
      expect(p).toEqual([]);
    });

    it('counts Only in Reference keys once each, from the Reference rows and the exceptions', () => {
      const p = summaryProblems((e) => {
        const run = e.runs[0];
        const ref = run.prepared.reference;
        ref.sourceRows = 3;
        ref.rows.push(
          { row: 3, keyParts: ['26'], displayedKey: '26', status: 'Only in Reference', values: {} },
          { row: 4, keyParts: ['26'], displayedKey: '26', status: 'Only in Reference', values: {} },
        );
        run.exceptions = [{ key: '26', sourceRows: [3, 4], values: [{ column: 'Notional', reference: num(1) }] }];
        Object.assign(run.summary, { onlyInReference: 1 });
        Object.assign(run.summary.reference, { sourceRows: 3, comparedRows: 2 });
      });
      expect(p).toEqual([]);
    });
  });

  describe('every engine run has an expected result', () => {
    const second = (s: Scenario) => s.runs.push({ name: 'KY-01-variant', setup: baseSetup() });

    it('reports an engine run that no RunExpectation names', () => {
      const p = problemsFor({ scenario: second });
      expect(p).toHaveLength(1);
      expect(p[0]).toContain('KY-01-variant');
    });

    it('accepts a run covered by a sameResultsAs expectation', () => {
      const p = problemsFor({
        scenario: second,
        expected: (e) => e.runs.push({ run: 'KY-01-variant', scope: 'sameResultsAs', sameResultsAs: 'KY-01' }),
      });
      expect(p).toEqual([]);
    });

    it('does not count a run that is only the target of sameResultsAs', () => {
      const p = problemsFor({
        scenario: second,
        expected: (e) => (e.runs = [{ run: 'KY-01', scope: 'sameResultsAs', sameResultsAs: 'KY-01-variant' }]),
      });
      expect(p).toHaveLength(1);
      expect(p[0]).toContain('KY-01-variant');
    });
  });

  describe('orphan files', () => {
    // The fixture's hand-written files, declared as sheets so the generator would produce them.
    const withSheets = (s: Scenario) => {
      s.sheets = { comparison: [{ name: 'KY-01', rows: [] }], reference: [{ name: 'KY-01', rows: [] }] };
    };
    const orphanProblems = (p: string[]) => p.filter((x) => x.includes('orphan'));

    it('reports nothing for a clean fixture', () => {
      expect(problemsFor({ orphans: true, scenario: withSheets })).toEqual([]);
    });

    it('reports an orphan Setup in setups/ and an orphan root-level Setup, naming the path', () => {
      const p = orphanProblems(
        problemsFor({
          orphans: true,
          scenario: withSheets,
          rootFiles: { 'setups/old-run.pramaan.json': Buffer.from('{}'), 'Old.pramaan.json': Buffer.from('{}') },
        }),
      );
      expect(p).toHaveLength(2);
      expect(p.some((x) => x.includes('setups/old-run.pramaan.json'))).toBe(true);
      expect(p.some((x) => x.includes('"Old.pramaan.json"'))).toBe(true);
    });

    it('reports an orphan expected file', () => {
      const p = orphanProblems(problemsFor({ orphans: true, scenario: withSheets, rootFiles: { 'expected/KY-99.json': Buffer.from('{}') } }));
      expect(p).toHaveLength(1);
      expect(p[0]).toContain('expected/KY-99.json');
    });

    it('reports a stray file and a file in a subfolder, but not the declared special files', () => {
      const p = orphanProblems(
        problemsFor({ orphans: true, scenario: withSheets, rootFiles: { 'Old.xlsx': Buffer.from('x'), 'Sub/Old.csv': Buffer.from('x') } }),
      );
      expect(p).toHaveLength(2);
      expect(p.some((x) => x.includes('Sub/Old.csv'))).toBe(true);
    });

    it('expects the main workbooks only when a scenario contributes sheets to them', () => {
      const p = orphanProblems(problemsFor({ orphans: true }));
      expect(p.map((x) => x.match(/"([^"]+)"/)?.[1]).sort()).toEqual(['Comparison.xlsx', 'Reference.xlsx']);
    });

    it('accepts files a scenario declares and the special files', () => {
      const declared = (s: Scenario) => {
        withSheets(s);
        s.files = [{ kind: 'raw', path: 'Extra.csv', bytes: new Uint8Array() }];
      };
      const p = problemsFor({
        orphans: true,
        scenario: declared,
        rootFiles: { 'Extra.csv': Buffer.from('x'), '.DS_Store': Buffer.from('x'), 'Archive/Old Comparison.xlsx': Buffer.from('x') },
      });
      expect(orphanProblems(p)).toEqual([]);
    });

    it('is not tied to a scenario ID', () => {
      const p = orphanProblems(problemsFor({ orphans: true, scenario: withSheets, rootFiles: { 'Old.xlsx': Buffer.from('x') } }));
      expect(p[0]).toMatch(/^test-data: /);
    });
  });

  it('counts the rows of a merged range as non-empty', () => {
    const root = mkdtempSync(join(tmpdir(), 'pramaan-merge-'));
    tempDirs.push(root);
    mkdirSync(join(root, 'setups'));
    mkdirSync(join(root, 'expected'));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([['Trade ID', 'Notional'], ['24', 100], ['25', null], ['26', null]] as never);
    ws['!merges'] = [XLSX.utils.decode_range('B2:B4')];
    XLSX.utils.book_append_sheet(wb, ws, 'KY-01');
    writeFileSync(join(root, 'Comparison.xlsx'), XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer);
    writeBook(join(root, 'Reference.xlsx'), 'KY-01', [['Trade ID', 'Notional'], ['24', 100]]);
    const scenario = baseScenario();
    writeFileSync(join(root, 'setups', 'KY-01.pramaan.json'), JSON.stringify(scenario.runs[0].setup));
    writeFileSync(join(root, 'SCENARIOS.md'), '### KY-01 \u2014 x\n');
    const expected = baseExpected();
    const run = expected.runs[0];
    run.prepared.comparison.skippedEmptyRows = [];
    run.prepared.comparison.rows[1].row = 3;
    run.dataIssues = [];
    run.summary.dataIssuesByType = {};
    writeFileSync(join(root, 'expected', 'KY-01.json'), JSON.stringify(expected));
    expect(checkTestData({ root, scenarios: [scenario], specText: tinySpec, checkOrphans: false })).toEqual([]);
  });
});

// ---------------------------------------------------------------- cross-file checks (Task 14)

function bookBytes(sheets: Array<[string, unknown[][]]>): Buffer {
  const wb = XLSX.utils.book_new();
  for (const [name, aoa] of sheets) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa as never), name);
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

const BOM = Buffer.from([0xef, 0xbb, 0xbf]);

describe('checkTestData cross-file checks', () => {
  const assertions = (list: Json[]) => (e: Json) => (e.assertions = list);

  describe('workbookSheets assertions', () => {
    const sheetsOf = (file: string, sheets: string[], rootFiles: Record<string, Buffer> = {}) =>
      problemsFor({ rootFiles, expected: assertions([{ type: 'workbookSheets', file, sheets }]) });

    it('accepts the generated workbook sheet names, in order', () => {
      expect(sheetsOf('Comparison.xlsx', ['KY-01'])).toEqual([]);
      expect(sheetsOf('Two.xlsx', ['A', 'B'], { 'Two.xlsx': bookBytes([['A', [['x']]], ['B', [['y']]]]) })).toEqual([]);
    });

    it('reports a sheet list with an extra or a missing sheet', () => {
      const extra = sheetsOf('Comparison.xlsx', ['KY-01', 'KY-02']);
      expect(extra).toHaveLength(1);
      expect(extra[0]).toMatch(/^KY-01: .*workbookSheets.*Comparison\.xlsx/);
      expect(sheetsOf('Two.xlsx', ['A'], { 'Two.xlsx': bookBytes([['A', [['x']]], ['B', [['y']]]]) })).toHaveLength(1);
    });

    it('reports sheets listed in a different order', () => {
      const p = sheetsOf('Two.xlsx', ['B', 'A'], { 'Two.xlsx': bookBytes([['A', [['x']]], ['B', [['y']]]]) });
      expect(p).toHaveLength(1);
      expect(p[0]).toContain('workbookSheets');
    });

    it('names a CSV sheet after the file (C2) and compares names after NFC', () => {
      expect(sheetsOf('Société.csv', ['Société'], { 'Société.csv': Buffer.from('a,b\r\n1,2\r\n') })).toEqual([]);
      const nfd = 'Société'.normalize('NFD');
      expect(sheetsOf(`${nfd}.xlsx`, [nfd], { 'Société.xlsx': bookBytes([['Société', [['x']]]]) })).toEqual([]);
    });

    it('reports a file that does not exist', () => {
      const p = sheetsOf('Missing.xlsx', ['A']);
      expect(p).toHaveLength(1);
      expect(p[0]).toContain('Missing.xlsx');
    });
  });

  describe('headers assertions', () => {
    const headersOf = (file: string, sheet: string, headers: string[], rootFiles: Record<string, Buffer> = {}) =>
      problemsFor({ rootFiles, expected: assertions([{ type: 'headers', file, sheet, headers }]) });

    it('accepts the exact row-1 header texts of a workbook sheet', () => {
      expect(headersOf('Reference.xlsx', 'KY-01', ['Trade ID', 'Notional '])).toEqual([]);
    });

    it('compares code unit for code unit (no trim, no case folding)', () => {
      expect(headersOf('Reference.xlsx', 'KY-01', ['Trade ID', 'Notional'])).toHaveLength(1);
      const p = headersOf('Comparison.xlsx', 'KY-01', ['Trade ID', 'notional']);
      expect(p).toHaveLength(1);
      expect(p[0]).toMatch(/^KY-01: .*headers/);
    });

    it('reports a missing or an extra header', () => {
      expect(headersOf('Comparison.xlsx', 'KY-01', ['Trade ID'])).toHaveLength(1);
      expect(headersOf('Comparison.xlsx', 'KY-01', ['Trade ID', 'Notional', 'Book'])).toHaveLength(1);
    });

    it('accepts a CSV whose single BOM the decoder strips', () => {
      const csv = Buffer.concat([BOM, Buffer.from('Trade ID,Book\r\nT1,FX\r\n')]);
      expect(headersOf('Bom.csv', 'Bom', ['Trade ID', 'Book'], { 'Bom.csv': csv })).toEqual([]);
    });

    it('reports a BOM left in the first header (a doubled BOM)', () => {
      const csv = Buffer.concat([BOM, BOM, Buffer.from('Trade ID,Book\r\nT1,FX\r\n')]);
      const p = headersOf('Bom.csv', 'Bom', ['Trade ID', 'Book'], { 'Bom.csv': csv });
      expect(p).toHaveLength(1);
      expect(p[0]).toContain('Bom.csv');
      // The leftover BOM is visible in the message as an escape.
      expect(p[0]).toContain('"\\uFEFFTrade ID"');
    });

    it('reports a missing file or sheet', () => {
      expect(headersOf('Missing.csv', 'Missing', ['a'])).toHaveLength(1);
      expect(headersOf('Comparison.xlsx', 'Nope', ['a'])).toHaveLength(1);
    });
  });

  // Further scenarios on the fixture's KY-01 sheets; each has one run named after it.
  const extra = (id: string, kind: Scenario['kind']): Scenario => ({
    id,
    title: `Scenario ${id}`,
    kind,
    runs: [{ name: id, setup: baseSetup() }],
    outcome: 'Outcome.',
  });
  const sameAs = (id: string, kind: string, extraFields: Json = {}): Json => ({
    id,
    kind,
    runs: [{ run: id, scope: 'sameResultsAs', sameResultsAs: 'KY-01' }],
    // a non-engine expected file needs an assertion or a reference
    ...(kind === 'engine' ? {} : { assertions: [{ type: 'message', text: 'x' }] }),
    ...extraFields,
  });
  const crossProblems = (p: string[]) => p.filter((x) => /references|workbookSheets/.test(x));

  describe('IN-22 references every engine scenario', () => {
    const run = (in22: Json, others: Array<[Scenario, Json]> = []) =>
      crossProblems(
        problemsFor({
          specIds: ['IN-22', ...others.map(([s]) => s.id)],
          extraScenarios: [extra('IN-22', 'engine'), ...others.map(([s]) => s)],
          extraExpected: { 'IN-22': in22, ...Object.fromEntries(others.map(([s, e]) => [s.id, e])) },
        }),
      );
    const ui01: [Scenario, Json] = [extra('UI-01', 'ui'), sameAs('UI-01', 'ui')];
    const in19: [Scenario, Json] = [
      extra('IN-19', 'engine'),
      { id: 'IN-19', kind: 'engine', runs: [{ run: 'IN-19', scope: 'blocked', validation: [] }] },
    ];

    it('accepts exactly the engine scenario IDs other than IN-22', () => {
      expect(run(sameAs('IN-22', 'engine', { references: ['KY-01', 'IN-19'] }), [ui01, in19])).toEqual([]);
    });

    it('reports a missing engine scenario, naming it', () => {
      const p = run(sameAs('IN-22', 'engine', { references: ['KY-01'] }), [ui01, in19]);
      expect(p).toHaveLength(1);
      expect(p[0]).toMatch(/^IN-22: .*references.*IN-19/);
    });

    it('reports an extra ID (a non-engine scenario, or IN-22 itself)', () => {
      expect(run(sameAs('IN-22', 'engine', { references: ['KY-01', 'IN-19', 'UI-01'] }), [ui01, in19])).toHaveLength(1);
      expect(run(sameAs('IN-22', 'engine', { references: ['KY-01', 'IN-19', 'IN-22'] }), [ui01, in19])).toHaveLength(1);
    });

    it('reports an IN-22 without references', () => {
      expect(run(sameAs('IN-22', 'engine'), [ui01, in19])).toHaveLength(1);
    });
  });

  describe('IN-01 lists the sheets of Comparison.xlsx', () => {
    const run = (in01: Json) =>
      crossProblems(problemsFor({ specIds: ['IN-01'], extraScenarios: [extra('IN-01', 'ui')], extraExpected: { 'IN-01': in01 } }));

    it('accepts a matching workbookSheets assertion for Comparison.xlsx', () => {
      const ok = sameAs('IN-01', 'ui', { assertions: [{ type: 'workbookSheets', file: 'Comparison.xlsx', sheets: ['KY-01'] }] });
      expect(run(ok)).toEqual([]);
    });

    it('reports an IN-01 without a workbookSheets assertion for Comparison.xlsx', () => {
      const p = run(sameAs('IN-01', 'ui', { assertions: [{ type: 'workbookSheets', file: 'Reference.xlsx', sheets: ['KY-01'] }] }));
      expect(p).toHaveLength(1);
      expect(p[0]).toMatch(/^IN-01: .*workbookSheets.*Comparison\.xlsx/);
    });

    it('reports a stale list', () => {
      const stale = sameAs('IN-01', 'ui', { assertions: [{ type: 'workbookSheets', file: 'Comparison.xlsx', sheets: ['Main', 'KY-01'] }] });
      expect(run(stale)).toHaveLength(1);
    });
  });

  describe('RS-08 and EX-07 references', () => {
    // RS-08: runs whose expectation is `full`, or a sameResultsAs chain ending at one (KY-01, UI-02 -> KY-01,
    // UI-04 -> UI-02 -> KY-01). EX-07: also summary runs and any sameResultsAs run (UI-01 summary, UI-03 -> UI-01).
    // IN-19 (blocked) is in neither; RS-08 and EX-07 never list themselves or each other.
    const summaryOnly = (id: string): [Scenario, Json] => [
      extra(id, 'ui'),
      {
        id,
        kind: 'ui',
        runs: [{ run: id, scope: 'summary', summary: baseExpected().runs[0].summary }],
        assertions: [{ type: 'message', text: 'x' }],
      },
    ];
    const sameAsRun = (id: string, target: string): [Scenario, Json] => [
      extra(id, 'ui'),
      { ...sameAs(id, 'ui'), runs: [{ run: id, scope: 'sameResultsAs', sameResultsAs: target }] },
    ];
    const in19: [Scenario, Json] = [
      extra('IN-19', 'engine'),
      { id: 'IN-19', kind: 'engine', runs: [{ run: 'IN-19', scope: 'blocked', validation: [] }] },
    ];
    const RS = ['KY-01', 'UI-02', 'UI-04'];
    const EX = ['KY-01', 'UI-01', 'UI-02', 'UI-03', 'UI-04'];
    const run = (rs08: string[] | undefined, ex07: string[] | undefined) => {
      const others: Array<[Scenario, Json]> = [
        sameAsRun('UI-02', 'KY-01'),
        sameAsRun('UI-04', 'UI-02'),
        summaryOnly('UI-01'),
        sameAsRun('UI-03', 'UI-01'),
        in19,
        [extra('RS-08', 'results-screen'), sameAs('RS-08', 'results-screen', rs08 ? { references: rs08 } : {})],
        [extra('EX-07', 'export'), sameAs('EX-07', 'export', ex07 ? { references: ex07 } : {})],
      ];
      return crossProblems(
        problemsFor({
          specIds: others.map(([s]) => s.id),
          extraScenarios: others.map(([s]) => s),
          extraExpected: Object.fromEntries(others.map(([s, e]) => [s.id, e])),
        }),
      );
    };
    const without = (list: string[], id: string) => list.filter((x) => x !== id);

    it('accepts the lists the rules give', () => {
      expect(run(RS, [...EX].reverse())).toEqual([]);
    });

    it('RS-08 follows a sameResultsAs chain to its end and requires it to end at a full run', () => {
      const p = run(without(RS, 'UI-04'), EX);
      expect(p).toHaveLength(1);
      expect(p[0]).toMatch(/^RS-08: .*references.*UI-04/);
      // UI-03's chain ends at the summary-only UI-01: not allowed in RS-08, nor UI-01 itself.
      const q = run([...RS, 'UI-03'], EX);
      expect(q).toHaveLength(1);
      expect(q[0]).toMatch(/^RS-08: .*must not list.*UI-03/);
      expect(run([...RS, 'UI-01'], EX)).toHaveLength(1);
    });

    it('EX-07 requires the summary runs and every sameResultsAs run', () => {
      for (const id of ['UI-01', 'UI-03', 'KY-01']) {
        const p = run(RS, without(EX, id));
        expect(p, id).toHaveLength(1);
        expect(p[0]).toMatch(new RegExp(`^EX-07: .*references.*${id}`));
      }
    });

    it('reports a blocked-only scenario, and RS-08 or EX-07 referencing the other', () => {
      expect(run([...RS, 'IN-19'], EX)).toHaveLength(1);
      expect(run(RS, [...EX, 'IN-19'])).toHaveLength(1);
      expect(run([...RS, 'EX-07'], [...EX, 'RS-08'])).toHaveLength(2);
    });

    it('reports a missing references list', () => {
      expect(run(undefined, EX)).toHaveLength(1);
      expect(run(RS, undefined)).toHaveLength(1);
    });
  });
});

// ---------------------------------------------------------------- real coverage

describe('test-data coverage of SPEC section 13', () => {
  it('covers every scenario ID with files, a Setup and expected results, and reports no problems', () => {
    // Every problem counts, including the orphan-file problems, which carry no scenario ID.
    expect(checkTestData({ root: join(repoRoot, 'test-data'), scenarios, specText })).toEqual([]);
  });
});
