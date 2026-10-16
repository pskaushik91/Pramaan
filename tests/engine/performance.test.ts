/**
 * Performance (SPEC §12):
 * - Phase 1: preparing 1,000 rows per side takes under 1 second in Node.
 * - Phase 2: a full run at 1,000 rows per side (re-read, validation, preparation, duplicate handling, aggregation
 *   and comparison) takes under 2 seconds in Node.
 * The large test workbooks hold about 1,200 rows per side (UI-19). The times include reading both files.
 */
import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import { finishRun, loadSheets, prepare, startRun, type Setup } from '../../src/engine';
import { loadSetup, readTestFile } from './harness';
import { setupOfFile } from '../../src/setup/setup-file';

function files(setup: Setup) {
  return {
    comparison: { name: setup.comparison.file, bytes: readTestFile(setup.comparison.file) },
    reference: { name: setup.reference.file, bytes: readTestFile(setup.reference.file) },
  };
}

describe('performance', () => {
  it.each(['UI-19', 'UI-19-book-key'])('reads and prepares run %s (1,000+ rows per side) in under 1 second', (run) => {
    const setup = setupOfFile(loadSetup(run));
    const start = performance.now();
    const loaded = loadSheets(setup, files(setup));
    if (!loaded.ok) throw new Error('blocked');
    const prepared = prepare(setup, loaded);
    const elapsed = performance.now() - start;

    expect(prepared.comparison.sourceRows).toBeGreaterThanOrEqual(1000);
    expect(prepared.reference.sourceRows).toBeGreaterThanOrEqual(1000);
    console.log(`${run}: ${prepared.comparison.sourceRows} and ${prepared.reference.sourceRows} rows prepared in ${elapsed.toFixed(0)} ms`);
    expect(elapsed).toBeLessThan(1000);
  });

  const aggregated = (setup: Setup): Setup => ({
    ...setup,
    comparison: { ...setup.comparison, aggregation: 'Aggregate by key' },
    reference: { ...setup.reference, aggregation: 'Aggregate by key' },
    comparePairs: setup.comparePairs.map((pair, i) => ({ ...pair, function: i === 0 ? 'Sum' : 'Count' })),
  });

  const lastOccurrence = (setup: Setup): Setup => ({
    ...setup,
    comparison: { ...setup.comparison, duplicateHandling: 'Last occurrence' },
    reference: { ...setup.reference, duplicateHandling: 'Last occurrence' },
  });

  it.each([
    ['UI-19', 'as saved', (s: Setup) => s],
    ['UI-19-book-key', 'Last occurrence on both sides', lastOccurrence],
    ['UI-19-book-key', 'both sides aggregated', aggregated],
  ] as const)('runs %s (%s, 1,000+ rows per side) in full in under 2 seconds', (run, variant, adapt) => {
    const setup = adapt(setupOfFile(loadSetup(run)));
    const start = performance.now();
    const started = startRun(setup, files(setup));
    if (!started.ok) throw new Error(started.failures.map((f) => f.message).join('; '));
    const results = finishRun(setup, started.prepared);
    const elapsed = performance.now() - start;

    expect(results.comparison.sourceRows).toBeGreaterThanOrEqual(1000);
    expect(results.reference.sourceRows).toBeGreaterThanOrEqual(1000);
    expect(results.grid.length).toBeGreaterThan(0);
    console.log(`${run} (${variant}): full run in ${elapsed.toFixed(0)} ms, ${results.grid.length} grid rows`);
    expect(elapsed).toBeLessThan(2000);
  });
});
