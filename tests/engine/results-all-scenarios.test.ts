/**
 * The full results model for every run outside the Phase 2 acceptance list (phase-2-scenarios.test.ts) whose results
 * are known: `full`, `summary`, `sameResultsAs` and `blocked` expectations of the IN, KY, DU, UI, RS and EX scenarios.
 * Also the engine side of the validation assertions (UI-08, UI-18: every SPEC §4.8 failure) and of the duplicate
 * pop-up (DU-10, DU-11: the counts of SPEC §6.5).
 */
import { describe, expect, it } from 'vitest';
import { expectedFiles, expectFailures, expectRun } from './expect-run';
import { runFull } from './harness';
import { PHASE_2_IDS } from './phase-2-ids';

const runs = expectedFiles
  .filter((file) => !PHASE_2_IDS.includes(file.id))
  .flatMap((file) => file.runs.map((run) => ({ id: file.id, name: run.run, run })));

describe.each(runs)('$id run $name', ({ run }) => {
  it(`gives the expected ${run.scope === 'sameResultsAs' ? `results of ${run.sameResultsAs}` : `${run.scope} results`}`, () => {
    expectRun(run);
  });
});

const validations = expectedFiles.flatMap((file) =>
  (file.assertions ?? []).flatMap((assertion) => (assertion.type === 'validation' ? [{ id: file.id, ...assertion }] : [])),
);

describe('validation assertions (SPEC §4.8)', () => {
  it('cover runs UI-08, UI-08-files, UI-08-no-pairs, UI-08-aggregation, UI-18-header and UI-18-sheet', () => {
    expect(validations.map((v) => v.run).sort()).toEqual(
      ['UI-08', 'UI-08-aggregation', 'UI-08-files', 'UI-08-no-pairs', 'UI-18-header', 'UI-18-sheet'].sort(),
    );
  });
  it.each(validations.map((v) => [v.id, v.run, v] as const))('%s run %s: blocked with exactly the expected failures', (_, run, assertion) => {
    const outcome = runFull(run);
    expect(outcome.kind).toBe('blocked');
    if (outcome.kind === 'blocked') expectFailures(outcome.failures, assertion.failures);
  });
});

const popups = expectedFiles.flatMap((file) =>
  (file.assertions ?? []).flatMap((assertion) => (assertion.type === 'duplicatePopup' ? [{ id: file.id, ...assertion }] : [])),
);

describe('duplicate pop-up counts (SPEC §6.5)', () => {
  it.each(popups.map((p) => [p.id, p.run, p] as const))('%s run %s', (_, run, popup) => {
    const outcome = runFull(run);
    expect(outcome.kind).toBe('results');
    if (outcome.kind !== 'results') return;
    const counts = outcome.duplicateCounts;
    if (popup.text === null) {
      expect(counts.total).toBe(0);
    } else {
      // The counts follow the side labels (F26): `(<Comparison side label>: n, <Reference side label>: n)`.
      const [, total, comparison, reference] = /There are (\d+) duplicate keys \(.+?: (\d+), .+?: (\d+)\)/.exec(popup.text)!;
      expect(counts).toEqual({ total: Number(total), comparison: Number(comparison), reference: Number(reference) });
    }
  });
});
