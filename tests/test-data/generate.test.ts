import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as XLSX from 'xlsx';
import { afterEach, describe, expect, it } from 'vitest';
import { decryptXlsx, encryptXlsx } from '../../scripts/test-data/encrypt';
import { generate } from '../../scripts/test-data/generate';
import type { FileSpec, Scenario, SheetData } from '../../scripts/test-data/model';
import { renderScenariosMd } from '../../scripts/test-data/scenarios-md';
import { setupFileSchema, type SetupFile } from '../../scripts/test-data/setup-schema';
import { specialFiles } from '../../scripts/test-data/special-files';
import { buildFiles } from '../../scripts/test-data/workbooks';
import { writeCsv } from '../../scripts/test-data/write-csv';
import { writeXlsx } from '../../scripts/test-data/write-xlsx';

const tempDirs: string[] = [];
const tmp = (): string => {
  const d = mkdtempSync(join(tmpdir(), 'pramaan-gen-'));
  tempDirs.push(d);
  return d;
};
afterEach(() => {
  for (const d of tempDirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const sheet = (name: string, extra: string[] = []): SheetData => ({
  name,
  rows: [
    ['Trade ID', 'Book', 'Notional'],
    ['1', 'FX', { number: 100 }],
    ['2', 'Rates', { number: 200 }],
    ...extra.map((v): (string | null)[] => [v, null, null]),
  ],
});

const setup = (name: string): SetupFile => ({
  format: 'pramaan-setup',
  formatVersion: 1,
  comparison: { file: 'Comparison.xlsx', sheet: name, aggregation: 'None', duplicateHandling: 'Exclude' },
  reference: { file: 'Reference.xlsx', sheet: name, aggregation: 'None', duplicateHandling: 'Exclude' },
  keyPairs: [{ comparison: 'Trade ID', reference: 'Trade ID' }],
  comparePairs: [
    { comparison: 'Notional', reference: 'Notional', function: 'Sum' },
    { comparison: null, reference: null, function: null },
  ],
  threshold: 0,
  ignoreSign: false,
});

const csvSpec: Extract<FileSpec, { kind: 'csv' }> = {
  kind: 'csv',
  path: 'Semi.csv',
  rows: [
    ['Trade ID', 'Société'],
    ['1', 'a;b'],
  ],
  delimiter: ';',
  encoding: 'windows-1252',
  lineEnding: '\r\n',
  trailingLineEnding: true,
};

function fixture(): Scenario[] {
  return [
    {
      id: 'TS-01',
      title: 'Fixture scenario',
      kind: 'engine',
      sheets: { comparison: [sheet('TS-01')], reference: [sheet('TS-01')] },
      files: [csvSpec],
      runs: [{ name: 'TS-01', setup: setup('TS-01') }],
      outcome: 'Everything is `Found`.',
      notes: 'A ruling.',
    },
    {
      id: 'TS-02',
      title: 'Second fixture scenario',
      kind: 'engine',
      sheets: { comparison: [sheet('TS-02')], reference: [sheet('TS-02')] },
      runs: [
        { name: 'TS-02', setup: setup('TS-02') },
        { name: 'Main', setup: setup('TS-02'), location: 'root' },
      ],
      outcome: 'Two runs.',
    },
  ];
}

const lockedSpec = (extra: string[] = []): Extract<FileSpec, { kind: 'xlsx' }> => ({
  kind: 'xlsx',
  path: 'Locked.xlsx',
  sheets: [sheet('Main', extra)],
  password: 'pramaan',
});

const read = (dir: string, rel: string): Buffer => readFileSync(join(dir, rel));

function listFiles(dir: string, prefix = ''): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(dir, prefix)).sort()) {
    const rel = prefix ? `${prefix}/${name}` : name;
    if (statSync(join(dir, rel)).isDirectory()) out.push(...listFiles(dir, rel));
    else out.push(rel);
  }
  return out;
}

describe('generate (fixture registry)', () => {
  it('writes the workbooks, the CSV, the special files, the Setups and SCENARIOS.md', async () => {
    const dir = tmp();
    await generate(dir, { scenarios: fixture() });

    const comparison = XLSX.read(read(dir, 'Comparison.xlsx'), { type: 'buffer' });
    expect(comparison.SheetNames).toEqual(['TS-01', 'TS-02']);
    const reference = XLSX.read(read(dir, 'Reference.xlsx'), { type: 'buffer' });
    expect(reference.SheetNames).toEqual(['TS-01', 'TS-02']);

    expect([...read(dir, 'Semi.csv')]).toEqual([...writeCsv(csvSpec)]);

    expect(read(dir, '.DS_Store').subarray(0, 8)).toEqual(Buffer.from([0, 0, 0, 1, 0x42, 0x75, 0x64, 0x31]));
    expect(read(dir, '~$Comparison.xlsx')).toHaveLength(165);
    expect(read(dir, '~$Comparison.xlsx')[0]).toBe('Pramaan test'.length);
    expect(read(dir, '~$Comparison.xlsx').subarray(1, 13).toString('latin1')).toBe('Pramaan test');
    expect(read(dir, '._Comparison.xlsx').subarray(0, 8)).toEqual(Buffer.from([0, 5, 0x16, 7, 0, 2, 0, 0]));
    expect(read(dir, 'Corrupt.xlsx')).toHaveLength(512);
    expect(() => XLSX.read(read(dir, 'Corrupt.xlsx'), { type: 'buffer' })).toThrow();
    const archive = XLSX.read(read(dir, 'Archive/Old Comparison.xlsx'), { type: 'buffer' });
    expect(archive.SheetNames).toEqual(['Main']);
    expect(XLSX.utils.sheet_to_json(archive.Sheets['Main']!, { header: 1 })).toHaveLength(4);

    const parsed = setupFileSchema.parse(JSON.parse(read(dir, 'setups/TS-01.pramaan.json').toString('utf8')));
    expect(parsed).toEqual(setup('TS-01'));
    expect(read(dir, 'setups/TS-01.pramaan.json').toString('utf8')).toBe(JSON.stringify(setup('TS-01'), null, 2) + '\n');
    expect(existsSync(join(dir, 'Main.pramaan.json'))).toBe(true); // location 'root'
    expect(existsSync(join(dir, 'setups', 'Main.pramaan.json'))).toBe(false);

    const md = read(dir, 'SCENARIOS.md').toString('utf8');
    expect(md).toContain('### TS-01 — Fixture scenario');
    expect(md).toContain('### TS-02 — Second fixture scenario');
  });

  it('with an empty registry writes only the special files and a SCENARIOS.md with no entries', async () => {
    const dir = tmp();
    await generate(dir, { scenarios: [] });
    expect(listFiles(dir)).toEqual(
      ['.DS_Store', 'Archive/Old Comparison.xlsx', 'Corrupt.xlsx', 'SCENARIOS.md', '._Comparison.xlsx', '~$Comparison.xlsx'].sort(),
    );
    expect(read(dir, 'SCENARIOS.md').toString('utf8')).not.toContain('###');
  });

  it('never touches expected/ and never deletes anything', async () => {
    const dir = tmp();
    mkdirSync(join(dir, 'expected'));
    writeFileSync(join(dir, 'expected', 'TS-01.json'), '{"keep":true}');
    writeFileSync(join(dir, 'stray.txt'), 'stray');
    await generate(dir, { scenarios: fixture() });
    expect(readFileSync(join(dir, 'expected', 'TS-01.json'), 'utf8')).toBe('{"keep":true}');
    expect(readFileSync(join(dir, 'stray.txt'), 'utf8')).toBe('stray');
    expect(readdirSync(join(dir, 'expected'))).toEqual(['TS-01.json']);
  });

  it('refuses a file path that would write into expected/ or outside the output folder', async () => {
    const raw = (path: string): Scenario => ({ ...fixture()[0]!, files: [{ kind: 'raw', path, bytes: new Uint8Array([1]) }] });
    await expect(generate(tmp(), { scenarios: [raw('expected/x.json')] })).rejects.toThrow(/expected/);
    await expect(generate(tmp(), { scenarios: [raw('../escape.bin')] })).rejects.toThrow(/escapes/);
  });

  it('writes a password-protected workbook SheetJS cannot read, which decrypts to the plain workbook', async () => {
    const dir = tmp();
    const scenario: Scenario = { ...fixture()[0]!, files: [lockedSpec()] };
    await generate(dir, { scenarios: [scenario] });
    const encrypted = new Uint8Array(read(dir, 'Locked.xlsx'));
    expect(() => XLSX.read(encrypted, { type: 'array' })).toThrow();
    const plain = await writeXlsx({ ...lockedSpec(), password: undefined });
    expect(Buffer.from(decryptXlsx(encrypted, 'pramaan')).equals(Buffer.from(plain))).toBe(true);
    expect(() => decryptXlsx(encrypted, 'wrong')).toThrow();
  }, 60_000);

  it('keeps the encrypted file byte-identical when generated again, and re-encrypts when the content changed', async () => {
    const dir = tmp();
    const scenario = (extra: string[]): Scenario => ({ ...fixture()[0]!, files: [lockedSpec(extra)] });
    await generate(dir, { scenarios: [scenario([])] });
    const first = read(dir, 'Locked.xlsx');
    await generate(dir, { scenarios: [scenario([])] });
    expect(read(dir, 'Locked.xlsx').equals(first)).toBe(true);

    await generate(dir, { scenarios: [scenario(['3'])] });
    const changed = read(dir, 'Locked.xlsx');
    expect(changed.equals(first)).toBe(false);
    const plain = await writeXlsx({ ...lockedSpec(['3']), password: undefined });
    expect(Buffer.from(decryptXlsx(new Uint8Array(changed), 'pramaan')).equals(Buffer.from(plain))).toBe(true);
  }, 60_000);

  it('re-encrypts when the existing file is not decryptable with the password', async () => {
    const dir = tmp();
    const existing = join(dir, 'Locked.xlsx');
    const plain = await writeXlsx({ ...lockedSpec(), password: undefined });
    writeFileSync(existing, encryptXlsx(plain, 'other-password', null));
    const out = encryptXlsx(plain, 'pramaan', existing);
    expect(Buffer.from(decryptXlsx(out, 'pramaan')).equals(Buffer.from(plain))).toBe(true);
    writeFileSync(existing, 'garbage');
    expect(Buffer.from(decryptXlsx(encryptXlsx(plain, 'pramaan', existing), 'pramaan')).equals(Buffer.from(plain))).toBe(true);
  }, 60_000);

  it('encryptXlsx encrypts when there is no existing file', async () => {
    const plain = await writeXlsx({ ...lockedSpec(), password: undefined });
    const out = encryptXlsx(plain, 'pramaan', join(tmp(), 'nope.xlsx'));
    expect(() => XLSX.read(out, { type: 'array' })).toThrow();
    expect(Buffer.from(decryptXlsx(out, 'pramaan')).equals(Buffer.from(plain))).toBe(true);
    expect(encryptXlsx(plain, 'pramaan', null).length).toBeGreaterThan(0);
  }, 60_000);
});

describe('special files', () => {
  it('has the five expected paths, the raw ones with fixed headers and lengths', () => {
    const files = specialFiles();
    expect(files.map((f) => f.path)).toEqual(['.DS_Store', '~$Comparison.xlsx', '._Comparison.xlsx', 'Corrupt.xlsx', 'Archive/Old Comparison.xlsx']);
    expect(files.filter((f) => f.kind === 'raw')).toHaveLength(4);
    expect(files[4]).toMatchObject({ kind: 'xlsx', sheets: [{ name: 'Main' }] });
  });

  it('is deterministic', () => {
    const a = specialFiles();
    const b = specialFiles();
    for (let i = 0; i < a.length; i++) {
      const x = a[i]!;
      const y = b[i]!;
      if (x.kind === 'raw' && y.kind === 'raw') expect(Buffer.from(x.bytes).equals(Buffer.from(y.bytes))).toBe(true);
    }
  });
});

describe('buildFiles', () => {
  it('omits a main workbook with no sheets', () => {
    const only: Scenario = { ...fixture()[0]!, sheets: { comparison: [sheet('TS-01')] } };
    const paths = buildFiles([only]).map((f) => f.path);
    expect(paths).toContain('Comparison.xlsx');
    expect(paths).not.toContain('Reference.xlsx');
    expect(buildFiles([]).map((f) => f.path)).not.toContain('Comparison.xlsx');
  });

  it('keeps registry order for the sheets', () => {
    const files = buildFiles(fixture());
    const comparison = files.find((f) => f.path === 'Comparison.xlsx');
    expect(comparison?.kind === 'xlsx' && comparison.sheets.map((s) => s.name)).toEqual(['TS-01', 'TS-02']);
  });

  it('throws on a duplicate sheet name', () => {
    const [a, b] = fixture();
    const dup: Scenario = { ...b!, sheets: { comparison: [sheet('TS-01')] } };
    expect(() => buildFiles([a!, dup])).toThrow(/duplicate sheet name "TS-01"/);
  });

  it('throws on a duplicate path', () => {
    const [a, b] = fixture();
    const dup: Scenario = { ...b!, files: [csvSpec] };
    expect(() => buildFiles([a!, dup])).toThrow(/duplicate file path/);
    const clash: Scenario = { ...b!, files: [{ kind: 'raw', path: '.DS_Store', bytes: new Uint8Array() }] };
    expect(() => buildFiles([clash])).toThrow(/duplicate file path/);
  });
});

describe('renderScenariosMd', () => {
  it('describes each scenario, its runs, and null headers', () => {
    const md = renderScenariosMd(fixture());
    expect(md).toContain('### TS-01 — Fixture scenario');
    expect(md).toContain('- **Kind:** engine');
    expect(md).toContain('`Comparison.xlsx` sheets `TS-01`');
    expect(md).toContain('`Semi.csv` (csv, semicolon-separated, windows-1252, CRLF line endings)');
    expect(md).toContain('**Setup `TS-01`** (`setups/TS-01.pramaan.json`)');
    expect(md).toContain('**Setup `Main`** (`Main.pramaan.json`)');
    expect(md).toContain('Comparison `Trade ID` = Reference `Trade ID`');
    expect(md).toContain('Comparison `Notional` = Reference `Notional` (Sum)');
    expect(md).toContain('Comparison (empty) = Reference (empty)');
    expect(md).toContain('aggregation None; duplicate handling Exclude');
    expect(md).toContain('Threshold: 0; Ignore sign: off');
    expect(md).toContain('**Expected outcome**\n\nEverything is `Found`.');
    expect(md).toContain('**Notes**\n\nA ruling.');
    expect(md).not.toMatch(/\b(left|right)\b/i);
  });

  it('shows whitespace in a header explicitly', () => {
    const s = fixture()[0]!;
    s.runs[0]!.setup.keyPairs = [{ comparison: ' Trade ID', reference: 'Trade ID' }];
    const md = renderScenariosMd([s]);
    expect(md).toContain('`" Trade ID"`');
    expect(md).toContain('`"Trade\\u00a0ID"`');
  });

  it('renders no entries for an empty registry', () => {
    expect(renderScenariosMd([])).not.toContain('###');
  });
});
