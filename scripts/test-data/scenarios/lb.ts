/**
 * Side label scenarios LB-01 to LB-06 (SPEC §13, Side labels; SPEC §2, decision F26).
 *
 * Every scenario is kind `results-screen`: its expected file gives each side's label for a run's Setup, worked out by
 * hand from the label rule in SPEC §2. No new data: adding a file to `test-data/` would change the folder-listing
 * scenarios, so every run reuses files already there, under its own run name (run names are unique across the
 * registry).
 *
 * Expected results are in `test-data/expected/LB-*.json`.
 */
import type { Scenario } from '../model';
import { runSetup } from './ex';
import { mainXlsxSetup } from './main';
import { uiScenarios } from './ui';

/** The Main Setup with a different Reference file and sheet, Key Pairs and Compare Pairs that both sheets have. */
function mainAgainst(file: string, sheet: string, keys: string[], compares: string[]) {
  const setup = mainXlsxSetup();
  setup.reference = { ...setup.reference, file, sheet };
  setup.keyPairs = keys.map((key) => ({ comparison: key, reference: key }));
  setup.comparePairs = compares.map((column) => ({ comparison: column, reference: column, function: null }));
  return setup;
}

export const lbScenarios: Scenario[] = [
  {
    id: 'LB-01',
    title: 'Files with different names',
    kind: 'results-screen',
    runs: [{ name: 'LB-01', setup: runSetup(uiScenarios, 'UI-19') }],
    uses: ['Large Comparison.xlsx', 'Large Reference.xlsx'],
    outcome: 'Labels `Large Comparison` and `Large Reference`: each file name without its extension (rule 1).',
    notes: 'Run `LB-01` reuses the Setup of run `UI-19`.',
  },
  {
    id: 'LB-02',
    title: 'Files named after the roles (`Comparison.xlsx` against `Comparison.csv`)',
    kind: 'results-screen',
    runs: [{ name: 'LB-02', setup: mainAgainst('Comparison.csv', 'Comparison', ['Trade ID', 'Book'], ['Notional', 'Counterparty']) }],
    uses: ['Comparison.xlsx', 'Comparison.csv'],
    outcome:
      'Labels `Comparison.xlsx` and `Comparison.csv`: a file name that is `Comparison` or `Reference` without its extension ' +
      'keeps the extension, so the label never reads as the other role.',
  },
  {
    id: 'LB-03',
    title: 'One workbook, two sheets',
    kind: 'results-screen',
    runs: [{ name: 'LB-03', setup: mainAgainst('Comparison.xlsx', 'IN-13', ['Trade ID'], ['Notional', 'Counterparty']) }],
    uses: ['Comparison.xlsx'],
    outcome:
      'Labels `Comparison · Main` and `Comparison · IN-13`: the file names are the same, so each label is the file name ' +
      'without its extension, then ` · ` and the sheet (rule 3).',
  },
  {
    id: 'LB-04',
    title: 'Same file and sheet on both sides',
    kind: 'results-screen',
    runs: [{ name: 'LB-04', setup: runSetup(uiScenarios, 'UI-09') }],
    uses: ['Comparison.xlsx'],
    outcome: 'Labels `Comparison · Main (Comparison)` and `Comparison · Main (Reference)`: the role is added in brackets (rule 4).',
    notes: 'Run `LB-04` reuses the Setup of run `UI-09`.',
  },
  {
    id: 'LB-05',
    title: 'File and sheet names written decomposed (as macOS can)',
    kind: 'results-screen',
    runs: [{ name: 'LB-05', setup: runSetup(uiScenarios, 'UI-25 Société') }],
    uses: ['Société.xlsx'],
    outcome:
      'Labels `Société · Opérations` and `Société · Référence`, written NFC although the ' +
      'Setup names the file and sheets in NFD (rule 3: one workbook on both sides).',
    notes: 'Run `LB-05` reuses the Setup of run `UI-25 Société`, written to `setups/`.',
  },
  {
    id: 'LB-06',
    title: 'Swap',
    kind: 'results-screen',
    runs: [{ name: 'LB-06', setup: runSetup(uiScenarios, 'UI-10-swapped') }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'Labels `Reference.xlsx` (Comparison side) and `Comparison.xlsx` (Reference side): they follow the files through ' +
      'the Swap. The key counts read `Only in Reference.xlsx` for keys only on the Comparison side; the legend reads ' +
      '`Comparison: Reference.xlsx · UI-10b` and `Reference: Comparison.xlsx · UI-10a`.',
    notes: 'Run `LB-06` reuses the Setup of run `UI-10-swapped` (Setup `UI-10` after Swap).',
  },
];
