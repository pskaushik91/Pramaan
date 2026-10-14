/**
 * Results screen scenarios RS-01 to RS-08 (SPEC §13, Results screens; SPEC §9.1 to §9.3, §6.7, §12 Phase 4).
 *
 * Every scenario is kind `results-screen`: Phase 4's end-to-end tests check the rendered summary, grid, filters,
 * highlighting and sections in Chromium and WebKit. Its expected file references the scenarios whose expected
 * results the screen must show, plus `behaviour` assertions that spell out what is checked against which expected
 * file. No new data: every run reuses an existing Setup under its own name (run names are unique across the registry).
 *
 * Expected results are in `test-data/expected/RS-*.json`.
 */
import type { Scenario } from '../model';
import { duScenarios } from './du';
import { ex08Setup, runSetup } from './ex';
import { mainXlsxSetup } from './main';

const MAIN_RUN = (id: string): string => `Run \`${id}\` reuses the \`Main\` Setup, because every scenario needs a run.`;

export const rsScenarios: Scenario[] = [
  {
    id: 'RS-01',
    title: 'Summary panel',
    kind: 'results-screen',
    runs: [{ name: 'RS-01', setup: mainXlsxSetup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'The Summary panel shows every §9.1 item. Run `RS-01` (the `Main` Setup): Comparison 20 source rows, 20 compared, ' +
      '0 duplicate keys and rows; Reference the same; 18 `Found`, 2 `Only in Comparison.xlsx`, 2 `Only in Reference.xlsx`, 0 keys ' +
      '`Duplicate (excluded)`, 0 rows `Duplicate (not used)`; mismatches Notional 2, Trade Date 1, Counterparty 1, Rate 2; ' +
      'All Match FALSE 5; no data issues; and every run setting (files and sheets, Key Pairs, Compare Pairs with ' +
      'functions, aggregation and duplicate handling per side, Threshold, Ignore sign, date and time of the run). The ' +
      'other referenced runs (DU-06, DU-04, AG-01, EX-08, IN-13) show their expected summaries, including duplicate, ' +
      'aggregated and data issue counts and the note that hidden and filtered rows were included.',
    notes:
      `${MAIN_RUN('RS-01')} Not asserted (unruled): the layout and wording of the panel beyond the values, the date and ` +
      'time format, and whether the hidden-rows note also shows when no row is hidden.',
  },
  {
    id: 'RS-02',
    title: 'Results grid',
    kind: 'results-screen',
    runs: [{ name: 'RS-02', setup: mainXlsxSetup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'The grid of run `RS-02` (the `Main` Setup) has the columns `Key`, `Key Status`, `Duplicate Note`, `All Match`, then ' +
      'for each Compare Pair in table order `<Column>_<Reference side label>`, `<Column>_<Comparison side label>`, ' +
      '`<Column>_Match`, named after the Comparison header (`Notional_Reference.xlsx`, not `Notional Amt_Reference.xlsx`); ' +
      '20 rows in C4 order; original values as ' +
      'displayed in the file (`1,250,000.00`, `01/03/2027`, `4.25%`, Reference text `2500000`, `DEUTSCHE BANK`).',
    notes: MAIN_RUN('RS-02'),
  },
  {
    id: 'RS-03',
    title: 'Highlighting',
    kind: 'results-screen',
    runs: [{ name: 'RS-03', setup: mainXlsxSetup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'Run `RS-03` (the `Main` Setup): the 6 FALSE Match cells (T1005 Notional, T1008 Trade Date, T1010 Counterparty, ' +
      'T1012 Rate, T1014 Notional and Rate) and the 5 FALSE All Match cells are light red `#FFC7CE`; the cells showing ' +
      '`Only in Comparison.xlsx` (Key Status and All Match of `T1011|FX-LDN` and `T1015|IR-NYC`) are light amber `#FFEB9C`; no ' +
      'other cell of those rows with a FALSE, and no cell of the 13 rows with All Match TRUE, is highlighted.',
    notes:
      `${MAIN_RUN('RS-03')} Not asserted (unruled): whether the other cells of an \`Only in Comparison\` row are also tinted.`,
  },
  {
    id: 'RS-04',
    title: 'Filters',
    kind: 'results-screen',
    runs: [{ name: 'RS-04', setup: mainXlsxSetup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'Run `RS-04` (the `Main` Setup). All Match = FALSE shows exactly `T1005|IR-NYC`, `T1008|CR-LDN`, `T1010|EQ-HKG`, ' +
      '`T1012|FX-LDN`, `T1014|IR-NYC`. `Only in Comparison.xlsx` shows exactly `T1011|FX-LDN`, `T1015|IR-NYC`. Mismatches in ' +
      'Notional: `T1005|IR-NYC`, `T1014|IR-NYC`; Trade Date: `T1008|CR-LDN`; Counterparty: `T1010|EQ-HKG`; Rate: ' +
      '`T1012|FX-LDN`, `T1014|IR-NYC`. Key search `T101`: the 10 keys `T1010|EQ-HKG` to `T1019|EQ-HKG`; `T1021` (Only in ' +
      'Reference): no rows. Clearing the filter shows all 20 rows.',
    notes:
      `${MAIN_RUN('RS-04')} The search texts use the keys' own case and match the start of the key, so the result is the ` +
      'same whether the search is case-sensitive or not and whether it matches anywhere or only at the start. Combining ' +
      'filters is not asserted.',
  },
  {
    id: 'RS-05',
    title: 'Duplicate Note',
    kind: 'results-screen',
    runs: [{ name: 'RS-05', setup: runSetup(duScenarios, 'DU-06') }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'Run `RS-05` (the DU-06 Setup, First occurrence on both sides): Duplicate Note `T8601` blank; `T8602` `Comparison.xlsx: ' +
      'first of 3 rows used`; `T8603` `Reference.xlsx: first of 2 rows used`; `T8604` `Comparison.xlsx: first of 2 rows used; ' +
      'Reference.xlsx: first of 2 rows used`. Run `DU-07` (Last occurrence): `T8702` `Comparison.xlsx: last of 3 rows used`, ' +
      '`T8703` `Reference.xlsx: last of 2 rows used`, `T8704` `Comparison.xlsx: last of 2 rows used; Reference.xlsx: last of 2 rows used`. ' +
      'Run `DU-08`: `T8803` `Comparison.xlsx: first of 2 rows used`. The values shown are those of the row used.',
    notes: 'Run `RS-05` reuses the DU-06 Setup, because every scenario needs a run.',
  },
  {
    id: 'RS-06',
    title: 'Duplicates, Exceptions and Data issues sections',
    kind: 'results-screen',
    runs: [{ name: 'RS-06', setup: ex08Setup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'Duplicates section: every duplicate key with its sides, row counts per side and handling (DU-06: `T8602` ' +
      'Comparison 3 / Reference 1, First row used; `T8603` 1 / 2; `T8604` 2 / 2 on both sides; DU-08: `T8802` both sides, ' +
      '`Excluded`; DU-04: `T8402`, `T8405` `Excluded`). Exceptions section: run `RS-06` (the EX-08 Setup) lists `E0805|` ' +
      'with Reference row 5, Notional `#DIV/0!`, Counterparty `BNP Paribas`; `Main` lists `T1015|IR-LDN` (row 15) and ' +
      '`T1021|FX-LDN` (row 21). Data issues section of run `RS-06`: 3 issues; filtering by type `Excel error value` leaves ' +
      'Comparison row 5 Counterparty `#N/A` and Reference row 5 Notional `#DIV/0!`; by type `Partly blank key` leaves ' +
      'Reference row 5 Book; by side Comparison leaves the first; by side Reference leaves the other two.',
    notes:
      'Run `RS-06` reuses the EX-08 Setup (its data has an exception and data issues of two types on both sides), because ' +
      'every scenario needs a run. Not asserted (unruled): how a row count of 0 is shown, and the order of the lists.',
  },
  {
    id: 'RS-07',
    title: 'Duplicate Review opened from the Duplicates section',
    kind: 'results-screen',
    runs: [{ name: 'RS-07', setup: runSetup(duScenarios, 'DU-12') }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'After run `RS-07` (the DU-12 Setup), clicking the key `T9203` (found by its text; the list order is not asserted) in the Duplicates section opens the ' +
      'Duplicate Review screen with `T9203` selected: Comparison rows 5, 6 and Reference row 5 stacked, every column in ' +
      'the Same line. Going back and clicking `T9201` opens it with `T9201` selected: Comparison rows 2, 3 and Reference ' +
      'rows 2, 3, as described in `expected/DU-12.json`.',
    notes:
      'Run `RS-07` reuses the DU-12 Setup, because every scenario needs a run. `T9201` repeats on both sides, so the ' +
      'duplicate pop-up total is unruled; the test clicks **Proceed** without checking the pop-up text.',
  },
  {
    id: 'RS-08',
    title: 'Grid against expected results',
    kind: 'results-screen',
    runs: [{ name: 'RS-08', setup: mainXlsxSetup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'For every scenario run whose expectation is `full`, or `sameResultsAs` with a chain that ends at a `full` ' +
      'expectation, the rendered grid equals that expected `grid`: the same rows in C4 order, and for each row the key, ' +
      'Key Status, Duplicate Note, All Match, and each column\'s Reference value, Comparison value and Match, shown as ' +
      'displayed text.',
    notes:
      `${MAIN_RUN('RS-08')} The referenced scenarios are those listed in \`expected/RS-08.json\`: every scenario, other than ` +
      'RS-08 and EX-07, with a run whose expectation is `full` or whose `sameResultsAs` chain ends at a `full` expectation. ' +
      '`npm run check:test-data` enforces the list. Runs whose chain ends at a summary-only run (`RS-07` and `EX-09` name ' +
      '`DU-12`, `UI-13` names `DU-09-aggregated`) have no expected grid and are not included.',
  },
];
