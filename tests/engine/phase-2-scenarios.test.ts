/**
 * Phase 2 scenario tests (SPEC §12 Phase 2): each acceptance scenario's runs go through the whole engine (re-read,
 * validation, preparation, duplicate handling, aggregation, comparison) and the full results model is compared with
 * `test-data/expected/`. Scenarios IN-21, DU-04 to DU-08, AG-01 to AG-15, and every NU, TX, DT, BL and ST scenario.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { expectedFiles, expectRun } from './expect-run';
import { TEST_DATA, loadSetup } from './harness';
import { PHASE_2_IDS } from './phase-2-ids';

const phase2Files = PHASE_2_IDS.map((id) => expectedFiles.find((file) => file.id === id)!);

describe('the Phase 2 acceptance list', () => {
  it('names 60 scenarios, each with an expected file', () => {
    expect(PHASE_2_IDS).toHaveLength(60);
    expect(phase2Files.every(Boolean)).toBe(true);
  });
});

describe.each(PHASE_2_IDS)('%s', (id) => {
  const file = expectedFiles.find((candidate) => candidate.id === id)!;
  it.each(file.runs.map((run) => [run.run, run] as const))('run %s: full results model as expected', (_, run) => {
    expectRun(run);
  });
});

describe('IN-23: source files are never modified by a full run', () => {
  const sourceFiles = [
    ...new Set(
      phase2Files.flatMap((file) => file.runs.map((run) => loadSetup(run.run))).flatMap((setup) => [setup.comparison.file, setup.reference.file]),
    ),
  ];
  const hash = (name: string) => createHash('sha256').update(readFileSync(path.join(TEST_DATA, name))).digest('hex');
  const before = new Map<string, string>();

  beforeAll(() => {
    for (const name of sourceFiles) before.set(name, hash(name));
  });

  it('hashes every source file of the Phase 2 runs before and after they all run', () => {
    expect(sourceFiles.length).toBeGreaterThan(0);
    for (const file of phase2Files) for (const run of file.runs) expectRun(run);
  });

  afterAll(() => {
    for (const name of sourceFiles) expect(hash(name), name).toBe(before.get(name));
  });
});
