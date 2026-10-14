/**
 * Setup screen scenarios UI-01 to UI-25 (SPEC §13, Setup screen; SPEC §3, §4.1 to §4.9, §6.4, §6.5).
 *
 * Every scenario is kind `ui`: Phase 3's end-to-end tests check it in Chromium (live folder mode) and WebKit
 * (read-only folder mode) unless it names one folder mode. Its expected file holds structured assertions
 * (messages, folder listings, sheet lists, validation failures, live key check lines, behaviours) plus results
 * of runs where a run is worth checking (`summary` or `sameResultsAs`).
 *
 * Most runs reuse the realistic `Main` sheet (IN-02) or the sheets of other scenarios. New data:
 * - sheet `UI-05` in `Comparison.xlsx` / `Reference.xlsx` (header matching rule);
 * - `Large Comparison.xlsx` / `Large Reference.xlsx` (UI-19, about 1,200 rows per side, built by a loop from a
 *   documented pattern; the expected summary is reasoned by hand from the pattern);
 * - `UI-17 Comparison edited.csv` (the content `Comparison.csv` has after the UI-17 edit);
 * - `Soci\u00e9t\u00e9.xlsx` (UI-25; its Setup names it in NFD).
 *
 * Expected results are in `test-data/expected/UI-*.json`, worked out by hand.
 */
import type { CellValue, FileSpec, Scenario, SheetData } from '../model';
import type { SetupFile } from '../setup-schema';
import { mainComparisonCsvRows, mainCsvSetup, mainXlsxSetup } from './main';

// ---------------------------------------------------------------- helpers

/** A number cell in General format (Excel shows its shortest form). */
const n = (value: number): CellValue => ({ number: value });
/** A date cell, format `dd/mm/yyyy`. */
const d = (iso: string): CellValue => ({ date: iso });

type Aggregation = SetupFile['comparison']['aggregation'];
type Handling = SetupFile['comparison']['duplicateHandling'];
type Fn = SetupFile['comparePairs'][number]['function'];

interface Side {
  file: string;
  sheet: string;
  aggregation?: Aggregation;
  duplicateHandling?: Handling;
}
/** [Comparison header, Reference header]; null = an unfilled cell. */
type Pair = [string | null, string | null];
/** [Comparison header, Reference header, aggregation function]. */
type ComparePair = [string | null, string | null, Fn?];

/** A Setup; SPEC §13 defaults (no aggregation, Exclude, Threshold 0, Ignore sign off) unless given. */
function setup(
  comparison: Side,
  reference: Side,
  keys: Pair[],
  compares: ComparePair[],
  settings: { threshold?: number; ignoreSign?: boolean } = {},
): SetupFile {
  const side = (s: Side): SetupFile['comparison'] => ({
    file: s.file,
    sheet: s.sheet,
    aggregation: s.aggregation ?? 'None',
    duplicateHandling: s.duplicateHandling ?? 'Exclude',
  });
  return {
    format: 'pramaan-setup',
    formatVersion: 1,
    comparison: side(comparison),
    reference: side(reference),
    keyPairs: keys.map(([c, r]) => ({ comparison: c, reference: r })),
    comparePairs: compares.map(([c, r, fn]) => ({ comparison: c, reference: r, function: fn ?? null })),
    threshold: settings.threshold ?? 0,
    ignoreSign: settings.ignoreSign ?? false,
  };
}

const MAIN_C: Side = { file: 'Comparison.xlsx', sheet: 'Main' };
const MAIN_R: Side = { file: 'Reference.xlsx', sheet: 'Main' };
const MAIN_KEYS: Pair[] = [
  ['Trade ID', 'Trade ID'],
  ['Book', 'Book'],
];
const MAIN_COMPARES: ComparePair[] = [
  ['Notional', 'Notional Amt'],
  ['Trade Date', 'Trade Date'],
  ['Counterparty', 'Counterparty'],
  ['Rate', 'Rate'],
];
/** Main's Compare Pairs with functions that pass validation on an aggregated side (Count on the date and text columns). */
const MAIN_COMPARES_AGGREGATED: ComparePair[] = [
  ['Notional', 'Notional Amt', 'Sum'],
  ['Trade Date', 'Trade Date', 'Count'],
  ['Counterparty', 'Counterparty', 'Count'],
  ['Rate', 'Rate', 'Avg'],
];

const csv = (path: string, rows: string[][]): FileSpec => ({
  kind: 'csv',
  path,
  rows,
  delimiter: ',',
  encoding: 'utf-8',
  lineEnding: '\r\n',
  trailingLineEnding: true,
});

// ---------------------------------------------------------------- UI-05: header matching rule

// The Reference headers differ from the Comparison headers only by case, a trailing space and a non-breaking space,
// so the header matching rule pairs them. `Book` has no Reference match (`Desk` is a different name).
const ui05Comparison: SheetData = {
  name: 'UI-05',
  rows: [
    ['Trade ID', 'notional', 'Trade Date', 'Book'],
    ['U0501', n(1000000), d('2027-04-01'), 'FX-LDN'],
    ['U0502', n(2500000), d('2027-04-02'), 'IR-LDN'],
    ['U0503', n(750000), d('2027-04-05'), 'EQ-HKG'],
  ],
};
const ui05Reference: SheetData = {
  name: 'UI-05',
  rows: [
    ['TRADE ID', 'Notional ', 'Trade\u00a0Date', 'Desk'],
    ['U0501', n(1000000), d('2027-04-01'), 'Rates'],
    ['U0502', n(2500000), d('2027-04-02'), 'Rates'],
    ['U0503', n(750000), d('2027-04-05'), 'Equities'],
  ],
};

// ---------------------------------------------------------------- UI-10: Swap

// Every pair header differs between the sides, so a Swap that forgets any header shows. Comparison U1002 repeats
// (4 rows → 3 groups when aggregated).
const ui10Comparison: SheetData = {
  name: 'UI-10a',
  rows: [
    ['Trade ID', 'Book', 'Notional', 'Counterparty'],
    ['U1001', 'FX-LDN', n(1000000), 'Barclays'],
    ['U1002', 'IR-LDN', n(500000), 'HSBC'],
    ['U1002', 'IR-LDN', n(250000), 'HSBC'],
    ['U1003', 'EQ-HKG', n(750000), 'UBS'],
  ],
};
const ui10Reference: SheetData = {
  name: 'UI-10b',
  rows: [
    ['TradeRef', 'Portfolio', 'Notional Amt', 'Cpty Name'],
    ['U1001', 'FX-LDN', n(1000000), 'Barclays'],
    ['U1002', 'IR-LDN', n(750000), 'HSBC'],
    ['U1003', 'EQ-HKG', n(750000), 'UBS'],
  ],
};

// ---------------------------------------------------------------- UI-17: the edited Comparison.csv

// The records of Comparison.csv with one value changed: T1005 Notional `3,000,000.00` -> `3,000,500.00`, which now
// equals the Reference value 3,000,500.00 (Main's T1005 mismatch is corrected).
function ui17EditedRows(): string[][] {
  const rows = mainComparisonCsvRows();
  const t1005 = rows.find((r) => r[0] === 'T1005');
  if (!t1005 || t1005[2] !== '3,000,000.00') throw new Error('UI-17: Comparison.csv no longer holds T1005 Notional 3,000,000.00');
  t1005[2] = '3,000,500.00';
  return rows;
}

// ---------------------------------------------------------------- UI-19: the large dataset

/**
 * Pattern (key number i):
 * - Trade ID `T` + i as 5 digits (`T00001`); every Trade ID is 6 characters, so no key is padded.
 * - Book `LARGE_BOOKS[i % 5]`; Counterparty `LARGE_COUNTERPARTIES[i % 4]`; Notional the General number 1000 × i.
 * - `Large Comparison.xlsx`, sheet `Trades`: i = 1 … 1,204 (rows 2 … 1,205).
 * - `Large Reference.xlsx`, sheet `Trades`: i = 7 … 1,204 (rows 2 … 1,199), the same values except: Notional is
 *   1000 × i + 1 when i is a multiple of 100, and Counterparty is `Nomura` (never used in the Comparison file) when i
 *   is a multiple of 150.
 */
const LARGE_BOOKS = ['FX-LDN', 'IR-LDN', 'IR-NYC', 'CR-LDN', 'EQ-HKG'];
const LARGE_COUNTERPARTIES = ['Barclays', 'HSBC', 'UBS', 'Citibank'];
const LARGE_HEADERS = ['Trade ID', 'Book', 'Notional', 'Counterparty'];
const largeId = (i: number): string => `T${String(i).padStart(5, '0')}`;

function largeRows(side: 'comparison' | 'reference'): CellValue[][] {
  const rows: CellValue[][] = [LARGE_HEADERS];
  const first = side === 'comparison' ? 1 : 7;
  for (let i = first; i <= 1204; i++) {
    const notional = side === 'reference' && i % 100 === 0 ? 1000 * i + 1 : 1000 * i;
    const counterparty = side === 'reference' && i % 150 === 0 ? 'Nomura' : LARGE_COUNTERPARTIES[i % 4]!;
    rows.push([largeId(i), LARGE_BOOKS[i % 5]!, n(notional), counterparty]);
  }
  return rows;
}

const LARGE_C: Side = { file: 'Large Comparison.xlsx', sheet: 'Trades' };
const LARGE_R: Side = { file: 'Large Reference.xlsx', sheet: 'Trades' };
const LARGE_COMPARES: ComparePair[] = [
  ['Notional', 'Notional'],
  ['Counterparty', 'Counterparty'],
];

// ---------------------------------------------------------------- UI-25: Unicode normalisation

// On disk everything is NFC (precomposed U+00E9). The Setup names the file and both sheets in NFD (`e` + U+0301).
const SOCIETE_NFC = 'Soci\u00e9t\u00e9.xlsx';
const SOCIETE_NFD = 'Socie\u0301te\u0301.xlsx';
const OPERATIONS_NFC = 'Op\u00e9rations';
const OPERATIONS_NFD = 'Ope\u0301rations';
const REFERENCE_SHEET_NFC = 'R\u00e9f\u00e9rence';
const REFERENCE_SHEET_NFD = 'Re\u0301fe\u0301rence';
const societeRows = (): CellValue[][] => [
  ['Trade ID', 'Counterparty', 'Notional'],
  ['U2501', 'Soci\u00e9t\u00e9 G\u00e9n\u00e9rale', n(500000)],
  ['U2502', 'Cr\u00e9dit Agricole', n(250000)],
  ['U2503', 'BNP Paribas', n(1000000)],
];

// ---------------------------------------------------------------- shared notes

const MAIN_RUN = (id: string): string => `Run \`${id}\` reuses the \`Main\` Setup, because every scenario needs a run.`;
const TEMP_COPY =
  'Steps that add, edit or replace files work on a temporary copy of `test-data/` (an Origin Private File System folder in ' +
  'Chromium; the file list given to the `webkitdirectory` input in WebKit), never on `test-data/` itself.';
const MUST_MENTION =
  'Each `mustMention` string must appear in the failure\'s message, compared case-insensitively; it is the minimum content ' +
  '(the table or sheet, the row, and the header or a word naming the problem), not the whole wording, which SPEC does not quote.';

// ---------------------------------------------------------------- scenarios

export const uiScenarios: Scenario[] = [
  {
    id: 'UI-01',
    title: 'Browser with neither `showDirectoryPicker` nor folder input',
    kind: 'ui',
    runs: [{ name: 'UI-01', setup: mainXlsxSetup() }],
    outcome:
      'With `showDirectoryPicker` absent and the `webkitdirectory` folder input unsupported, the app shows ' +
      '`Pramaan needs a current version of Chrome, Edge or Safari.` and offers no way to choose a folder.',
    notes: `${MAIN_RUN('UI-01')} The e2e test simulates the browser with an init script (see the behaviour assertion).`,
  },
  {
    id: 'UI-02',
    title: 'Choose folder; add a file; Rescan',
    kind: 'ui',
    runs: [{ name: 'UI-02', setup: mainXlsxSetup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx', 'Large Reference.xlsx'],
    outcome:
      'Choosing the folder lists every supported top-level file with its sheets (e.g. `Comparison.xlsx` with the sheets in ' +
      '`expected/IN-01.json`) and the Saved setups (`Main.pramaan.json`). `Large Reference.xlsx` is held back at first and ' +
      'added to the folder after the scan; after **Rescan** (live folder mode) or **Choose folder again** (read-only folder ' +
      'mode) it is listed with its sheet `Trades`.',
    notes: `${MAIN_RUN('UI-02')} ${TEMP_COPY}`,
  },
  {
    id: 'UI-03',
    title: 'Sheet dropdowns',
    kind: 'ui',
    runs: [{ name: 'UI-03', setup: mainXlsxSetup() }],
    uses: ['Comparison.xlsx', 'Dates 1904.xlsx', 'Comparison.csv', SOCIETE_NFC, 'Large Comparison.xlsx'],
    outcome:
      'Each sheet dropdown lists exactly the sheets of the file selected on its side, in workbook order: `Comparison.xlsx` ' +
      'the list in `expected/IN-01.json`; `Dates 1904.xlsx` only `IN-15`; `Comparison.csv` only `Comparison`; ' +
      '`Soci\u00e9t\u00e9.xlsx` `Op\u00e9rations`, `R\u00e9f\u00e9rence`; `Large Comparison.xlsx` only `Trades`. Changing the file changes the list.',
    notes: MAIN_RUN('UI-03'),
  },
  {
    id: 'UI-04',
    title: 'CSV selected',
    kind: 'ui',
    runs: [{ name: 'UI-04', setup: mainCsvSetup() }],
    uses: ['Comparison.csv', 'Reference.csv', 'Semicolon.csv', 'Windows-1252.csv'],
    outcome:
      'Selecting `Comparison.csv` shows a preview of its first records split into 7 columns, values as raw text ' +
      '(`1,250,000.00`, `01/03/2027`, `4.25%`): the header record and T1001 to T1004 are shown, T1006 and later are not. ' +
      '`Semicolon.csv` previews all 4 records in 4 columns (`1,250,000.00` in one cell); `Windows-1252.csv` previews ' +
      '`Soci\u00e9t\u00e9 G\u00e9n\u00e9rale` decoded. Run `UI-04` gives the same results as run `Main-csv` (IN-03).',
    notes:
      'Whether "first 5 rows" counts the header record (file records 1-5) or means 5 data records is unruled, so the record ' +
      'that differs between the readings (record 6, T1005) is not asserted (C17).',
  },
  {
    id: 'UI-05',
    title: 'Matching headers (`Notional ` and `notional`)',
    kind: 'ui',
    sheets: { comparison: [ui05Comparison], reference: [ui05Reference] },
    runs: [
      {
        name: 'UI-05',
        setup: setup({ file: 'Comparison.xlsx', sheet: 'UI-05' }, { file: 'Reference.xlsx', sheet: 'UI-05' }, [['Trade ID', 'TRADE ID']], [
          ['notional', 'Notional '],
          ['Trade Date', 'Trade\u00a0Date'],
        ]),
      },
    ],
    outcome:
      'Picking Comparison `Trade ID` auto-fills Reference `TRADE ID` (case); `notional` auto-fills `Notional ` (trailing ' +
      'space, case); `Trade Date` auto-fills `Trade` + non-breaking space + `Date`. Picking `Book` leaves the Reference ' +
      'header empty (no matching header; `Desk` is not matched). The resulting Setup equals run `UI-05`, which runs with ' +
      '3 keys `Found`, every Match TRUE.',
    notes:
      'The header variants sit on the Reference side, so the Comparison headers (which name the result columns) are plain. ' +
      'The tab case is not used: whether a trailing tab is trimmed depends on whether tabs become spaces before trimming.',
  },
  {
    id: 'UI-06',
    title: 'Headers with different names',
    kind: 'ui',
    runs: [{ name: 'UI-06', setup: mainXlsxSetup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'In the `Main` sheets, picking Comparison `Notional` leaves the Reference header empty (the Reference sheet has ' +
      '`Notional Amt`, which the header matching rule does not match); the user picks `Notional Amt` by hand. The Setup then ' +
      'equals run `UI-06` (the `Main` Setup) and gives the same results as run `Main`.',
  },
  {
    id: 'UI-07',
    title: 'Add, remove and reorder pairs',
    kind: 'ui',
    runs: [
      {
        name: 'UI-07',
        setup: setup(
          MAIN_C,
          MAIN_R,
          [
            ['Book', 'Book'],
            ['Trade ID', 'Trade ID'],
          ],
          [
            ['Rate', 'Rate'],
            ['Counterparty', 'Counterparty'],
            ['Trade Date', 'Trade Date'],
            ['Currency', 'Currency'],
          ],
        ),
      },
    ],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'From the `Main` Setup: move Key Pair `Book` above `Trade ID`, remove Compare Pair `Notional`, add Compare Pair ' +
      '`Currency`, and move `Rate` to the top (Compare Pairs `Rate`, `Counterparty`, `Trade Date`, `Currency`). The Setup ' +
      'equals run `UI-07`. Key parts follow the Key Pairs order: displayed keys read `FX-LDN|T1001`; Only in Comparison ' +
      '`FX-LDN|T1011`, `IR-NYC|T1015`; Only in Reference `IR-LDN|T1015`, `FX-LDN|T1021`. Result columns follow the new ' +
      'Compare Pairs order. 18 `Found`; mismatches Rate 2, Counterparty 1, Trade Date 1, Currency 0; All Match FALSE for ' +
      '4 keys (T1005 now matches: its only difference was Notional).',
  },
  {
    id: 'UI-08',
    title: 'Every validation failure in Section 4.8',
    kind: 'ui',
    runs: [
      {
        name: 'UI-08',
        setup: setup(
          MAIN_C,
          MAIN_R,
          [
            ['Trade ID', 'Trade ID'],
            ['Book', 'Book'],
            [null, 'Currency'],
            ['Trade ID', 'Trade Date'],
          ],
          [
            ['Notional', 'Notional Amt'],
            ['Counterparty', 'Book'],
            ['Rate', 'Rate'],
          ],
          { threshold: -1 },
        ),
      },
      {
        name: 'UI-08-files',
        setup: setup({ file: 'Corrupt.xlsx', sheet: 'Main' }, { file: 'Dates 1904.xlsx', sheet: 'Main' }, MAIN_KEYS, MAIN_COMPARES),
        allowMissing: true,
      },
      { name: 'UI-08-no-pairs', setup: setup(MAIN_C, MAIN_R, [], []) },
      {
        name: 'UI-08-aggregation',
        setup: setup({ ...MAIN_C, aggregation: 'Aggregate by key' }, MAIN_R, MAIN_KEYS, [
          ['Notional', 'Notional Amt', 'Sum'],
          ['Trade Date', 'Trade Date', 'Count'],
          ['Counterparty', 'Counterparty', 'Count'],
          ['Rate', 'Rate', null],
        ]),
      },
    ],
    uses: ['Comparison.xlsx', 'Reference.xlsx', 'Corrupt.xlsx', 'Dates 1904.xlsx'],
    outcome:
      'Every §4.8 failure is covered, each message naming the table or sheet, the row and the problem; a run with several ' +
      'failures shows them all at once and does not run. Run `UI-08` has 4 at once: Key Pairs row 3 has no Comparison ' +
      'header; Key Pairs row 4 uses `Trade ID` again on the Comparison side; Compare Pairs row 2 uses Reference `Book`, ' +
      'which Key Pairs row 2 also uses; Threshold is -1. Run `UI-08-files` (the state after `Comparison.xlsx` is ' +
      'replaced by the bytes of `Corrupt.xlsx` and `Reference.xlsx` by those of `Dates 1904.xlsx`): the Comparison file ' +
      'cannot be read and the Reference sheet `Main` does not exist. Run `UI-08-no-pairs`: no Key Pair and no Compare ' +
      'Pair. Run `UI-08-aggregation`: Comparison aggregated and Compare Pair 4 (`Rate`) has no aggregation function.\n\n' +
      '| ValidationProblem | Covered by |\n|---|---|\n' +
      '| `file-unreadable` | UI-08 run `UI-08-files` |\n' +
      '| `sheet-missing` | UI-08 run `UI-08-files`; UI-18 run `UI-18-sheet` |\n' +
      '| `row1-empty` | IN-19 run `IN-19` |\n' +
      '| `row1-merged` | IN-20 run `IN-20` |\n' +
      '| `pair-missing-header` | UI-08 run `UI-08` |\n' +
      '| `header-not-found` | UI-18 run `UI-18-header` |\n' +
      '| `header-ambiguous` | IN-21 run `IN-21` |\n' +
      '| `no-key-pair` | UI-08 run `UI-08-no-pairs` |\n' +
      '| `no-compare-pair` | UI-08 run `UI-08-no-pairs` |\n' +
      '| `header-repeated-in-table` | UI-08 run `UI-08` |\n' +
      '| `header-in-both-tables` | UI-08 run `UI-08` |\n' +
      '| `threshold-invalid` | UI-08 run `UI-08` (-1; the non-numeric case in a behaviour assertion) |\n' +
      '| `aggregation-function-missing` | UI-08 run `UI-08-aggregation` |\n' +
      '| `aggregation-needs-numbers` | AG-12 run `AG-12` |',
    notes:
      'Rulings (for owner confirmation): (1) `header-repeated-in-table` is reported once per repeated header and side, on ' +
      'the later row that uses the header again (Key Pairs row 4, not row 1). (2) `header-in-both-tables` is reported once, ' +
      'on the Compare Pairs row (Compare Pairs row 2), and the message also names the Key Pairs table. (3) Extending the ' +
      'header-row ruling (IN-19, IN-20): when a side\'s file cannot be read or its sheet is missing, only that failure is ' +
      'reported for the side, not its pair headers as not found. (4) Sheet-level and Settings failures, `no-key-pair` and ' +
      '`no-compare-pair` carry no `row`. (5) The failures are listed in table order (sheets, Key Pairs, Compare Pairs, ' +
      'Settings) for readability; tests compare them order-insensitively. (6) Load setup restores an empty aggregation ' +
      'function as empty; the Sum default applies when the user enables the column (§4.5), not when a Setup is loaded. ' +
      '(7) An empty Threshold field is not a number of 0 or more, so it fails as `threshold-invalid` like a negative or ' +
      'non-numeric value (it is not read as the default 0). ' +
      `${MUST_MENTION} ` +
      '`header-not-found` is not in run `UI-08`: in the UI a header that is not in row 1 cannot be chosen, and Load setup ' +
      'leaves it empty (§4.9), so it arises only when the sheet changes before Run (UI-18). Run `UI-08-files` is marked ' +
      '`allowMissing`; it is the state after the file replacement under the replacements\' own names (`Corrupt.xlsx` and ' +
      '`Protected.xlsx` cannot be selected in the UI). A Setup file cannot hold a non-numeric Threshold (it is a number), ' +
      'so the non-numeric case is a behaviour assertion.',
  },
  {
    id: 'UI-09',
    title: 'Same file and sheet on both sides',
    kind: 'ui',
    runs: [
      {
        name: 'UI-09',
        setup: setup(MAIN_C, MAIN_C, MAIN_KEYS, [
          ['Notional', 'Notional'],
          ['Trade Date', 'Trade Date'],
          ['Counterparty', 'Counterparty'],
          ['Rate', 'Rate'],
        ]),
      },
    ],
    uses: ['Comparison.xlsx'],
    outcome:
      'With `Comparison.xlsx` sheet `Main` on both sides a warning is shown, Run is allowed and runs: 20 keys `Found`, ' +
      'every Match TRUE, no duplicates, no data issues.',
    notes: 'SPEC quotes no warning text, so the warning is a behaviour assertion.',
  },
  {
    id: 'UI-10',
    title: 'Swap',
    kind: 'ui',
    sheets: { comparison: [ui10Comparison], reference: [ui10Reference] },
    runs: [
      {
        name: 'UI-10',
        setup: setup(
          { file: 'Comparison.xlsx', sheet: 'UI-10a', aggregation: 'Aggregate by key', duplicateHandling: 'First occurrence' },
          { file: 'Reference.xlsx', sheet: 'UI-10b', aggregation: 'None', duplicateHandling: 'Last occurrence' },
          [
            ['Trade ID', 'TradeRef'],
            ['Book', 'Portfolio'],
          ],
          [
            ['Notional', 'Notional Amt', 'Sum'],
            ['Counterparty', 'Cpty Name', 'Count'],
          ],
          { threshold: 0.01, ignoreSign: true },
        ),
      },
      {
        name: 'UI-10-swapped',
        setup: setup(
          { file: 'Reference.xlsx', sheet: 'UI-10b', aggregation: 'None', duplicateHandling: 'Last occurrence' },
          { file: 'Comparison.xlsx', sheet: 'UI-10a', aggregation: 'Aggregate by key', duplicateHandling: 'First occurrence' },
          [
            ['TradeRef', 'Trade ID'],
            ['Portfolio', 'Book'],
          ],
          [
            ['Notional Amt', 'Notional', 'Sum'],
            ['Cpty Name', 'Counterparty', 'Count'],
          ],
          { threshold: 0.01, ignoreSign: true },
        ),
      },
    ],
    outcome:
      'Loading Setup `UI-10` and clicking **Swap** gives exactly the Setup of run `UI-10-swapped`: files and sheets exchanged ' +
      '(Comparison `Reference.xlsx`/`UI-10b`, Reference `Comparison.xlsx`/`UI-10a`), both headers of every Key Pair ' +
      '(`TradeRef` = `Trade ID`, `Portfolio` = `Book`) and every Compare Pair (`Notional Amt` = `Notional`, `Cpty Name` = ' +
      '`Counterparty`) exchanged, aggregation exchanged (Reference now *Aggregate by key*), duplicate handling exchanged ' +
      '(Comparison Last occurrence, Reference First occurrence); the aggregation functions (Sum, Count), Threshold 0.01 and ' +
      'Ignore sign on unchanged. The live key check keeps the line `Comparison.xlsx: 4 rows → 3 groups after ' +
      'aggregation`, now for the Reference side: the side label follows the file (F26). Swap again restores Setup `UI-10`.',
    notes:
      'Every per-side element differs between the two sides (file, sheet, the two headers of every Key Pair and Compare Pair, ' +
      'aggregation, duplicate handling) and every shared setting is non-default, so a missing or wrong exchange shows. ' +
      'The two sheets share no header name, so auto-fill plays no part. The Comparison duplicate ' +
      'handling (First occurrence) is kept while the side is aggregated (disabled, §4.6) and is exchanged like any other ' +
      'per-side setting. Comparison `UI-10a`: U1001, U1002 (rows 3 and 4), U1003 → 4 rows, 3 groups; Reference `UI-10b`: ' +
      '3 rows, keys unique.',
  },
  {
    id: 'UI-11',
    title: 'Live key check',
    kind: 'ui',
    runs: [
      { name: 'UI-11', setup: mainXlsxSetup() },
      { name: 'UI-11-sheet', setup: setup({ file: 'Comparison.xlsx', sheet: 'IN-17' }, MAIN_R, MAIN_KEYS, [['Notional', 'Notional Amt']]) },
      { name: 'UI-11-files', setup: setup(MAIN_C, LARGE_R, MAIN_KEYS, LARGE_COMPARES) },
      { name: 'UI-11-book-key', setup: setup(MAIN_C, MAIN_R, [['Book', 'Book']], MAIN_COMPARES) },
      {
        name: 'UI-11-aggregated',
        setup: setup(
          { ...MAIN_C, duplicateHandling: 'First occurrence' },
          { ...MAIN_R, aggregation: 'Aggregate by key' },
          [['Book', 'Book']],
          MAIN_COMPARES_AGGREGATED,
        ),
      },
    ],
    uses: ['Comparison.xlsx', 'Reference.xlsx', 'Large Reference.xlsx'],
    outcome:
      'Each §6.4 status line appears: unique `✓ Key is unique in both files (20 and 20 rows)` (run `UI-11`); duplicates ' +
      '`⚠ 2 keys repeat in Comparison.xlsx (5 rows). Handling: Exclude.` (DU-09), `⚠ 3 keys repeat in Comparison.xlsx (6 rows). ' +
      'Handling: First occurrence.` and `⚠ 2 keys repeat in Reference.xlsx (4 rows). Handling: Exclude.` (DU-10), with ' +
      '**[Review]** and **[Aggregate this side]**; aggregated `Comparison.xlsx: 7 rows → 4 groups after aggregation` ' +
      '(DU-09-aggregated) and `Reference.xlsx: 20 rows → 5 groups after aggregation` (run `UI-11-aggregated`); long numeric IDs ' +
      '`⚠ Trade ID holds numbers longer than 15 digits. Excel may already have changed their last digits.` (KY-11). The line ' +
      'refreshes on every change §6.4 lists: sheet (`UI-11-sheet`: `(4 and 20 rows)`), file (`UI-11-files`: `(20 and 1,198 ' +
      'rows)`), Key Pairs (`UI-11-book-key`: Book only, 5 keys repeat on each side, 20 rows), duplicate handling and ' +
      'aggregation (`UI-11-aggregated`).',
    notes:
      'Ruling: the unique line gives the Comparison count first, then the Reference count (SPEC\'s example `(1,204 and 1,198 ' +
      'rows)` is the UI-19 Comparison and Reference counts); runs `UI-11-sheet` and `UI-11-files` have different counts on ' +
      'the two sides, so the order is checked. Counts use a thousands separator (`1,198`), as SPEC\'s example. DU-09, DU-10 ' +
      'and the UI-11 runs repeat 2 or more keys on each side named, so every duplicate line is plural (C17; KY-02, KY-09, ' +
      'KY-13, AG-06 and DU-12 are not used). Book-only keys on `Main`: Comparison FX-LDN 5 rows, IR-LDN 3, IR-NYC 4, ' +
      'CR-LDN 4, EQ-HKG 4 (20); Reference FX-LDN 5, IR-LDN 4, IR-NYC 3, CR-LDN 4, EQ-HKG 4 (20). Run `UI-11-aggregated` ' +
      'is for the live key check only; its functions (Sum, Count, Count, Avg) keep it valid.',
  },
  {
    id: 'UI-12',
    title: 'Aggregation function column',
    kind: 'ui',
    runs: [
      {
        name: 'UI-12',
        setup: setup({ file: 'Comparison.xlsx', sheet: 'DU-09' }, { file: 'Reference.xlsx', sheet: 'DU-09' }, [['Trade ID', 'Trade ID']], [
          ['Notional', 'Notional'],
          ['Quantity', 'Quantity'],
        ]),
      },
      {
        name: 'UI-12-reference-aggregated',
        setup: setup(
          { file: 'Comparison.xlsx', sheet: 'DU-09' },
          { file: 'Reference.xlsx', sheet: 'DU-09', aggregation: 'Aggregate by key' },
          [['Trade ID', 'Trade ID']],
          [
            ['Notional', 'Notional', 'Sum'],
            ['Quantity', 'Quantity', 'Sum'],
          ],
        ),
      },
    ],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'With no side aggregated (run `UI-12`) the Aggregation function column is disabled. Setting either side to ' +
      '*Aggregate by key* enables it with `Sum` on every row (Comparison: the Setup of run `DU-09-aggregated`; Reference: ' +
      'run `UI-12-reference-aggregated`); it stays enabled while at least one side is aggregated and is disabled again ' +
      'when neither is. Run `UI-12-reference-aggregated`: Comparison duplicates `T8902` and `T8904` are excluded, ' +
      '`T8901` and `T8903` `Found` against the Reference groups, every Match TRUE.',
    notes:
      'Not asserted (unruled): whether a function chosen before the column is disabled is kept, or reset to Sum, when it is ' +
      'enabled again; the behaviour assertion never changes a function before toggling.',
  },
  {
    id: 'UI-13',
    title: 'Duplicate handling on an aggregated side',
    kind: 'ui',
    runs: [
      {
        name: 'UI-13',
        setup: setup(
          { file: 'Comparison.xlsx', sheet: 'DU-09', aggregation: 'Aggregate by key', duplicateHandling: 'First occurrence' },
          { file: 'Reference.xlsx', sheet: 'DU-09' },
          [['Trade ID', 'Trade ID']],
          [
            ['Notional', 'Notional', 'Sum'],
            ['Quantity', 'Quantity', 'Sum'],
          ],
        ),
      },
    ],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'The duplicate handling control of an aggregated side is disabled; the other side\'s stays enabled. Run `UI-13` ' +
      '(Comparison aggregated with duplicate handling First occurrence) gives the same results as run `DU-09-aggregated` ' +
      '(Exclude): a disabled setting has no effect.',
  },
  {
    id: 'UI-14',
    title: 'Save setup, then Load setup',
    kind: 'ui',
    runs: [
      {
        name: 'UI-14',
        setup: setup(
          { ...MAIN_C, duplicateHandling: 'Last occurrence' },
          { ...MAIN_R, aggregation: 'Aggregate by key', duplicateHandling: 'First occurrence' },
          [
            ['Book', 'Book'],
            ['Trade ID', 'Trade ID'],
          ],
          [
            ['Rate', 'Rate', 'Avg'],
            ['Notional', 'Notional Amt', 'Sum'],
            ['Counterparty', 'Counterparty', 'Count'],
            ['Trade Date', 'Trade Date', 'Count'],
          ],
          { threshold: 0.01, ignoreSign: true },
        ),
      },
    ],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'The Setup of run `UI-14` (every choice away from its default) is built on screen and saved as `UI-14 Saved`: the ' +
      'folder gets `UI-14 Saved.pramaan.json`, equal (as JSON) to `setups/UI-14.pramaan.json`. After a reload, the file is ' +
      'listed under Saved setups and Load setup restores every choice. Saving again under the same name asks before overwriting.',
    notes: TEMP_COPY,
  },
  {
    id: 'UI-15',
    title: 'Load setup after a header has been renamed',
    kind: 'ui',
    runs: [
      {
        name: 'UI-15 Renamed header',
        location: 'root',
        setup: setup(MAIN_C, MAIN_R, MAIN_KEYS, [['Notional', 'Notional Amount'], ...MAIN_COMPARES.slice(1)]),
      },
    ],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      '`UI-15 Renamed header.pramaan.json` is the `Main` Setup saved when the Reference notional column was called ' +
      '`Notional Amount`; it is now `Notional Amt`. Loading it restores everything else (files, sheets, both Key Pairs, ' +
      'Compare Pairs 2-4, settings) and Compare Pair 1 Comparison `Notional`; its Reference header is left empty, and a ' +
      'message lists `Notional Amount` as not restored.',
    notes:
      'The Setup sits at the `test-data/` root so the app lists it under Saved setups (C16). SPEC quotes no wording for the ' +
      'message, so it is a behaviour assertion. A Run straight after loading is not asserted as a validation result.',
  },
  {
    id: 'UI-16',
    title: 'Save setup with write access denied',
    kind: 'ui',
    runs: [{ name: 'UI-16', setup: mainXlsxSetup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx', 'Main.pramaan.json'],
    outcome:
      'In live folder mode with write access to the folder denied, Save setup of the loaded `Main` Setup as `UI-16 Saved` ' +
      'offers `UI-16 Saved.pramaan.json` as a browser download (equal as JSON to `Main.pramaan.json`); nothing is written ' +
      'to the folder and no source file changes.',
    notes: `${MAIN_RUN('UI-16')} ${TEMP_COPY}`,
  },
  {
    id: 'UI-17',
    title: 'File edited after the folder scan, then Run',
    kind: 'ui',
    files: [csv('UI-17 Comparison edited.csv', ui17EditedRows())],
    runs: [
      { name: 'UI-17', setup: mainCsvSetup() },
      {
        name: 'UI-17-edited',
        setup: { ...mainCsvSetup(), comparison: { ...mainCsvSetup().comparison, file: 'UI-17 Comparison edited.csv', sheet: 'UI-17 Comparison edited' } },
      },
    ],
    uses: ['Comparison.csv', 'Reference.csv'],
    outcome:
      'With Setup `UI-17` (the CSV copy of `Main`) chosen, `Comparison.csv` is replaced after the folder scan by the bytes ' +
      'of `UI-17 Comparison edited.csv` (T1005 Notional `3,000,000.00` → `3,000,500.00`). Run uses the new values: the ' +
      'results equal run `UI-17-edited`: T1005 now matches (Reference 3,000,500.00), so mismatches are Notional 1, ' +
      'Trade Date 1, Counterparty 1, Rate 2 and All Match is FALSE for 4 keys (Main: Notional 2, 5 keys).',
    notes:
      `${TEMP_COPY} \`UI-17 Comparison edited.csv\` holds the edited content so its results can be stated; its sheet is ` +
      'named after its own file (C2), which does not change any count.',
  },
  {
    id: 'UI-18',
    title: 'Header renamed or sheet deleted after setup, then Run',
    kind: 'ui',
    runs: [
      { name: 'UI-18', setup: mainXlsxSetup() },
      { name: 'UI-18-header', setup: setup(MAIN_C, MAIN_C, MAIN_KEYS, MAIN_COMPARES) },
      { name: 'UI-18-sheet', setup: setup(MAIN_C, { file: 'Dates 1904.xlsx', sheet: 'Main' }, MAIN_KEYS, MAIN_COMPARES), allowMissing: true },
    ],
    uses: ['Comparison.xlsx', 'Reference.xlsx', 'Dates 1904.xlsx'],
    outcome:
      'With Setup `UI-18` (`Main`) chosen, replacing `Reference.xlsx` by a copy of `Comparison.xlsx` (whose `Main` sheet ' +
      'calls the notional column `Notional`, so `Notional Amt` is gone) and clicking Run shows a validation message for ' +
      'Compare Pairs row 1 naming `Notional Amt` and does not run (run `UI-18-header` is that state). Replacing ' +
      '`Reference.xlsx` by a copy of `Dates 1904.xlsx` (no sheet `Main`) shows a message naming the sheet `Main` and does ' +
      'not run (run `UI-18-sheet`).',
    notes:
      `${TEMP_COPY} Runs \`UI-18-header\` and \`UI-18-sheet\` are the states after the change with the replacement under its ` +
      'own name (`UI-18-header` uses `Comparison.xlsx` on both sides, so the UI-09 same-sheet warning also shows); ' +
      '`UI-18-sheet` is marked `allowMissing`. In read-only folder mode the browser does not see the change until the folder ' +
      'is chosen again, which then empties the missing header or sheet (UI-22), so Run is blocked by an empty selection instead.',
  },
  {
    id: 'UI-19',
    title: 'Live key check at 1,000 or more rows per side',
    kind: 'ui',
    files: [
      { kind: 'xlsx', path: 'Large Comparison.xlsx', sheets: [{ name: 'Trades', rows: largeRows('comparison') }] },
      { kind: 'xlsx', path: 'Large Reference.xlsx', sheets: [{ name: 'Trades', rows: largeRows('reference') }] },
    ],
    runs: [
      { name: 'UI-19', setup: setup(LARGE_C, LARGE_R, MAIN_KEYS, LARGE_COMPARES) },
      { name: 'UI-19-book-key', setup: setup(LARGE_C, LARGE_R, [['Book', 'Book']], LARGE_COMPARES) },
      {
        name: 'UI-19-aggregated',
        setup: setup({ ...LARGE_C, aggregation: 'Aggregate by key' }, LARGE_R, MAIN_KEYS, [
          ['Notional', 'Notional', 'Sum'],
          ['Counterparty', 'Counterparty', 'Count'],
        ]),
      },
    ],
    outcome:
      'Setup `UI-19` shows `✓ Key is unique in both files (1,204 and 1,198 rows)`. Each change updates the line within ' +
      '300 ms: removing Key Pair `Trade ID` (run `UI-19-book-key`) gives `⚠ 5 keys repeat in Large Comparison (1,204 rows). ' +
      'Handling: Exclude.` and `⚠ 5 keys repeat in Large Reference (1,198 rows). Handling: Exclude.`; aggregating the Comparison ' +
      'side (run `UI-19-aggregated`) gives `Large Comparison: 1,204 rows → 1,204 groups after aggregation`. Run `UI-19`: 1,198 ' +
      'keys `Found` (T00007 to T01204), 6 `Only in Comparison` (T00001 to T00006), 0 `Only in Reference`; mismatches ' +
      'Notional 12, Counterparty 8; All Match FALSE for 16 keys.',
    notes:
      'Data pattern (key number i; Trade ID `T` + i as 5 digits): Book cycles over 5 books by i mod 5, Counterparty over ' +
      '`Barclays`, `HSBC`, `UBS`, `Citibank` by i mod 4, Notional = 1000 × i. Comparison i = 1 … 1,204; Reference i = 7 … ' +
      '1,204 with Notional 1000 × i + 1 where i is a multiple of 100 and Counterparty `Nomura` where i is a multiple of 150. ' +
      'The rows are written by a loop (data only); the expected summary is reasoned by hand from this pattern (see the ' +
      'Task 12 report). All Trade IDs are 6 characters and all Books 6, so nothing is padded; no blanks, dates, errors or ' +
      'text numbers, so no data issues.',
  },
  {
    id: 'UI-20',
    title: 'Folder mode detection',
    kind: 'ui',
    runs: [{ name: 'UI-20', setup: mainXlsxSetup() }],
    outcome:
      'Chromium runs in live folder mode (**Rescan** button, no read-only note); WebKit runs in read-only folder mode ' +
      '(**Choose folder again** button and the read-only note). The mode follows feature detection: Chromium with ' +
      '`showDirectoryPicker` removed by an init script runs in read-only folder mode.',
    notes: MAIN_RUN('UI-20'),
  },
  {
    id: 'UI-21',
    title: 'Read-only folder mode: choose a folder that has a subfolder',
    kind: 'ui',
    runs: [{ name: 'UI-21', setup: mainXlsxSetup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx', 'Archive/Old Comparison.xlsx'],
    outcome:
      'In WebKit (read-only folder mode) choosing `test-data/` lists the top-level files; `Archive/Old Comparison.xlsx`, ' +
      'which the browser also passes, is ignored. The folder panel shows `Read-only folder access in this browser. Exports ' +
      'and setups go to your Downloads folder. To pick up changes to files, choose the folder again.`',
    notes: `${MAIN_RUN('UI-21')} WebKit only (the scenario names read-only folder mode).`,
  },
  {
    id: 'UI-22',
    title: 'Read-only folder mode: **Choose folder again** after adding a file',
    kind: 'ui',
    runs: [{ name: 'UI-22', setup: mainXlsxSetup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx', 'Large Reference.xlsx'],
    outcome:
      'In WebKit, after **Choose folder again** with `Large Reference.xlsx` added, it is listed and the `Main` Setup is kept ' +
      'unchanged. Choosing again with `Reference.xlsx` replaced by a copy of `Comparison.xlsx` keeps everything except ' +
      'Compare Pair 1\'s Reference header (`Notional Amt` no longer exists), which is emptied.',
    notes: `${MAIN_RUN('UI-22')} WebKit only. ${TEMP_COPY}`,
  },
  {
    id: 'UI-23',
    title: 'Read-only folder mode: reading a file fails at Run (simulated)',
    kind: 'ui',
    runs: [{ name: 'UI-23', setup: mainXlsxSetup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'In WebKit, with the `Main` Setup chosen and reading `Comparison.xlsx` made to fail, Run shows `A file has changed ' +
      'since you chose the folder. Choose the folder again.` and does not run.',
    notes: `${MAIN_RUN('UI-23')} WebKit only.`,
  },
  {
    id: 'UI-24',
    title: 'Read-only folder mode: Save setup, then choose the folder again with the saved file in it, then Load setup',
    kind: 'ui',
    runs: [
      {
        name: 'UI-24',
        setup: setup(
          { ...MAIN_C, duplicateHandling: 'Last occurrence' },
          { ...MAIN_R, aggregation: 'Aggregate by key', duplicateHandling: 'First occurrence' },
          [
            ['Book', 'Book'],
            ['Trade ID', 'Trade ID'],
          ],
          [
            ['Rate', 'Rate', 'Avg'],
            ['Notional', 'Notional Amt', 'Sum'],
            ['Counterparty', 'Counterparty', 'Count'],
            ['Trade Date', 'Trade Date', 'Count'],
          ],
          { threshold: 0.01, ignoreSign: true },
        ),
      },
    ],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'In WebKit, Save setup of the Setup of run `UI-24` as `UI-24 Saved` gives a download `UI-24 Saved.pramaan.json` ' +
      '(equal as JSON to `setups/UI-24.pramaan.json`). After choosing the folder again with that file at its top level, it ' +
      'is listed under Saved setups, and Load setup restores every choice.',
    notes: `WebKit only. The Setup is UI-14's (every choice away from its default). ${TEMP_COPY}`,
  },
  {
    id: 'UI-25',
    title: 'Setup file whose file names use a different Unicode normalisation (e.g. `Soci\u00e9t\u00e9` written decomposed, as macOS can)',
    kind: 'ui',
    files: [
      {
        kind: 'xlsx',
        path: SOCIETE_NFC,
        sheets: [
          { name: OPERATIONS_NFC, rows: societeRows() },
          { name: REFERENCE_SHEET_NFC, rows: societeRows() },
        ],
      },
    ],
    runs: [
      {
        name: 'UI-25 Soci\u00e9t\u00e9',
        location: 'root',
        setup: setup({ file: SOCIETE_NFD, sheet: OPERATIONS_NFD }, { file: SOCIETE_NFD, sheet: REFERENCE_SHEET_NFD }, [['Trade ID', 'Trade ID']], [
          ['Counterparty', 'Counterparty'],
          ['Notional', 'Notional'],
        ]),
      },
    ],
    outcome:
      '`Soci\u00e9t\u00e9.xlsx` is named in NFC on disk (`\u00e9` = U+00E9), with sheets `Op\u00e9rations` and `R\u00e9f\u00e9rence` (NFC). The Setup ' +
      '`UI-25 Soci\u00e9t\u00e9.pramaan.json` names the file and both sheets in NFD (`e` + U+0301). Loading it matches them after NFC ' +
      'normalisation: both files and sheets and every pair are restored, with no "could not be restored" message. Run: ' +
      '3 keys `Found`, every Match TRUE.',
    notes:
      'The Setup file\'s own name is NFC. Headers are ASCII: SPEC applies NFC to file and sheet names only (§4.9). Both ' +
      'sides use the same file with different sheets, so the same-sheet warning does not apply.',
  },
];
