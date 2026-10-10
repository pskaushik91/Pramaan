/**
 * Number scenarios NU-01 to NU-14 (SPEC §13, Numbers; SPEC §8 order of rules, §8.2, §8.4).
 *
 * One small sheet per scenario in `Comparison.xlsx` and `Reference.xlsx`, named after the scenario ID. Every sheet
 * has the Key Pair `Trade ID` (5 characters on every row, so no key is padded) and one Compare Pair, `Notional`
 * (`Rate` in NU-06), with the same header on both sides. Each case the §13 row names sits on its own key row, and
 * every sheet has a clean control row. Every Setup uses the §13 defaults (Threshold 0, Ignore sign off, no
 * aggregation, Exclude) unless the scenario says otherwise (NU-09 Threshold 0.1, NU-11 Ignore sign on).
 *
 * "X against Y" in a §13 row means the Comparison value X against the Reference value Y.
 *
 * Number texts are TEXT cells written exactly as §13 writes them; numbers are General number cells (Excel shows
 * their shortest form) unless a format is given. None of the number texts is date-like (§8.3), so §8 rule 3 never
 * applies. Invisible characters are written as escapes: `\u00A0` (non-breaking space).
 *
 * Expected results are in `test-data/expected/NU-*.json`, worked out by hand.
 */
import type { CellValue, Scenario, SheetData } from '../model';
import type { SetupFile } from '../setup-schema';

// ---------------------------------------------------------------- helpers

/** A number cell in General format (Excel shows its shortest form). */
const n = (value: number): CellValue => ({ number: value });

const NBSP = '\u00A0';

/** The same sheet name in both workbooks: the scenario ID. */
function sheets(id: string, comparison: CellValue[][], reference: CellValue[][]): { comparison: SheetData[]; reference: SheetData[] } {
  return { comparison: [{ name: id, rows: comparison }], reference: [{ name: id, rows: reference }] };
}

interface SetupOptions {
  compare?: string;
  threshold?: number;
  ignoreSign?: boolean;
}

/** A Setup on `Comparison.xlsx` / `Reference.xlsx`, sheet `id`, Key Pair `Trade ID`, one Compare Pair (default `Notional`). */
function setup(id: string, o: SetupOptions = {}): SetupFile {
  const compare = o.compare ?? 'Notional';
  return {
    format: 'pramaan-setup',
    formatVersion: 1,
    comparison: { file: 'Comparison.xlsx', sheet: id, aggregation: 'None', duplicateHandling: 'Exclude' },
    reference: { file: 'Reference.xlsx', sheet: id, aggregation: 'None', duplicateHandling: 'Exclude' },
    keyPairs: [{ comparison: 'Trade ID', reference: 'Trade ID' }],
    comparePairs: [{ comparison: compare, reference: compare, function: null }],
    threshold: o.threshold ?? 0,
    ignoreSign: o.ignoreSign ?? false,
  };
}

const TN = ['Trade ID', 'Notional'];

// ---------------------------------------------------------------- scenarios

export const nuScenarios: Scenario[] = [
  {
    id: 'NU-01',
    title: 'Numbers stored as text against number cells',
    kind: 'engine',
    sheets: sheets(
      'NU-01',
      [TN, ['N0101', '1000000'], ['N0102', n(1250.5)], ['N0103', '-300'], ['N0104', n(750000)]],
      [TN, ['N0101', n(1000000)], ['N0102', '1250.50'], ['N0103', n(-300)], ['N0104', n(750000)]],
    ),
    runs: [{ name: 'NU-01', setup: setup('NU-01') }],
    outcome:
      'Text `1000000` (Comparison) against the number cell 1000000, the number cell 1250.5 against text `1250.50` (Reference), ' +
      'and text `-300` against the number cell -300 are all read as numbers (§8 rule 4) and equal: TRUE. Control `N0104` (number ' +
      'cells 750000) TRUE. All 4 keys `Found`, every Match TRUE, no data issues.',
  },
  {
    id: 'NU-02',
    title: '`1,250.00` and Indian grouping `1,00,000`',
    kind: 'engine',
    sheets: sheets(
      'NU-02',
      [TN, ['N0201', '1,250.00'], ['N0202', n(100000)], ['N0203', n(500000)]],
      [TN, ['N0201', n(1250)], ['N0202', '1,00,000'], ['N0203', n(500000)]],
    ),
    runs: [{ name: 'NU-02', setup: setup('NU-02') }],
    outcome:
      'Text `1,250.00` (Comparison) is read as 1250 and matches the number cell 1250; text `1,00,000` (Reference) is read as ' +
      '100000 and matches the number cell 100000. Neither is a possible decimal comma (in each, the last `,` is not followed by ' +
      'only one or two digits, and in `1,250.00` it comes before the `.`), so the commas are removed. Control `N0203` TRUE. All 3 keys `Found`, every Match TRUE, no data issues.',
  },
  {
    id: 'NU-03',
    title: '`$1,000`, `USD 1,000`, `INR 500`, `Rs. 500`, `₹500` and `($500)`',
    kind: 'engine',
    sheets: sheets(
      'NU-03',
      [
        TN,
        ['N0301', '$1,000'],
        ['N0302', 'USD 1,000'],
        ['N0303', 'INR 500'],
        ['N0304', n(500)],
        ['N0305', '₹500'],
        ['N0306', n(-500)],
        ['N0307', n(250000)],
      ],
      [
        TN,
        ['N0301', n(1000)],
        ['N0302', n(1000)],
        ['N0303', n(500)],
        ['N0304', 'Rs. 500'],
        ['N0305', n(500)],
        ['N0306', '($500)'],
        ['N0307', n(250000)],
      ],
    ),
    runs: [{ name: 'NU-03', setup: setup('NU-03') }],
    outcome:
      'Each currency text is read as a number and matches its number cell: `$1,000` and `USD 1,000` as 1000, `INR 500`, `Rs. 500` ' +
      '(Reference) and `₹500` as 500, and `($500)` (Reference) as -500 against the number cell -500. Control `N0307` TRUE. All 7 ' +
      'keys `Found`, every Match TRUE, no data issues.',
    notes:
      'Cleaning (§8.2): spaces are removed first (`USD1,000`, `INR500`, `Rs.500`), then one currency marker; `Rs.` is a marker in ' +
      'its own right, so `Rs.500` loses `Rs.` and reads 500 (not `.500`). In `($500)` the `$` sits next to the bracket, so it is ' +
      'removed and `(500)` reads -500.',
  },
  {
    id: 'NU-04',
    title: '`TBC`',
    kind: 'engine',
    sheets: sheets(
      'NU-04',
      [TN, ['N0401', 'TBC'], ['N0402', 'TBC'], ['N0403', n(500000)]],
      [TN, ['N0401', n(1000)], ['N0402', 'TBC'], ['N0403', n(500000)]],
    ),
    runs: [{ name: 'NU-04', setup: setup('NU-04') }],
    outcome:
      '`TBC` is not an ISO 4217 code, so it is not removed as a currency marker and is non-numeric text. `N0401`: `TBC` against ' +
      'the number cell 1000 compares as text (§8 rule 5) and is FALSE. `N0402`: `TBC` against `TBC` compares as text, TRUE. Control ' +
      '`N0403` TRUE. All 3 keys `Found`; Notional mismatches 1, All Match FALSE for `N0401` only; no data issues.',
  },
  {
    id: 'NU-05',
    title: '`(500)` and `500-`',
    kind: 'engine',
    sheets: sheets(
      'NU-05',
      [TN, ['N0501', '(500)'], ['N0502', '500-'], ['N0503', n(500)]],
      [TN, ['N0501', n(-500)], ['N0502', n(-500)], ['N0503', n(500)]],
    ),
    runs: [{ name: 'NU-05', setup: setup('NU-05') }],
    outcome:
      'Accounting brackets `(500)` and the trailing minus `500-` are both read as -500 and match the number cell -500: TRUE. ' +
      'Control `N0503` (500 against 500) TRUE. All 3 keys `Found`, every Match TRUE, no data issues.',
  },
  {
    id: 'NU-06',
    title: '`5%` text against 0.05; a percent-formatted cell showing 5% against 0.05',
    kind: 'engine',
    sheets: sheets(
      'NU-06',
      [['Trade ID', 'Rate'], ['N0601', '5%'], ['N0602', { number: 0.05, format: '0%' }], ['N0603', n(0.025)]],
      [['Trade ID', 'Rate'], ['N0601', n(0.05)], ['N0602', n(0.05)], ['N0603', n(0.025)]],
    ),
    runs: [{ name: 'NU-06', setup: setup('NU-06', { compare: 'Rate' }) }],
    outcome:
      'Compare Pair `Rate`. `N0601`: text `5%` is read as 0.05 and matches the number cell 0.05: TRUE. `N0602`: a number cell ' +
      'formatted `0%` (stored 0.05, displayed `5%`) uses its stored value 0.05 and matches the General number cell 0.05: TRUE. ' +
      'Control `N0603` (0.025 against 0.025) TRUE. All 3 keys `Found`, every Match TRUE, no data issues.',
  },
  {
    id: 'NU-07',
    title: '`1.5E+06` against 1500000',
    kind: 'engine',
    sheets: sheets(
      'NU-07',
      [TN, ['N0701', '1.5E+06'], ['N0702', n(750000)]],
      [TN, ['N0701', n(1500000)], ['N0702', n(750000)]],
    ),
    runs: [{ name: 'NU-07', setup: setup('NU-07') }],
    outcome:
      'Text `1.5E+06` (scientific notation) is read as 1500000 and matches the number cell 1500000: TRUE. Control `N0702` TRUE. ' +
      'Both keys `Found`, every Match TRUE, no data issues.',
  },
  {
    id: 'NU-08',
    title: 'Non-breaking space inside `1 000`',
    kind: 'engine',
    sheets: sheets(
      'NU-08',
      [TN, ['N0801', `1${NBSP}000`], ['N0802', n(250000)]],
      [TN, ['N0801', n(1000)], ['N0802', n(250000)]],
    ),
    runs: [{ name: 'NU-08', setup: setup('NU-08') }],
    outcome:
      'Text `1`+U+00A0+`000` (a non-breaking space as the thousands separator): the non-breaking space becomes a space and every ' +
      'space is removed, so it is read as 1000 and matches the number cell 1000: TRUE. Control `N0802` TRUE. Both keys `Found`, ' +
      'every Match TRUE, no data issues.',
  },
  {
    id: 'NU-09',
    title: 'Threshold 0.1: 1.05 against 1.0, 1.1 against 1.0, 1.2 against 1.0',
    kind: 'engine',
    sheets: sheets(
      'NU-09',
      [TN, ['N0901', n(1.05)], ['N0902', n(1.1)], ['N0903', n(1.2)], ['N0904', n(2)]],
      [TN, ['N0901', n(1)], ['N0902', n(1)], ['N0903', n(1)], ['N0904', n(2)]],
    ),
    runs: [{ name: 'NU-09', setup: setup('NU-09', { threshold: 0.1 }) }],
    outcome:
      'Threshold 0.1, all number cells. `N0901` 1.05 against 1: difference 0.05, inside, TRUE. `N0902` 1.1 against 1: the ' +
      'floating-point difference 0.10000000000000009 rounds to 0.1 at 10 decimal places, exactly at the threshold, TRUE. `N0903` ' +
      '1.2 against 1: difference 0.2, outside, FALSE. Control `N0904` (2 against 2) TRUE. All 4 keys `Found`; Notional mismatches ' +
      '1 (`N0903`), All Match FALSE 1; no data issues.',
  },
  {
    id: 'NU-10',
    title: 'Threshold 0: 100 against 100, and 100 against 100.01',
    kind: 'engine',
    sheets: sheets(
      'NU-10',
      [TN, ['N1001', n(100)], ['N1002', n(100)]],
      [TN, ['N1001', n(100)], ['N1002', n(100.01)]],
    ),
    runs: [{ name: 'NU-10', setup: setup('NU-10') }],
    outcome:
      'Threshold 0, all number cells. `N1001` 100 against 100 (the clean control): TRUE. `N1002` 100 against 100.01: difference ' +
      '0.01 > 0, FALSE. Both keys `Found`; Notional mismatches 1, All Match FALSE 1; no data issues.',
  },
  {
    id: 'NU-11',
    title: '−500 against +500',
    kind: 'engine',
    sheets: sheets(
      'NU-11',
      [TN, ['N1101', n(-500)], ['N1102', n(750000)]],
      [TN, ['N1101', n(500)], ['N1102', n(750000)]],
    ),
    runs: [
      { name: 'NU-11-ignore-sign-off', setup: setup('NU-11') },
      { name: 'NU-11-ignore-sign-on', setup: setup('NU-11', { ignoreSign: true }) },
    ],
    outcome:
      'Two runs on sheet `NU-11`, Threshold 0. `N1101` is the number cell -500 against the number cell 500. Run ' +
      '`NU-11-ignore-sign-off`: |500 - (-500)| = 1000 > 0, FALSE (Notional mismatches 1, All Match FALSE 1). Run ' +
      '`NU-11-ignore-sign-on`: ||500| - |-500|| = 0, TRUE (no mismatches). Control `N1102` TRUE in both runs. Both keys `Found` in ' +
      'both runs, no data issues.',
  },
  {
    id: 'NU-12',
    title: '`500 CR` against 500',
    kind: 'engine',
    sheets: sheets(
      'NU-12',
      [TN, ['N1201', '500 CR'], ['N1202', '500 DR'], ['N1203', n(500)]],
      [TN, ['N1201', n(500)], ['N1202', n(500)], ['N1203', n(500)]],
    ),
    runs: [{ name: 'NU-12', setup: setup('NU-12') }],
    outcome:
      'CR/DR markers are not supported (§8.2), so `500 CR` is non-numeric text: against the number cell 500 it compares as text ' +
      '(§8 rule 5) and is FALSE. Beyond the §13 row, `N1202` does the same for `500 DR` (FALSE). Control `N1203` TRUE. All 3 keys ' +
      '`Found`; Notional mismatches 2, All Match FALSE 2; no data issues.',
  },
  {
    id: 'NU-13',
    title: '`1,5` and `1.234,56`',
    kind: 'engine',
    sheets: sheets(
      'NU-13',
      [TN, ['N1301', '1,5'], ['N1302', n(1234.56)], ['N1303', n(250000)]],
      [TN, ['N1301', n(1.5)], ['N1302', '1.234,56'], ['N1303', n(250000)]],
    ),
    runs: [{ name: 'NU-13', setup: setup('NU-13') }],
    outcome:
      '`1,5` (Comparison row 2: its last `,` is followed by one digit) and `1.234,56` (Reference row 3: its last `,` comes after its ' +
      'last `.`) are possible decimal commas: each is non-numeric text and records a `Possible decimal comma` data issue (2 in ' +
      'all, column `Notional`). Each is compared with the number its decimal-comma reading would give (1.5 and 1234.56), as text ' +
      '(§8 rule 5), so both are FALSE; reading them as decimal commas would wrongly give TRUE. Control `N1303` TRUE. All 3 keys ' +
      '`Found`; Notional mismatches 2, All Match FALSE 2.',
  },
  {
    id: 'NU-14',
    title: 'Lone `-` against 0, and lone `-` against blank',
    kind: 'engine',
    sheets: sheets(
      'NU-14',
      [TN, ['N1401', '-'], ['N1402', '-'], ['N1403', n(500000)]],
      [TN, ['N1401', n(0)], ['N1402', null], ['N1403', n(500000)]],
    ),
    runs: [{ name: 'NU-14', setup: setup('NU-14') }],
    outcome:
      '`N1401`: a lone `-` is the number 0 and matches the number cell 0: TRUE. `N1402`: a lone `-` against an empty Reference ' +
      'Notional cell: the blank rule (§8 rule 2) applies and a lone `-` is not blank, so FALSE. Control `N1403` TRUE. All 3 keys ' +
      '`Found`; Notional mismatches 1, All Match FALSE 1; no data issues.',
  },
];
