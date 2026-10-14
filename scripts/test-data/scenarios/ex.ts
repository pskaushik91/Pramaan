/**
 * Export scenarios EX-01 to EX-11 (SPEC §13, Export; SPEC §9.4, §12 Phase 5).
 *
 * Every scenario is kind `export`: Phase 5 checks it with Node tests that open the exported workbook with ExcelJS
 * (sheet names, columns, values, cell types, fills) and with end-to-end tests (export to the folder in Chromium; a
 * download in WebKit and in Chromium with write access denied). Its expected file holds references to the engine
 * scenarios whose expected results the workbook must reproduce, plus structured assertions (`exportFileName`,
 * `exportSheets`, `sourceFilesUnchanged`, `behaviour`).
 *
 * Most runs reuse an existing Setup under their own name (run names are unique across the registry). New data:
 * sheet `EX-08` in `Comparison.xlsx` / `Reference.xlsx` (Annotated Comparison, with a Comparison column already
 * named `Notional_Reference.xlsx`), which has a `full` expectation worked out by hand.
 *
 * Expected results are in `test-data/expected/EX-*.json`, worked out by hand.
 */
import type { CellValue, ExcelErrorCode, Scenario, SheetData } from '../model';
import type { SetupFile } from '../setup-schema';
import { duScenarios } from './du';
import { mainXlsxSetup } from './main';

// ---------------------------------------------------------------- helpers

/** A number cell in General format (Excel shows its shortest form). */
const n = (value: number): CellValue => ({ number: value });
/** An Excel error cell. */
const e = (error: ExcelErrorCode): CellValue => ({ error });

/** A copy of the Setup of run `name`, found in `scenarios`, for a run that reuses it under its own name. */
export function runSetup(scenarios: Scenario[], name: string): SetupFile {
  const run = scenarios.flatMap((s) => s.runs).find((r) => r.name === name);
  if (!run) throw new Error(`no run named "${name}"`);
  return structuredClone(run.setup);
}

// ---------------------------------------------------------------- EX-08: Annotated Comparison

// The Comparison sheet already has a column named `Notional_Reference.xlsx` (stale values from an earlier
// reconciliation; E0802's differs from the Reference value), so the inserted `<Column>_<Reference side label>` header
// for Compare Pair `Notional` (the label of `Reference.xlsx` is `Reference.xlsx`, F26) clashes and becomes
// `Notional_Reference.xlsx (2)`. Row 4 is empty (skipped). E0803 holds a `#N/A` error cell in
// Counterparty. E0804 is Only in Comparison. Reference E0805 has a blank Book (partly blank key, Only in Reference)
// and a `#DIV/0!` error cell in Notional.
const ex08Comparison: SheetData = {
  name: 'EX-08',
  rows: [
    ['Trade ID', 'Book', 'Notional', 'Notional_Reference.xlsx', 'Counterparty', 'Currency'],
    ['E0801', 'FX-LDN', n(1000000), n(1000000), 'Barclays', 'USD'],
    ['E0802', 'FX-LDN', n(2000000), n(2400000), 'HSBC', 'GBP'],
    [null, null, null, null, null, null],
    ['E0803', 'IR-LDN', n(500000), n(500000), e('#N/A'), 'EUR'],
    ['E0804', 'CR-LDN', n(750000), n(750000), 'Nomura', 'USD'],
  ],
};
const ex08Reference: SheetData = {
  name: 'EX-08',
  rows: [
    ['Trade ID', 'Book', 'Notional', 'Counterparty'],
    ['E0801', 'FX-LDN', n(1000000), 'Barclays'],
    ['E0802', 'FX-LDN', n(2500000), 'HSBC'],
    ['E0803', 'IR-LDN', n(500000), 'UBS'],
    ['E0805', null, e('#DIV/0!'), 'BNP Paribas'],
  ],
};

/** The Setup of run `EX-08` (SPEC §13 defaults). */
export const ex08Setup = (): SetupFile => ({
  format: 'pramaan-setup',
  formatVersion: 1,
  comparison: { file: 'Comparison.xlsx', sheet: 'EX-08', aggregation: 'None', duplicateHandling: 'Exclude' },
  reference: { file: 'Reference.xlsx', sheet: 'EX-08', aggregation: 'None', duplicateHandling: 'Exclude' },
  keyPairs: [
    { comparison: 'Trade ID', reference: 'Trade ID' },
    { comparison: 'Book', reference: 'Book' },
  ],
  comparePairs: [
    { comparison: 'Notional', reference: 'Notional', function: null },
    { comparison: 'Counterparty', reference: 'Counterparty', function: null },
  ],
  threshold: 0,
  ignoreSign: false,
});

// ---------------------------------------------------------------- shared notes

const MAIN_RUN = (id: string): string => `Run \`${id}\` reuses the \`Main\` Setup, because every scenario needs a run.`;
const CLOCK =
  'The e2e test fixes the browser clock and time zone (for example 2027-04-01 09:30 in Asia/Kolkata), so the time stamp ' +
  'in the file name is known.';
const STAMP_RULING =
  'Ruling (for owner confirmation): `YYYYMMDD_HHMM` is the local date and time at which **Export to Excel** is clicked.';

// ---------------------------------------------------------------- scenarios

export const exScenarios: Scenario[] = [
  {
    id: 'EX-01',
    title: 'Export to the folder',
    kind: 'export',
    runs: [{ name: 'EX-01', setup: mainXlsxSetup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'In live folder mode (Chromium), **Export to Excel** after run `EX-01` (the `Main` Setup) writes ' +
      '`Comparison_vs_Reference_YYYYMMDD_HHMM.xlsx` into the chosen folder (C15: file names without extension), e.g. ' +
      '`Comparison_vs_Reference_20270401_0930.xlsx` at 09:30 on 1 April 2027; no download is offered and the source files ' +
      'are unchanged.',
    notes: `${MAIN_RUN('EX-01')} ${CLOCK} ${STAMP_RULING}`,
  },
  {
    id: 'EX-02',
    title: 'Second export within the same minute',
    kind: 'export',
    runs: [{ name: 'EX-02', setup: mainXlsxSetup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'Exporting run `EX-02` (the `Main` Setup) twice within the same minute writes `Comparison_vs_Reference_<stamp>.xlsx` ' +
      'and then `Comparison_vs_Reference_<stamp>_2.xlsx`; a third export in that minute writes `…_3.xlsx`. The first ' +
      'file is not overwritten.',
    notes: `${MAIN_RUN('EX-02')} ${CLOCK} Live folder mode (Chromium) only: in read-only folder mode the app cannot see earlier downloads.`,
  },
  {
    id: 'EX-03',
    title: 'Write access denied',
    kind: 'export',
    runs: [{ name: 'EX-03', setup: mainXlsxSetup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'In live folder mode with write access to the folder denied, **Export to Excel** after run `EX-03` (the `Main` ' +
      'Setup) offers the workbook as a browser download named `Comparison_vs_Reference_YYYYMMDD_HHMM.xlsx`; nothing is ' +
      'written to the folder and no error stops the app.',
    notes: `${MAIN_RUN('EX-03')} ${CLOCK} Write denial is simulated as in UI-16 (the OPFS folder handle is wrapped).`,
  },
  {
    id: 'EX-04',
    title: 'Sheets',
    kind: 'export',
    runs: [{ name: 'EX-04', setup: mainXlsxSetup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'Run `EX-04` (the `Main` Setup, neither side aggregated) exports six sheets in §9.4 order: `Summary`, `Results`, ' +
      '`Annotated Comparison`, `Duplicates`, `Exceptions`, `Data Issues` (sheets with no rows keep their header row). Run ' +
      '`UI-12-reference-aggregated` (only the Reference side aggregated) also has all six. Run `AG-01` (Comparison side ' +
      'aggregated) has five: no `Annotated Comparison`. The Exceptions and Data Issues sheets of run `EX-08` hold its ' +
      'exception and its three data issues.',
    notes: MAIN_RUN('EX-04'),
  },
  {
    id: 'EX-05',
    title: 'Values and types',
    kind: 'export',
    runs: [{ name: 'EX-05', setup: mainXlsxSetup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'Cells hold original values with original types: number cells as numbers with their number format (`Main`: ' +
      '`#,##0.00`, `0.00%`), text as text (`Main` T1004 Reference `Notional Amt` stays the text `2500000`), date cells as ' +
      'dates formatted `dd/mm/yyyy`, booleans as booleans (TX-05), Excel error values as the text of the code (BL-06 ' +
      '`#N/A`, `#REF!`); Match and All Match as booleans, except `Only in Comparison.xlsx`, which is text; aggregated results ' +
      'as numbers (AG-01).',
    notes:
      `${MAIN_RUN('EX-05')} Not asserted (unruled): the number format of an aggregated result, and how a date cell with a ` +
      'time part is exported (DT-05 is not used).',
  },
  {
    id: 'EX-06',
    title: 'Formatting',
    kind: 'export',
    runs: [{ name: 'EX-06', setup: mainXlsxSetup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'Results sheet of run `EX-06` (the `Main` Setup): the 6 FALSE Match cells and the 5 FALSE All Match cells are ' +
      'filled light red `#FFC7CE`; the `Only in Comparison.xlsx` Key Status and All Match cells of `T1011|FX-LDN` and ' +
      '`T1015|IR-NYC` light amber `#FFEB9C`. Annotated Comparison: the 6 FALSE Match cells light red. On every sheet the ' +
      'header row is bold, frozen and has a filter.',
    notes:
      `${MAIN_RUN('EX-06')} Ruling (for owner confirmation): §9.4 asks only for light red FALSE cells on the Annotated ` +
      'Comparison sheet, so whether its `Only in Comparison.xlsx` Key Status cells are amber is not asserted.',
  },
  {
    id: 'EX-07',
    title: 'Results sheet against the screen',
    kind: 'export',
    runs: [{ name: 'EX-07', setup: mainXlsxSetup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'For every scenario run that produces a results grid, the exported Results sheet has the same rows, in the same ' +
      'order, the same columns and the same values as that run\'s on-screen grid; where the run\'s expectation is `full`, ' +
      'or its `sameResultsAs` chain ends at a `full` expectation, both also equal that expected `grid`.',
    notes:
      `${MAIN_RUN('EX-07')} The referenced scenarios are those listed in \`expected/EX-07.json\`: every scenario, other than ` +
      'RS-08 and EX-07, with a run whose expectation is `full`, `sameResultsAs` (any target) or `summary`, enforced by ' +
      '`npm run check:test-data`. Runs with only a summary expectation (or a chain ending at one) are checked against the ' +
      'screen only.',
  },
  {
    id: 'EX-08',
    title: 'Annotated Comparison',
    kind: 'export',
    sheets: { comparison: [ex08Comparison], reference: [ex08Reference] },
    runs: [{ name: 'EX-08', setup: ex08Setup() }],
    outcome:
      'The Annotated Comparison sheet of run `EX-08` has the header row `Key`, `Key Status`, `Duplicate Note`, `Trade ID`, ' +
      '`Book`, `Notional`, `Notional_Reference.xlsx (2)`, `Notional_Match`, `Notional_Reference.xlsx`, `Counterparty`, ' +
      '`Counterparty_Reference.xlsx`, `Counterparty_Match`, `Currency`: the sheet already has `Notional_Reference.xlsx`, ' +
      'so the inserted header (named after the Reference side label, F26) gets ` (2)`. Every source row is included in ' +
      'source row order: rows 2, 3, 5 `Found` (E0802 `Notional_Reference.xlsx (2)` 2500000, `Notional_Match` FALSE, ' +
      'while the existing `Notional_Reference.xlsx` keeps 2400000; E0803 `Counterparty` `#N/A`, `Counterparty_Match` ' +
      'FALSE), row 4 (empty, skipped) with blank added columns, row 6 `Only in Comparison.xlsx` with blank ' +
      '`_Reference.xlsx` and `_Match` cells. Engine results: 3 keys `Found`, 1 `Only in ' +
      'Comparison` (`E0804|CR-LDN`), 1 `Only in Reference` (`E0805|`, a partly blank key); mismatches Notional 1, ' +
      'Counterparty 1; All Match FALSE 2; data issues: 2 `Excel error value`, 1 `Partly blank key`.',
    notes:
      'Rulings (for owner confirmation): (1) the Annotated Comparison `Key` is the displayed key of that row (§6.2 "the ' +
      'row being shown"), as for the Duplicates sheet; (2) the sheet keeps the source row numbers: sheet row n holds ' +
      'source row n (header row 1), so a skipped empty row stays in place with every cell blank; (3) a ' +
      '`Duplicate (not used)` or `Duplicate (excluded)` row\'s `Duplicate Note`, `<Column>_<Reference side label>` and ' +
      '`<Column>_Match` cells are not asserted (SPEC leaves them open); (4) the row used for a key (`Found` or ' +
      '`Only in Comparison`) carries the grid\'s Duplicate Note for that key, even when the note is about the other side ' +
      '(the Annotated Comparison of run `DU-06`, asserted in `expected/EX-08.json`: row 6 `T8603`, a key that repeats only ' +
      'in Reference, has the Duplicate Note `Reference.xlsx: first of 2 rows used`). Trade IDs are 5 characters and Books 6 on every ' +
      'row, so no Key Pair is padded. The sheet also gives RS-06 a run with an exception and data issues of two types ' +
      'on both sides.',
  },
  {
    id: 'EX-09',
    title: 'Duplicates sheet',
    kind: 'export',
    runs: [{ name: 'EX-09', setup: runSetup(duScenarios, 'DU-12') }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'The Duplicates sheet of run `EX-09` (the DU-12 Setup) has the columns `Side`, `Source Row`, `Key`, `Key Status`, ' +
      '`Handling Applied`, `Differing Columns`, then the §6.7 layout `Trade ID`, `Notional / Notional Amt`, `Quantity`, ' +
      '`Counterparty`, `Book`, `Trader`, `Region`, `Status`, and 7 rows: `T9201` Comparison rows 2, 3 and Reference rows ' +
      '2, 3 (Differing Columns `Notional / Notional Amt, Trader, Status`), then `T9203` Comparison rows 5, 6 and Reference ' +
      'row 5 (Differing Columns blank); every row `Duplicate (excluded)`, `Excluded`, with original values.',
    notes:
      'Rulings (for owner confirmation): (1) `Differing Columns` lists the differing column headers of the key in layout ' +
      'order, joined with `, ` (as the Same line of §6.7), on every row of the key, and is blank when nothing differs; ' +
      '(2) the Duplicates sheet shows every layout column in full (it does not collapse the same columns); (3) the `Key` ' +
      'column is the displayed key of that row (§6.2 "the row being shown"); (4) the single Reference row of `T9203` is ' +
      'included, because it is a row of a duplicate key ("every row of every duplicate key, from both sides"), and its ' +
      '`Handling Applied` is `Excluded`: an excluded key is excluded on every row, including the side where it does not ' +
      'repeat (C6 records handling only per repeating side); (5) rows ' +
      'are ordered by key (C19) and, within a key, Comparison rows then Reference rows in source order (as the Duplicate ' +
      'Review stack); tests compare rows order-insensitively.',
  },
  {
    id: 'EX-10',
    title: 'Network',
    kind: 'export',
    runs: [{ name: 'EX-10', setup: mainXlsxSetup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'From page load through choosing the folder, run `EX-10` (the `Main` Setup), the results screens and **Export to ' +
      'Excel**, the browser makes no request other than for the app\'s own files on its own origin: no CDN, font host, ' +
      'analytics or other host. The source files are unchanged (IN-23).',
    notes: MAIN_RUN('EX-10'),
  },
  {
    id: 'EX-11',
    title: 'Export in read-only folder mode (WebKit)',
    kind: 'export',
    runs: [{ name: 'EX-11', setup: mainXlsxSetup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'In WebKit (read-only folder mode), **Export to Excel** after run `EX-11` (the `Main` Setup) saves the workbook as a ' +
      'download named `Comparison_vs_Reference_YYYYMMDD_HHMM.xlsx`, the same name as live folder mode, with the same ' +
      'sheets and the same cells (values, types, number formats and fills) as the live folder mode export of the same run ' +
      'at the same clock time.',
    notes: `${MAIN_RUN('EX-11')} ${CLOCK} The workbooks are compared cell by cell, not byte by byte.`,
  },
];
