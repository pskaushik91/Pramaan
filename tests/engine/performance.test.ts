/**
 * Phase 1 acceptance (SPEC §12): preparing 1,000 rows per side takes under 1 second in Node. The large test
 * workbooks hold about 1,200 rows per side (UI-19). The time covers reading both files and preparing them.
 */
import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import { loadSheets, prepare } from '../../src/engine';
import { loadSetup, readTestFile } from './harness';

describe('performance', () => {
  it.each(['UI-19', 'UI-19-book-key'])('reads and prepares run %s (1,000+ rows per side) in under 1 second', (run) => {
    const setup = loadSetup(run);
    const files = {
      comparison: { name: setup.comparison.file, bytes: readTestFile(setup.comparison.file) },
      reference: { name: setup.reference.file, bytes: readTestFile(setup.reference.file) },
    };
    const start = performance.now();
    const loaded = loadSheets(setup, files);
    if (!loaded.ok) throw new Error('blocked');
    const prepared = prepare(setup, loaded);
    const elapsed = performance.now() - start;

    expect(prepared.comparison.sourceRows).toBeGreaterThanOrEqual(1000);
    expect(prepared.reference.sourceRows).toBeGreaterThanOrEqual(1000);
    console.log(`${run}: ${prepared.comparison.sourceRows} and ${prepared.reference.sourceRows} rows prepared in ${elapsed.toFixed(0)} ms`);
    expect(elapsed).toBeLessThan(1000);
  });
});
