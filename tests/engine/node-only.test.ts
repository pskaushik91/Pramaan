/**
 * Phase 1 acceptance (SPEC §12): the engine runs in Node with no browser APIs. Vitest runs every engine test in a
 * plain Node environment; this file also checks that the engine's source imports nothing but its own modules and
 * SheetJS. `tsconfig.engine.json` (no DOM lib) and the engine ESLint rules guard the rest.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as engine from '../../src/engine';

const ENGINE = path.resolve(import.meta.dirname, '../../src/engine');
const sources = readdirSync(ENGINE).filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'));

describe('the engine runs in Node with no browser APIs', () => {
  it('runs without window or document', () => {
    expect(typeof (globalThis as Record<string, unknown>).window).toBe('undefined');
    expect(typeof (globalThis as Record<string, unknown>).document).toBe('undefined');
    expect(engine.keyText({ type: 'text', text: ' 2027-03-15 ' })).toBe('15/03/2027');
  });

  it.each(sources)('%s imports only engine modules and SheetJS', (name) => {
    const source = readFileSync(path.join(ENGINE, name), 'utf8');
    const imports = [...source.matchAll(/^\s*(?:import|export)\b[^'"]*?from\s+['"]([^'"]+)['"]/gm)].map((match) => match[1]!);
    for (const specifier of imports) expect(specifier, specifier).toMatch(/^(\.\/[\w-]+|xlsx)$/);
  });
});
