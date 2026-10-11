/**
 * The engine side of Run (SPEC §4.7). Run has a pause: after the files are re-read, validated and prepared, the UI
 * asks the user to confirm any duplicate keys (§6.5) before the comparison goes ahead.
 *
 * 1. `startRun`: re-read both files, validate (§4.8; every failure at once), prepare each side and count duplicate keys.
 * 2. The UI shows the duplicate pop-up when `duplicateCounts.total` is above 0. Cancel ends the run.
 * 3. `finishRun`: apply duplicate handling, aggregate and compare (§6.6, §7, §8), giving the results model (§9).
 */
import { duplicateCounts, type DuplicateCounts } from './duplicates';
import { loadSide, prepare, type PreparedData, type SourceFile } from './prepare';
import { buildResults, type Results } from './results';
import type { Setup, ValidationFailure } from './types';
import type { Sheet } from './workbook';
import { validateSetup } from './validate';

export type StartRunResult =
  | { ok: false; failures: ValidationFailure[] }
  | { ok: true; prepared: PreparedData; duplicateCounts: DuplicateCounts; sheets: { comparison: Sheet; reference: Sheet } };

/**
 * Re-reads both files, validates the Setup against them and prepares each side. Validation failures stop the run and
 * are all returned together: the file and sheet checks first, then the pairing tables, aggregation and settings.
 * A run that can go ahead also returns the sheets it read, for the Duplicate Review screen opened from the results.
 */
export function startRun(setup: Setup, files: { comparison: SourceFile; reference: SourceFile }): StartRunResult {
  const comparison = loadSide('Comparison', files.comparison, setup.comparison.sheet);
  const reference = loadSide('Reference', files.reference, setup.reference.sheet);
  const failures = [
    ...[comparison, reference].flatMap((load) => (load.ok ? [] : [load.failure])),
    ...validateSetup(setup, {
      comparison: comparison.ok ? comparison.sheet : null,
      reference: reference.ok ? reference.sheet : null,
    }),
  ];
  if (failures.length > 0 || !comparison.ok || !reference.ok) return { ok: false, failures };
  const sheets = { comparison: comparison.sheet, reference: reference.sheet };
  const prepared = prepare(setup, sheets);
  return { ok: true, prepared, duplicateCounts: duplicateCounts(prepared), sheets };
}

/** Completes a run after the user has confirmed any duplicates: duplicate handling, aggregation and comparison. */
export function finishRun(setup: Setup, prepared: PreparedData): Results {
  return buildResults(setup, prepared);
}

/** A whole run without the confirmation pause, for callers that have nothing to confirm (tests, scripts). */
export function runComparison(
  setup: Setup,
  files: { comparison: SourceFile; reference: SourceFile },
): { ok: false; failures: ValidationFailure[] } | { ok: true; results: Results; duplicateCounts: DuplicateCounts } {
  const started = startRun(setup, files);
  if (!started.ok) return started;
  return { ok: true, results: finishRun(setup, started.prepared), duplicateCounts: started.duplicateCounts };
}
