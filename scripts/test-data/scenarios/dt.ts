/**
 * Date scenarios DT-01 to DT-10 (SPEC §13, Dates; SPEC §8 order of rules, §8.3).
 *
 * One small sheet per scenario in `Comparison.xlsx` and `Reference.xlsx`, named after the scenario ID, except DT-08,
 * whose Reference side is its own 1904-system workbook `Dates 1904 DT-08.xlsx` (sheet `DT-08`). Every sheet has the
 * Key Pair `Trade ID` (5 characters on every row, so no key is padded) and the Compare Pair `Trade Date` (DT-06 adds
 * `Notional`), with the same headers on both sides. Each case the §13 row names sits on its own key row, and every
 * sheet has a clean control row (`D..` + date cells 30/06/2027 on both sides). Every Setup uses the §13 defaults
 * (Threshold 0, Ignore sign off, no aggregation, Exclude) unless the scenario says otherwise (DT-06 Threshold 5).
 *
 * "X against Y" in a §13 row means the Comparison value X against the Reference value Y.
 *
 * Date texts are TEXT cells written exactly as given; date cells use format `dd/mm/yyyy` (`dd/mm/yyyy hh:mm` with a
 * time). Numbers are General number cells.
 *
 * Expected results are in `test-data/expected/DT-*.json`, worked out by hand.
 */
import type { CellValue, Scenario, SheetData } from '../model';
import type { SetupFile } from '../setup-schema';

// ---------------------------------------------------------------- helpers

/** A number cell in General format (Excel shows its shortest form). */
const n = (value: number): CellValue => ({ number: value });
/** A date cell: 'yyyy-mm-dd' (format `dd/mm/yyyy`) or 'yyyy-mm-ddThh:mm' (format `dd/mm/yyyy hh:mm`). */
const d = (iso: string): CellValue => ({ date: iso });

/** The same sheet name in both workbooks: the scenario ID. */
function sheets(id: string, comparison: CellValue[][], reference: CellValue[][]): { comparison: SheetData[]; reference: SheetData[] } {
  return { comparison: [{ name: id, rows: comparison }], reference: [{ name: id, rows: reference }] };
}

interface SetupOptions {
  referenceFile?: string;
  compares?: string[];
  threshold?: number;
}

/** A Setup on `Comparison.xlsx` / `Reference.xlsx` (or `referenceFile`), sheet `id`, Key Pair `Trade ID`. */
function setup(id: string, o: SetupOptions = {}): SetupFile {
  return {
    format: 'pramaan-setup',
    formatVersion: 1,
    comparison: { file: 'Comparison.xlsx', sheet: id, aggregation: 'None', duplicateHandling: 'Exclude' },
    reference: { file: o.referenceFile ?? 'Reference.xlsx', sheet: id, aggregation: 'None', duplicateHandling: 'Exclude' },
    keyPairs: [{ comparison: 'Trade ID', reference: 'Trade ID' }],
    comparePairs: (o.compares ?? ['Trade Date']).map((h) => ({ comparison: h, reference: h, function: null })),
    threshold: o.threshold ?? 0,
    ignoreSign: false,
  };
}

const TD = ['Trade ID', 'Trade Date'];
/** The control date on both sides of every sheet. */
const CONTROL = '2027-06-30';

// ---------------------------------------------------------------- scenarios

export const dtScenarios: Scenario[] = [
  {
    id: 'DT-01',
    title: '`15/03/2027` text against a date cell',
    kind: 'engine',
    sheets: sheets(
      'DT-01',
      [TD, ['D0101', '15/03/2027'], ['D0102', d(CONTROL)]],
      [TD, ['D0101', d('2027-03-15')], ['D0102', d(CONTROL)]],
    ),
    runs: [{ name: 'DT-01', setup: setup('DT-01') }],
    outcome:
      'The text `15/03/2027` (Comparison) is date-like (`d/m/yyyy`), so §8 rule 3 compares it as a date with the Reference date ' +
      'cell for 15 March 2027: TRUE. Control `D0102` (date cells 30/06/2027) TRUE. Both keys `Found`, every Match TRUE, no data ' +
      'issues; the grid shows the text `15/03/2027` and the date cell displayed `15/03/2027`.',
  },
  {
    id: 'DT-02',
    title: '`03/04/2027` text against a date cell for 3 April 2027',
    kind: 'engine',
    sheets: sheets(
      'DT-02',
      [TD, ['D0201', '03/04/2027'], ['D0202', '03/04/2027'], ['D0203', d(CONTROL)]],
      [TD, ['D0201', d('2027-04-03')], ['D0202', d('2027-03-04')], ['D0203', d(CONTROL)]],
    ),
    runs: [{ name: 'DT-02', setup: setup('DT-02') }],
    outcome:
      'Ambiguous text is read day first: `03/04/2027` is 3 April 2027. `D0201`: against the date cell for 3 April 2027, TRUE. ' +
      'Beyond the §13 row, `D0202` shows the contrast: the same text against the date cell for 4 March 2027 (the month-first ' +
      'reading) is FALSE. Control `D0203` TRUE. All 3 keys `Found`; Trade Date mismatches 1, All Match FALSE 1; no data issues.',
  },
  {
    id: 'DT-03',
    title: '`3/4/2027` text against a date cell for 3 April 2027',
    kind: 'engine',
    sheets: sheets(
      'DT-03',
      [TD, ['D0301', '3/4/2027'], ['D0302', d(CONTROL)]],
      [TD, ['D0301', d('2027-04-03')], ['D0302', d(CONTROL)]],
    ),
    runs: [{ name: 'DT-03', setup: setup('DT-03') }],
    outcome:
      'The text `3/4/2027` (one-digit day and month) is date-like and read day first as 3 April 2027; against the date cell for ' +
      '3 April 2027 it is TRUE. Control `D0302` TRUE. Both keys `Found`, every Match TRUE, no data issues.',
  },
  {
    id: 'DT-04',
    title: 'ISO `2027-03-15` and `15-Mar-2027` text against a date cell',
    kind: 'engine',
    sheets: sheets(
      'DT-04',
      [TD, ['D0401', '2027-03-15'], ['D0402', '15-Mar-2027'], ['D0403', d(CONTROL)]],
      [TD, ['D0401', d('2027-03-15')], ['D0402', d('2027-03-15')], ['D0403', d(CONTROL)]],
    ),
    runs: [{ name: 'DT-04', setup: setup('DT-04') }],
    outcome:
      'The ISO text `2027-03-15` (`D0401`) and the text `15-Mar-2027` (`d-mmm-yyyy`, `D0402`) are both date-like and read as ' +
      '15 March 2027; each against the date cell for 15 March 2027 is TRUE. Control `D0403` TRUE. All 3 keys `Found`, every ' +
      'Match TRUE, no data issues.',
  },
  {
    id: 'DT-05',
    title: 'A date with a time against the same date without one',
    kind: 'engine',
    sheets: sheets(
      'DT-05',
      [
        TD,
        ['D0501', '15/03/2027 14:30'],
        ['D0502', '2027-03-15T14:30:00'],
        ['D0503', d('2027-03-15T18:00')],
        ['D0504', d(CONTROL)],
      ],
      [TD, ['D0501', d('2027-03-15')], ['D0502', d('2027-03-15')], ['D0503', d('2027-03-15')], ['D0504', d(CONTROL)]],
    ),
    runs: [{ name: 'DT-05', setup: setup('DT-05') }],
    outcome:
      'Only the date part is compared; the time is ignored. Against the Reference date cell for 15 March 2027 (no time): `D0501` ' +
      'the text `15/03/2027 14:30` TRUE, `D0502` the text `2027-03-15T14:30:00` TRUE, and `D0503` a date-time cell for 15 March ' +
      '2027 18:00 (format `dd/mm/yyyy hh:mm`, displayed `15/03/2027 18:00`) TRUE. Control `D0504` TRUE. All 4 keys `Found`, ' +
      'every Match TRUE, no data issues.',
    notes:
      'C17 ruling: `D0503` is a date-time cell, whose serial is not a whole number (46461.75). The time 18:00 is chosen because ' +
      '.75 is exact in binary floating point, so the cell reads back as exactly 18:00 with no rounding question. Its original ' +
      'value is the date 2027-03-15 with time 18:00, displayed `15/03/2027 18:00` (C9). The text rows `D0501` and `D0502` use the ' +
      'two date-time forms §8.3 names.',
  },
  {
    id: 'DT-06',
    title: 'Dates one day apart, with Threshold 5',
    kind: 'engine',
    sheets: sheets(
      'DT-06',
      [['Trade ID', 'Trade Date', 'Notional'], ['D0601', d('2027-03-15'), n(1000000)], ['D0602', d(CONTROL), n(500000)]],
      [['Trade ID', 'Trade Date', 'Notional'], ['D0601', d('2027-03-16'), n(1000003)], ['D0602', d(CONTROL), n(500000)]],
    ),
    runs: [{ name: 'DT-06', setup: setup('DT-06', { compares: ['Trade Date', 'Notional'], threshold: 5 }) }],
    outcome:
      'Threshold 5; Compare Pairs `Trade Date` and `Notional`. `D0601`: date cells 15/03/2027 against 16/03/2027 are one day ' +
      '(one serial) apart, but Threshold does not apply to dates, which must match exactly: Trade Date FALSE. On the same row ' +
      'Notional 1000000 against 1000003 (difference 3 <= 5) is TRUE, showing that the Threshold is in force for numbers. Control ' +
      '`D0602` TRUE in both columns. Both keys `Found`; Trade Date mismatches 1, Notional mismatches 0, All Match FALSE 1; no ' +
      'data issues.',
  },
  {
    id: 'DT-07',
    title: 'A date cell for 15/03/2027 against the number 46461',
    kind: 'engine',
    sheets: sheets(
      'DT-07',
      [TD, ['D0701', d('2027-03-15')], ['D0702', d('2027-03-15')], ['D0703', d('2027-03-15')], ['D0704', d(CONTROL)]],
      [TD, ['D0701', n(46461)], ['D0702', '46461'], ['D0703', n(46462)], ['D0704', d(CONTROL)]],
    ),
    runs: [{ name: 'DT-07', setup: setup('DT-07') }],
    outcome:
      'When one value is date-like and the other a number, the number is read as an Excel date serial (`Reference.xlsx` uses the ' +
      '1900 system, in which 46461 is 15/03/2027). `D0701`: the date cell 15/03/2027 against the General number cell 46461 ' +
      '(displayed `46461`) TRUE. `D0702`: against the text `46461`, a number under §8.2 (C13), TRUE. `D0703`: against the ' +
      'number cell 46462 (16/03/2027) FALSE. Control `D0704` TRUE. All 4 keys `Found`; Trade Date mismatches 1, All Match FALSE ' +
      '1; no data issues.',
  },
  {
    id: 'DT-08',
    title: 'A date from a 1904 workbook against the same date from a 1900 workbook',
    kind: 'engine',
    sheets: {
      comparison: [{ name: 'DT-08', rows: [TD, ['D0801', d('2027-03-15')], ['D0802', d('2027-03-15')], ['D0803', d(CONTROL)]] }],
    },
    files: [
      {
        kind: 'xlsx',
        path: 'Dates 1904 DT-08.xlsx',
        date1904: true,
        sheets: [{ name: 'DT-08', rows: [TD, ['D0801', d('2027-03-15')], ['D0802', n(44999)], ['D0803', d(CONTROL)]] }],
      },
    ],
    runs: [{ name: 'DT-08', setup: setup('DT-08', { referenceFile: 'Dates 1904 DT-08.xlsx' }) }],
    outcome:
      'The Reference workbook `Dates 1904 DT-08.xlsx` uses the 1904 date system; `Comparison.xlsx` uses the 1900 system. `D0801`: ' +
      'the 1904 date cell for 15/03/2027 (serial 44999) against the 1900 date cell for 15/03/2027 (serial 46461) TRUE. `D0802`: ' +
      'beyond the §13 row, the General number cell 44999 in the 1904 workbook is read as a 1904-system serial (§8.3), so it is ' +
      '15/03/2027 and matches the 1900 date cell: TRUE (read as a 1900 serial it would be 14/03/2023). Control `D0803` (30/06/2027 ' +
      'date cells) TRUE. All 3 keys `Found`, every Match TRUE, no data issues.',
  },
  {
    id: 'DT-09',
    title: 'A date against non-date text (`TBC`)',
    kind: 'engine',
    sheets: sheets(
      'DT-09',
      [TD, ['D0901', d('2027-03-15')], ['D0902', '15/03/2027'], ['D0903', d(CONTROL)]],
      [TD, ['D0901', 'TBC'], ['D0902', 'TBC'], ['D0903', d(CONTROL)]],
    ),
    runs: [{ name: 'DT-09', setup: setup('DT-09') }],
    outcome:
      'A date-like value against text that is neither date-like nor a number is FALSE (§8 rule 3). `D0901`: the date cell ' +
      '15/03/2027 against `TBC` FALSE. `D0902`: the date-like text `15/03/2027` against `TBC` FALSE. Control `D0903` TRUE. All 3 ' +
      'keys `Found`; Trade Date mismatches 2, All Match FALSE 2; no data issues.',
  },
  {
    id: 'DT-10',
    title: '`31/02/2027` text against `31/02/2027` text',
    kind: 'engine',
    sheets: sheets(
      'DT-10',
      [TD, ['D1001', '31/02/2027'], ['D1002', '31/02/2027'], ['D1003', '31/02/2027'], ['D1004', d(CONTROL)]],
      [TD, ['D1001', '31/02/2027'], ['D1002', '31/2/2027'], ['D1003', d('2027-03-03')], ['D1004', d(CONTROL)]],
    ),
    runs: [{ name: 'DT-10', setup: setup('DT-10') }],
    outcome:
      '31 February does not exist, so `31/02/2027` is not date-like (and not a number): it is text. `D1001`: `31/02/2027` against ' +
      '`31/02/2027` compares as text (§8 rule 5), TRUE. Beyond the §13 row: `D1002`, `31/02/2027` against `31/2/2027` is a text ' +
      'comparison of different strings, FALSE; `D1003`, `31/02/2027` against the date cell 03/03/2027 (the date a rolling-over ' +
      'reader would make of it) is a date-like value against non-date text, FALSE (§8 rule 3). Control `D1004` TRUE. All 4 keys ' +
      '`Found`; Trade Date mismatches 2, All Match FALSE 2; no data issues.',
  },
];
