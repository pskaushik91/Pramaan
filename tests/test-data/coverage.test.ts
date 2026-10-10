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
  it('returns the 149 IDs of the SPEC section 13 tables, in order', () => {
    expect(ids).toHaveLength(149);
    expect(ids[0]).toBe('IN-01');
    expect(ids[ids.length - 1]).toBe('EX-11');
    expect(ids).toContain('KY-07');
    expect(new Set(ids).size).toBe(149);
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
}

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
  for (const run of scenario.runs) {
    writeFileSync(join(root, 'setups', `${run.name}.pramaan.json`), JSON.stringify(run.setup, null, 2));
  }
  writeFileSync(join(root, 'SCENARIOS.md'), tweaks.skipHeading ? '# Scenarios\n' : '# Scenarios\n\n### KY-01 — Numeric key\n');
  if (!tweaks.skipExpected) {
    const expected = baseExpected();
    tweaks.expected?.(expected);
    writeFileSync(join(root, 'expected', 'KY-01.json'), JSON.stringify(expected, null, 2));
  }
  return checkTestData({
    root,
    scenarios: [scenario, ...(tweaks.extraScenarios ?? [])],
    specText: tinySpec,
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

    it('accepts duplicate handling with exactly one entry per repeating side', () => {
      expect(problemsFor({ expected: dup({ comparison: 'Excluded' }, ['Comparison']) })).toEqual([]);
      expect(
        problemsFor({ expected: dup({ comparison: 'First row used', reference: 'Last row used' }, ['Comparison', 'Reference']) }),
      ).toEqual([]);
    });

    it('reports a repeating side without a handling entry', () => {
      const p = problemsFor({ expected: dup({ comparison: 'Excluded' }, ['Comparison', 'Reference']) });
      expect(p).toHaveLength(1);
      expect(p[0]).toMatch(/handling/);
    });

    it('reports a handling entry for a side that does not repeat', () => {
      const p = problemsFor({ expected: dup({ comparison: 'Excluded', reference: 'Excluded' }, ['Comparison']) });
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
      expect(problemsFor({ expected: exception('Notional') })).toEqual([]);
      const p = problemsFor({ expected: exception('Nominal') });
      expect(p).toHaveLength(1);
      expect(p[0]).toContain('exception');
    });

    it('orders grid columns like the Compare Pairs', () => {
      const two = (s: Scenario) =>
        s.runs[0].setup.comparePairs.push({ comparison: 'Trade ID', reference: 'Trade ID', function: null });
      const cols = (names: string[]) => (e: Json) => {
        e.runs[0].summary.mismatchesByColumn = { Notional: 0, 'Trade ID': 0 };
        e.runs[0].grid[0].columns = names.map((column) => ({ column, reference: num(1), comparison: num(1), match: true }));
      };
      expect(problemsFor({ scenario: two, expected: cols(['Notional', 'Trade ID']) })).toEqual([]);
      const p = problemsFor({ scenario: two, expected: cols(['Trade ID', 'Notional']) });
      expect(p).toHaveLength(1);
      expect(p[0]).toContain('grid');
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
    writeFileSync(join(root, 'expected', 'KY-01.json'), JSON.stringify(expected));
    expect(checkTestData({ root, scenarios: [scenario], specText: tinySpec, checkOrphans: false })).toEqual([]);
  });
});

// ---------------------------------------------------------------- real coverage

/**
 * Scenario IDs whose files, setup and expected results have not been authored yet.
 * Each authoring task removes its IDs from this list.
 */
const NOT_YET_COVERED: string[] = [
  'IN-01', 'IN-02', 'IN-03', 'IN-04', 'IN-05', 'IN-06', 'IN-07', 'IN-08', 'IN-09', 'IN-10',
  'IN-11', 'IN-12', 'IN-13', 'IN-14', 'IN-15', 'IN-16', 'IN-17', 'IN-18', 'IN-19', 'IN-20',
  'IN-21', 'IN-22', 'IN-23', 'IN-24', 'IN-25',
  'KY-01', 'KY-02', 'KY-03', 'KY-04', 'KY-05', 'KY-06', 'KY-07', 'KY-08', 'KY-09', 'KY-10',
  'KY-11', 'KY-12', 'KY-13',
  'DU-01', 'DU-02', 'DU-03', 'DU-04', 'DU-05', 'DU-06', 'DU-07', 'DU-08', 'DU-09', 'DU-10',
  'DU-11', 'DU-12',
  'AG-01', 'AG-02', 'AG-03', 'AG-04', 'AG-05', 'AG-06', 'AG-07', 'AG-08', 'AG-09', 'AG-10',
  'AG-11', 'AG-12', 'AG-13', 'AG-14', 'AG-15', 'AG-16',
  'NU-01', 'NU-02', 'NU-03', 'NU-04', 'NU-05', 'NU-06', 'NU-07', 'NU-08', 'NU-09', 'NU-10',
  'NU-11', 'NU-12', 'NU-13', 'NU-14',
  'TX-01', 'TX-02', 'TX-03', 'TX-04', 'TX-05', 'TX-06',
  'DT-01', 'DT-02', 'DT-03', 'DT-04', 'DT-05', 'DT-06', 'DT-07', 'DT-08', 'DT-09', 'DT-10',
  'BL-01', 'BL-02', 'BL-03', 'BL-04', 'BL-05', 'BL-06', 'BL-07',
  'ST-01', 'ST-02',
  'UI-01', 'UI-02', 'UI-03', 'UI-04', 'UI-05', 'UI-06', 'UI-07', 'UI-08', 'UI-09', 'UI-10',
  'UI-11', 'UI-12', 'UI-13', 'UI-14', 'UI-15', 'UI-16', 'UI-17', 'UI-18', 'UI-19', 'UI-20',
  'UI-21', 'UI-22', 'UI-23', 'UI-24', 'UI-25',
  'RS-01', 'RS-02', 'RS-03', 'RS-04', 'RS-05', 'RS-06', 'RS-07', 'RS-08',
  'EX-01', 'EX-02', 'EX-03', 'EX-04', 'EX-05', 'EX-06', 'EX-07', 'EX-08', 'EX-09', 'EX-10',
  'EX-11',
];

const problemId = (problem: string): string => problem.split(':')[0];

describe('test-data coverage of SPEC section 13', () => {
  const problems = checkTestData({ root: join(repoRoot, 'test-data'), scenarios, specText });

  it('lists only real scenario IDs in NOT_YET_COVERED, without repeats', () => {
    const ids = specScenarioIds(specText);
    expect(NOT_YET_COVERED.filter((id) => !ids.includes(id))).toEqual([]);
    expect(new Set(NOT_YET_COVERED).size).toBe(NOT_YET_COVERED.length);
  });

  it('has no problems beyond the IDs still listed in NOT_YET_COVERED', () => {
    const remaining = problems.filter((p) => !NOT_YET_COVERED.includes(problemId(p)));
    expect(remaining).toEqual([]);
  });

  it('keeps no stale entry in NOT_YET_COVERED (each listed ID still lacks something)', () => {
    const withProblems = new Set(problems.map(problemId));
    const stale = NOT_YET_COVERED.filter((id) => !withProblems.has(id));
    expect(stale).toEqual([]);
  });
});
