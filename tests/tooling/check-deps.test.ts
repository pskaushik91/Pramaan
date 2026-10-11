import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { checkLock } from '../../scripts/check-no-registry-xlsx.mjs';

const CDN = 'https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz';
const REGISTRY = 'https://registry.npmjs.org/xlsx/-/xlsx-0.18.5.tgz';
type Entry = { name?: string; version?: string; resolved?: string };
const lock = (packages: Record<string, Entry>) => ({ lockfileVersion: 3, packages });

describe('check:deps (xlsx only from the SheetJS CDN)', () => {
  it('passes on the real package-lock.json', () => {
    const real = JSON.parse(readFileSync(fileURLToPath(new URL('../../package-lock.json', import.meta.url)), 'utf8'));
    const result = checkLock(real);
    expect(result.problems).toEqual([]);
    expect(result.found).toBeGreaterThanOrEqual(1);
  });

  it('accepts xlsx from the CDN, also nested', () => {
    const r = checkLock(lock({ 'node_modules/xlsx': { resolved: CDN }, 'node_modules/a/node_modules/xlsx': { resolved: CDN } }));
    expect(r).toEqual({ found: 2, problems: [] });
  });

  it('fails when xlsx comes from the npm registry', () => {
    expect(checkLock(lock({ 'node_modules/xlsx': { resolved: REGISTRY } })).problems).toHaveLength(1);
  });

  it('fails when the lockfile has no xlsx entry at all', () => {
    const r = checkLock(lock({ 'node_modules/exceljs': { resolved: 'https://registry.npmjs.org/exceljs/-/exceljs-4.4.0.tgz' } }));
    expect(r.found).toBe(0);
    expect(r.problems).toHaveLength(1);
  });

  it('catches xlsx installed under an npm alias', () => {
    const r = checkLock(
      lock({
        'node_modules/xlsx': { resolved: CDN },
        'node_modules/sheetjs-old': { name: 'xlsx', version: '0.18.5', resolved: REGISTRY },
      }),
    );
    expect(r.found).toBe(2);
    expect(r.problems).toHaveLength(1);
    expect(r.problems[0]).toContain('node_modules/sheetjs-old');
  });
});
