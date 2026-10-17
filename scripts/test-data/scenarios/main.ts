/**
 * The realistic `Main` sheet (SPEC §13 IN group, owner decision 2026-10-10) and the scenarios built
 * on it: IN-01, IN-02, IN-03, IN-22 and IN-23.
 *
 * `Main` is written to `Comparison.xlsx` / `Reference.xlsx` and copied, with the same data, to
 * `Comparison.xls` / `Reference.xls` (sheet `Main`) and `Comparison.csv` / `Reference.csv` (C3).
 * Every cell carries its stored value for the workbooks and its displayed text for the CSV copy, so
 * the generator formats nothing: the displayed text is written here by hand, once, and is the same
 * text the expected files give as `display`. Numbers never hold more precision than their format
 * shows, so the CSV copy reads back to the same values (IN-03).
 *
 * Expected results are in `test-data/expected/IN-*.json`, worked out by hand.
 */
import type { CellValue, FileSpec, Scenario, SheetData } from '../model';
import type { SetupFileV1 } from '../setup-schema';

/** One cell: what the workbooks store, and the text the CSV copy holds (the Excel display). */
interface MainCell {
  stored: CellValue;
  shown: string;
}

const text = (s: string): MainCell => ({ stored: s, shown: s });
/** A number cell in format `#,##0.00`; `shown` is what Excel displays. */
const amount = (n: number, shown: string): MainCell => ({ stored: { number: n, format: '#,##0.00' }, shown });
/** A number cell in format `0.00%`; `shown` is what Excel displays. */
const rate = (n: number, shown: string): MainCell => ({ stored: { number: n, format: '0.00%' }, shown });
/** A date cell (format `dd/mm/yyyy`); `shown` is its display. */
const day = (iso: string, shown: string): MainCell => ({ stored: { date: iso }, shown });

const COMPARISON_HEADERS = ['Trade ID', 'Book', 'Notional', 'Trade Date', 'Counterparty', 'Rate', 'Currency'];
// The Reference sheet orders its columns differently and names the notional column `Notional Amt`.
const REFERENCE_HEADERS = ['Trade ID', 'Book', 'Trade Date', 'Counterparty', 'Notional Amt', 'Rate', 'Currency'];

const comparisonRows: MainCell[][] = [
  /* row  2 */ [text('T1001'), text('FX-LDN'), amount(1250000, '1,250,000.00'),    day('2027-03-01', '01/03/2027'), text('Barclays'),           rate(0.0425, '4.25%'), text('USD')],
  /* row  3 */ [text('T1002'), text('FX-LDN'), amount(750000, '750,000.00'),        day('2027-03-01', '01/03/2027'), text('HSBC'),               rate(0.0425, '4.25%'), text('GBP')],
  /* row  4 */ [text('T1003'), text('IR-LDN'), amount(5000000, '5,000,000.00'),    day('2027-03-02', '02/03/2027'), text('Deutsche Bank'),      rate(0.0375, '3.75%'), text('EUR')],
  /* row  5 */ [text('T1004'), text('IR-LDN'), amount(2500000, '2,500,000.00'),    day('2027-03-03', '03/03/2027'), text('BNP Paribas'),        rate(0.035, '3.50%'),  text('EUR')],
  /* row  6 */ [text('T1005'), text('IR-NYC'), amount(3000000, '3,000,000.00'),    day('2027-03-04', '04/03/2027'), text('Citibank'),           rate(0.045, '4.50%'),  text('USD')],
  /* row  7 */ [text('T1006'), text('IR-NYC'), amount(1000000, '1,000,000.00'),    day('2027-03-05', '05/03/2027'), text('JPMorgan'),           rate(0.045, '4.50%'),  text('USD')],
  /* row  8 */ [text('T1007'), text('CR-LDN'), amount(875000.5, '875,000.50'),      day('2027-03-08', '08/03/2027'), text('UBS'),                rate(0.0525, '5.25%'), text('CHF')],
  /* row  9 */ [text('T1008'), text('CR-LDN'), amount(1500000, '1,500,000.00'),    day('2027-03-09', '09/03/2027'), text('Barclays'),           rate(0.05, '5.00%'),   text('GBP')],
  /* row 10 */ [text('T1009'), text('EQ-HKG'), amount(2000000, '2,000,000.00'),    day('2027-03-10', '10/03/2027'), text('HSBC'),               rate(0.04, '4.00%'),   text('USD')],
  /* row 11 */ [text('T1010'), text('EQ-HKG'), amount(640000.25, '640,000.25'),     day('2027-03-11', '11/03/2027'), text('Standard Chartered'), rate(0.04, '4.00%'),   text('USD')],
  /* row 12 */ [text('T1011'), text('FX-LDN'), amount(1250000, '1,250,000.00'),    day('2027-03-12', '12/03/2027'), text('Goldman Sachs'),      rate(0.0425, '4.25%'), text('USD')],
  /* row 13 */ [text('T1012'), text('FX-LDN'), amount(4000000, '4,000,000.00'),    day('2027-03-15', '15/03/2027'), text('Morgan Stanley'),     rate(0.0425, '4.25%'), text('USD')],
  /* row 14 */ [text('T1013'), text('IR-LDN'), amount(950000, '950,000.00'),        day('2027-03-15', '15/03/2027'), text('Deutsche Bank'),      rate(0.0375, '3.75%'), text('EUR')],
  /* row 15 */ [text('T1014'), text('IR-NYC'), amount(10000000, '10,000,000.00'),  day('2027-03-16', '16/03/2027'), text('Citibank'),           rate(0.0475, '4.75%'), text('USD')],
  /* row 16 */ [text('T1015'), text('IR-NYC'), amount(1800000, '1,800,000.00'),    day('2027-03-17', '17/03/2027'), text('JPMorgan'),           rate(0.0475, '4.75%'), text('USD')],
  /* row 17 */ [text('T1016'), text('CR-LDN'), amount(1100000, '1,100,000.00'),    day('2027-03-18', '18/03/2027'), text('UBS'),                rate(0.0525, '5.25%'), text('CHF')],
  /* row 18 */ [text('T1017'), text('CR-LDN'), amount(2250000, '2,250,000.00'),    day('2027-03-19', '19/03/2027'), text('BNP Paribas'),        rate(0.05, '5.00%'),   text('EUR')],
  /* row 19 */ [text('T1018'), text('EQ-HKG'), amount(3300000, '3,300,000.00'),    day('2027-03-22', '22/03/2027'), text('HSBC'),               rate(0.04, '4.00%'),   text('USD')],
  /* row 20 */ [text('T1019'), text('EQ-HKG'), amount(725000.75, '725,000.75'),     day('2027-03-23', '23/03/2027'), text('Standard Chartered'), rate(0.0425, '4.25%'), text('USD')],
  /* row 21 */ [text('T1020'), text('FX-LDN'), amount(1600000, '1,600,000.00'),    day('2027-03-24', '24/03/2027'), text('Barclays'),           rate(0.0425, '4.25%'), text('GBP')],
];

// Same trades as the Comparison sheet except: T1006 and T1005 swapped in order; T1011 missing;
// T1015 booked in IR-LDN (not IR-NYC); T1021 added; and the differences noted per row.
const referenceRows: MainCell[][] = [
  /* row  2 */ [text('T1001'), text('FX-LDN'), day('2027-03-01', '01/03/2027'), text('Barclays'),                amount(1250000, '1,250,000.00'),  rate(0.0425, '4.25%'), text('USD')],
  /* row  3 */ [text('T1002'), text('FX-LDN'), day('2027-03-01', '01/03/2027'), text('HSBC'),                    amount(750000, '750,000.00'),      rate(0.0425, '4.25%'), text('GBP')],
  /* row  4 */ [text('T1003'), text('IR-LDN'), day('2027-03-02', '02/03/2027'), text('DEUTSCHE BANK'),           amount(5000000, '5,000,000.00'),  rate(0.0375, '3.75%'), text('EUR')], // case-only difference
  /* row  5 */ [text('T1004'), text('IR-LDN'), day('2027-03-03', '03/03/2027'), text('BNP Paribas'),             text('2500000'),                   rate(0.035, '3.50%'),  text('EUR')], // notional as numeric text
  /* row  6 */ [text('T1006'), text('IR-NYC'), day('2027-03-05', '05/03/2027'), text('JPMorgan'),                amount(1000000, '1,000,000.00'),  rate(0.045, '4.50%'),  text('USD')],
  /* row  7 */ [text('T1005'), text('IR-NYC'), day('2027-03-04', '04/03/2027'), text('Citibank'),                amount(3000500, '3,000,500.00'),  rate(0.045, '4.50%'),  text('USD')], // notional differs
  /* row  8 */ [text('T1007'), text('CR-LDN'), day('2027-03-08', '08/03/2027'), text('UBS'),                     amount(875000.5, '875,000.50'),    rate(0.0525, '5.25%'), text('CHF')],
  /* row  9 */ [text('T1008'), text('CR-LDN'), day('2027-03-10', '10/03/2027'), text('Barclays'),                amount(1500000, '1,500,000.00'),  rate(0.05, '5.00%'),   text('GBP')], // trade date differs
  /* row 10 */ [text('T1009'), text('EQ-HKG'), day('2027-03-10', '10/03/2027'), text('HSBC'),                    amount(2000000, '2,000,000.00'),  rate(0.04, '4.00%'),   text('USD')],
  /* row 11 */ [text('T1010'), text('EQ-HKG'), day('2027-03-11', '11/03/2027'), text('Standard Chartered Bank'), amount(640000.25, '640,000.25'),   rate(0.04, '4.00%'),   text('USD')], // counterparty differs
  /* row 12 */ [text('T1012'), text('FX-LDN'), day('2027-03-15', '15/03/2027'), text('Morgan Stanley'),          amount(4000000, '4,000,000.00'),  rate(0.044, '4.40%'),  text('USD')], // rate differs
  /* row 13 */ [text('T1013'), text('IR-LDN'), day('2027-03-15', '15/03/2027'), text('Deutsche Bank'),           amount(950000, '950,000.00'),      rate(0.0375, '3.75%'), text('EUR')],
  /* row 14 */ [text('T1014'), text('IR-NYC'), day('2027-03-16', '16/03/2027'), text('Citibank'),                amount(9500000, '9,500,000.00'),  rate(0.045, '4.50%'),  text('USD')], // notional and rate differ
  /* row 15 */ [text('T1015'), text('IR-LDN'), day('2027-03-17', '17/03/2027'), text('JPMorgan'),                amount(1800000, '1,800,000.00'),  rate(0.0475, '4.75%'), text('USD')], // other Book
  /* row 16 */ [text('T1016'), text('CR-LDN'), day('2027-03-18', '18/03/2027'), text('UBS'),                     amount(1100000, '1,100,000.00'),  rate(0.0525, '5.25%'), text('CHF')],
  /* row 17 */ [text('T1017'), text('CR-LDN'), day('2027-03-19', '19/03/2027'), text('BNP Paribas'),             amount(2250000, '2,250,000.00'),  rate(0.05, '5.00%'),   text('EUR')],
  /* row 18 */ [text('T1018'), text('EQ-HKG'), day('2027-03-22', '22/03/2027'), text('HSBC'),                    amount(3300000, '3,300,000.00'),  rate(0.04, '4.00%'),   text('USD')],
  /* row 19 */ [text('T1019'), text('EQ-HKG'), day('2027-03-23', '23/03/2027'), text('Standard Chartered'),      amount(725000.75, '725,000.75'),   rate(0.0425, '4.25%'), text('USD')],
  /* row 20 */ [text('T1020'), text('FX-LDN'), day('2027-03-24', '24/03/2027'), text('Barclays'),                amount(1600000, '1,600,000.00'),  rate(0.0425, '4.25%'), text('GBP')],
  /* row 21 */ [text('T1021'), text('FX-LDN'), day('2027-03-25', '25/03/2027'), text('Goldman Sachs'),           amount(2000000, '2,000,000.00'),  rate(0.0425, '4.25%'), text('USD')], // not in Comparison
];

const sheet = (headers: string[], rows: MainCell[][]): SheetData => ({
  name: 'Main',
  rows: [headers, ...rows.map((row) => row.map((cell) => cell.stored))],
});

const csv = (path: string, headers: string[], rows: MainCell[][]): FileSpec => ({
  kind: 'csv',
  path,
  rows: [headers, ...rows.map((row) => row.map((cell) => cell.shown))],
  delimiter: ',',
  encoding: 'utf-8',
  lineEnding: '\r\n',
  trailingLineEnding: true,
});

const mainComparison = sheet(COMPARISON_HEADERS, comparisonRows);
const mainReference = sheet(REFERENCE_HEADERS, referenceRows);

/** The Setup of run `Main` (SPEC §13 defaults: Threshold 0, Ignore sign off, no aggregation, Exclude). */
function mainSetup(files: { comparison: string; reference: string; comparisonSheet: string; referenceSheet: string }): SetupFileV1 {
  return {
    format: 'pramaan-setup',
    formatVersion: 1,
    comparison: { file: files.comparison, sheet: files.comparisonSheet, aggregation: 'None', duplicateHandling: 'Exclude' },
    reference: { file: files.reference, sheet: files.referenceSheet, aggregation: 'None', duplicateHandling: 'Exclude' },
    keyPairs: [
      { comparison: 'Trade ID', reference: 'Trade ID' },
      { comparison: 'Book', reference: 'Book' },
    ],
    comparePairs: [
      { comparison: 'Notional', reference: 'Notional Amt', function: null },
      { comparison: 'Trade Date', reference: 'Trade Date', function: null },
      { comparison: 'Counterparty', reference: 'Counterparty', function: null },
      { comparison: 'Rate', reference: 'Rate', function: null },
    ],
    threshold: 0,
    ignoreSign: false,
  };
}

/** The Setup of run `Main` (xlsx); scenarios that only reuse `Main` give their own run this Setup. */
export const mainXlsxSetup = (): SetupFileV1 =>
  mainSetup({ comparison: 'Comparison.xlsx', reference: 'Reference.xlsx', comparisonSheet: 'Main', referenceSheet: 'Main' });

/** The Setup of run `Main-csv` (IN-03); UI scenarios that only reuse the CSV copy give their own run this Setup. */
export const mainCsvSetup = (): SetupFileV1 =>
  mainSetup({ comparison: 'Comparison.csv', reference: 'Reference.csv', comparisonSheet: 'Comparison', referenceSheet: 'Reference' });

/** The records of `Comparison.csv` (header record first), as fresh arrays a scenario may edit (UI-17). */
export const mainComparisonCsvRows = (): string[][] => [COMPARISON_HEADERS.slice(), ...comparisonRows.map((row) => row.map((cell) => cell.shown))];

const MAIN_OUTCOME_COUNTS =
  '20 Comparison rows and 20 Reference rows; 18 keys `Found`, 2 `Only in Comparison` (`T1011|FX-LDN`, `T1015|IR-NYC`), ' +
  '2 `Only in Reference` (`T1015|IR-LDN`, `T1021|FX-LDN`); mismatches Notional 2, Trade Date 1, Counterparty 1, Rate 2; ' +
  'All Match FALSE for 5 keys (`T1005`, `T1008`, `T1010`, `T1012`, `T1014`); no data issues, no duplicates.';

export const mainScenarios: Scenario[] = [
  {
    id: 'IN-01',
    title: '`.xlsx` workbook with several sheets',
    kind: 'ui',
    runs: [{ name: 'IN-01', setup: mainXlsxSetup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'Every sheet of `Comparison.xlsx` is listed in the Comparison sheet dropdown, in workbook order (`expected/IN-01.json` lists them), ' +
      'and is readable: run `IN-01` (the `Main` Setup) gives the same results as run `Main` (IN-02).',
    notes:
      'The sheet list grows as later scenarios add their sheets to `Comparison.xlsx`; each authoring task appends its sheets to the `workbookSheets` assertion.',
  },
  {
    id: 'IN-02',
    title: '`.xls` copy of the main data',
    kind: 'engine',
    sheets: { comparison: [mainComparison], reference: [mainReference] },
    files: [
      { kind: 'xls', path: 'Comparison.xls', sheets: [mainComparison] },
      { kind: 'xls', path: 'Reference.xls', sheets: [mainReference] },
    ],
    runs: [
      { name: 'Main', setup: mainXlsxSetup(), location: 'root' },
      {
        name: 'Main-xls',
        setup: mainSetup({ comparison: 'Comparison.xls', reference: 'Reference.xls', comparisonSheet: 'Main', referenceSheet: 'Main' }),
      },
    ],
    outcome:
      'Run `Main-xls` (the `.xls` copy) gives the same statuses, Match results and displayed values as run `Main` (the `.xlsx` copy). ' +
      `Run \`Main\`: ${MAIN_OUTCOME_COUNTS} ` +
      'Shows: `T1003` Counterparty `Deutsche Bank` vs `DEUTSCHE BANK` is TRUE (case-only difference); `T1004` Notional number ' +
      '2,500,000.00 vs Reference `Notional Amt` text `2500000` is TRUE (numeric text read as a number); `T1015` differs only in Book, ' +
      'so it is `Only in Comparison` and `Only in Reference` (composite key).',
    notes:
      'The `Main` sheet is realistic: the Reference sheet orders its columns differently, names the notional column `Notional Amt`, ' +
      'holds the trades in a slightly different order, and has a `Currency` column on both sides that is not compared. ' +
      'Trade IDs are all 5 characters and Books all 6, so no Key Pair is padded.',
  },
  {
    id: 'IN-03',
    title: '`.csv` copy of the main data',
    kind: 'engine',
    files: [csv('Comparison.csv', COMPARISON_HEADERS, comparisonRows), csv('Reference.csv', REFERENCE_HEADERS, referenceRows)],
    runs: [
      {
        name: 'Main-csv',
        setup: mainCsvSetup(),
      },
    ],
    outcome:
      '`Comparison.csv` is one sheet named `Comparison` (`Reference.csv`: `Reference`). Run `Main-csv` gives the same statuses, ' +
      'Match results and displayed values as run `Main` (IN-02); every CSV value is text (`1,250,000.00`, `01/03/2027`, `4.25%`) ' +
      'and is read as a number or date only by the comparison rules.',
    notes:
      'Each CSV cell is the `Main` cell\'s displayed text, so its original values are text where run `Main` has number and date cells; ' +
      '`sameResultsAs` is compared as defined in C18 (value types may differ). CSV record numbers equal the sheet row numbers (C1).',
  },
  {
    id: 'IN-22',
    title: 'Engine tests run under `TZ=Asia/Kolkata` and `TZ=UTC`',
    kind: 'engine',
    runs: [{ name: 'Main-tz', setup: mainXlsxSetup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'Every engine scenario\'s results are identical under `TZ=Asia/Kolkata` and `TZ=UTC`; no date is shifted ' +
      '(run `Main-tz`: `Main` row 2 Trade Date stays 2027-03-01, displayed `01/03/2027`, under both).',
    notes:
      'The list of referenced engine scenarios grows as later authoring tasks add engine scenarios; each appends its IDs to `references`.',
  },
  {
    id: 'IN-23',
    title: 'Source files hashed before and after a full run (and, from Phase 5, an export)',
    kind: 'export',
    runs: [{ name: 'IN-23', setup: mainXlsxSetup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'The hashes of `Comparison.xlsx` and `Reference.xlsx` are unchanged after run `IN-23` (the `Main` Setup) and, from Phase 5, after an export.',
  },
];
