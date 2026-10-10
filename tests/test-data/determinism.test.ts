import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { decryptXlsx } from '../../scripts/test-data/encrypt';
import { generate } from '../../scripts/test-data/generate';
import type { Scenario } from '../../scripts/test-data/model';
import { scenarios as registry } from '../../scripts/test-data/scenarios/index';
import { buildFiles } from '../../scripts/test-data/workbooks';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));

const tempDirs: string[] = [];
const tmp = (): string => {
  const d = mkdtempSync(join(tmpdir(), 'pramaan-det-'));
  tempDirs.push(d);
  return d;
};
afterEach(() => {
  for (const d of tempDirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function listFiles(dir: string, prefix = ''): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(dir, prefix)).sort()) {
    const rel = prefix ? `${prefix}/${name}` : name;
    if (statSync(join(dir, rel)).isDirectory()) out.push(...listFiles(dir, rel));
    else out.push(rel);
  }
  return out;
}

/** Password of every password-protected workbook the scenarios declare, by path. */
function passwords(scenarios: Scenario[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const f of buildFiles(scenarios)) if (f.kind === 'xlsx' && f.password !== undefined) map.set(f.path, f.password);
  return map;
}

/** Same files, byte-identical, except password-protected workbooks, which must decrypt to identical bytes. */
function expectSameFolders(a: string, b: string, protectedFiles: Map<string, string>): void {
  const filesA = listFiles(a);
  expect(listFiles(b)).toEqual(filesA);
  for (const rel of filesA) {
    const bytesA = readFileSync(join(a, rel));
    const bytesB = readFileSync(join(b, rel));
    const password = protectedFiles.get(rel);
    if (password === undefined) {
      expect(bytesA.equals(bytesB), `${rel} differs`).toBe(true);
    } else {
      const plainA = Buffer.from(decryptXlsx(new Uint8Array(bytesA), password));
      const plainB = Buffer.from(decryptXlsx(new Uint8Array(bytesB), password));
      expect(plainA.equals(plainB), `${rel} decrypts differently`).toBe(true);
    }
  }
}

const locked: Scenario = {
  id: 'DT-00',
  title: 'Fixture with a password-protected workbook',
  kind: 'engine',
  sheets: { comparison: [{ name: 'DT-00', rows: [['Trade ID'], ['1']] }] },
  files: [{ kind: 'xlsx', path: 'Locked.xlsx', sheets: [{ name: 'Main', rows: [['Trade ID', 'Book'], ['1', 'FX']] }], password: 'pramaan' }],
  runs: [
    {
      name: 'DT-00',
      setup: {
        format: 'pramaan-setup',
        formatVersion: 1,
        comparison: { file: 'Locked.xlsx', sheet: 'Main', aggregation: 'None', duplicateHandling: 'Exclude' },
        reference: { file: 'Comparison.xlsx', sheet: 'DT-00', aggregation: 'None', duplicateHandling: 'Exclude' },
        keyPairs: [{ comparison: 'Trade ID', reference: 'Trade ID' }],
        comparePairs: [],
        threshold: 0,
        ignoreSign: false,
      },
    },
  ],
  outcome: 'n/a',
};

describe('generator determinism', () => {
  it('generates the real registry twice into fresh folders with identical files', async () => {
    const a = tmp();
    const b = tmp();
    await generate(a);
    await generate(b);
    expectSameFolders(a, b, passwords(registry));
  }, 120_000);

  it('compares a password-protected workbook by its decrypted content (fixture registry)', async () => {
    const a = tmp();
    const b = tmp();
    await generate(a, { scenarios: [locked] });
    await generate(b, { scenarios: [locked] });
    const protectedFiles = passwords([locked]);
    expect([...protectedFiles.keys()]).toEqual(['Locked.xlsx']);
    expectSameFolders(a, b, protectedFiles);
  }, 120_000);

  it('regenerates the committed test-data/ with no byte changes', async () => {
    const committed = join(repoRoot, 'test-data');
    expect(existsSync(committed)).toBe(true);
    const copy = join(tmp(), 'test-data');
    cpSync(committed, copy, { recursive: true });
    await generate(copy);
    // every file of the copy, including expected/, must equal the committed one, and nothing is added
    expectSameFolders(committed, copy, new Map());
  }, 120_000);

  it('regenerates a fixture folder containing a password-protected workbook with no byte changes', async () => {
    const dir = tmp();
    await generate(dir, { scenarios: [locked] });
    const copy = join(tmp(), 'copy');
    cpSync(dir, copy, { recursive: true });
    await generate(copy, { scenarios: [locked] });
    expectSameFolders(dir, copy, new Map()); // keep-if-unchanged: even the encrypted file is byte-identical
  }, 120_000);
});
