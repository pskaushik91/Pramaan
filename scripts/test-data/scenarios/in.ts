/**
 * Reading scenarios IN-04 to IN-21, IN-24 and IN-25 (SPEC §13, Inputs and reading).
 *
 * - CSV dialects (IN-04 to IN-07, IN-24): the CSV is the Comparison side and a sheet of the same data in
 *   `Reference.xlsx` (named after the scenario) is the Reference side, so a correct read gives every key
 *   `Found` with every Match TRUE.
 * - Workbook features (IN-11 to IN-21): one small sheet per scenario in `Comparison.xlsx` and
 *   `Reference.xlsx`, except IN-15, whose Reference side is `Dates 1904.xlsx`.
 * - Folder listing (IN-08 to IN-10, IN-25): kind `ui`; their run reuses the `Main` Setup. The clutter files
 *   and `Corrupt.xlsx` come from `specialFiles()`; `Protected.xlsx` is owned here.
 *
 * Expected results are in `test-data/expected/IN-*.json`, worked out by hand.
 */
import type { CellValue, FileSpec, Scenario, SheetData } from '../model';
import type { SetupFile } from '../setup-schema';
import { mainXlsxSetup } from './main';

// ---------------------------------------------------------------- helpers

/** A number cell in General format (Excel shows its shortest form). */
const n = (value: number): CellValue => ({ number: value });
/** A number cell in format `#,##0.00`. */
const amount = (value: number): CellValue => ({ number: value, format: '#,##0.00' });
/** A date cell, format `dd/mm/yyyy`. */
const d = (iso: string): CellValue => ({ date: iso });

const sheet = (name: string, rows: CellValue[][], extra: Omit<SheetData, 'name' | 'rows'> = {}): SheetData => ({
  name,
  rows,
  ...extra,
});

interface SideRef {
  file: string;
  sheet: string;
}

/**
 * A Setup with SPEC §13 defaults (Threshold 0, Ignore sign off, no aggregation, Exclude). Every scenario here
 * uses the same header names on both sides, so each pair is given once.
 */
function setup(comparison: SideRef, reference: SideRef, keys: string[], compares: string[]): SetupFile {
  return {
    format: 'pramaan-setup',
    formatVersion: 1,
    comparison: { ...comparison, aggregation: 'None', duplicateHandling: 'Exclude' },
    reference: { ...reference, aggregation: 'None', duplicateHandling: 'Exclude' },
    keyPairs: keys.map((h) => ({ comparison: h, reference: h })),
    comparePairs: compares.map((h) => ({ comparison: h, reference: h, function: null })),
    threshold: 0,
    ignoreSign: false,
  };
}

const xlsx = (id: string): { comparison: SideRef; reference: SideRef } => ({
  comparison: { file: 'Comparison.xlsx', sheet: id },
  reference: { file: 'Reference.xlsx', sheet: id },
});

/** A CSV FileSpec; the sheet name is the file name without extension (C2). */
function csv(
  path: string,
  rows: string[][],
  dialect: Partial<Pick<Extract<FileSpec, { kind: 'csv' }>, 'delimiter' | 'encoding' | 'lineEnding'>> = {},
): Extract<FileSpec, { kind: 'csv' }> {
  return {
    kind: 'csv',
    path,
    rows,
    delimiter: dialect.delimiter ?? ',',
    encoding: dialect.encoding ?? 'utf-8',
    lineEnding: dialect.lineEnding ?? '\r\n',
    trailingLineEnding: true,
  };
}

const csvSide = (path: string): SideRef => ({ file: path, sheet: path.replace(/\.csv$/, '') });

// ---------------------------------------------------------------- CSV dialects

// IN-04: semicolon-delimited. One Notional holds thousands-separator commas, so the comma count differs
// between records while every record has exactly 3 semicolons.
const semicolonRows: string[][] = [
  ['Trade ID', 'Book', 'Notional', 'Counterparty'],
  ['T2001', 'FX-LDN', '1,250,000.00', 'Barclays'],
  ['T2002', 'IR-LDN', '750000.00', 'HSBC'],
  ['T2003', 'FX-LDN', '980000.50', 'BNP Paribas'],
];
const in04Reference = sheet('IN-04', [
  ['Trade ID', 'Book', 'Notional', 'Counterparty'],
  ['T2001', 'FX-LDN', amount(1250000), 'Barclays'],
  ['T2002', 'IR-LDN', amount(750000), 'HSBC'],
  ['T2003', 'FX-LDN', amount(980000.5), 'BNP Paribas'],
]);

// IN-05: Windows-1252. `é` is byte 0xE9 and `ü` byte 0xFC, which are invalid UTF-8 here, so strict UTF-8
// decoding fails and the Windows-1252 fallback applies. All accented letters are precomposed (NFC).
// `’` (U+2019) is byte 0x92, in the 0x80-0x9F block where Windows-1252 and ISO-8859-1 differ (ISO-8859-1
// would decode it as the control character U+0092), so only a true Windows-1252 decode matches the Reference.
// WHATWG `TextDecoder('iso-8859-1')` is itself Windows-1252, so the byte catches byte-wise Latin-1 decoders
// (Node `Buffer` 'latin1', `String.fromCharCode` per byte, SheetJS codepage paths), not that label.
const windows1252Rows: string[][] = [
  ['Trade ID', 'Counterparty', 'City', 'Notional'],
  ['T3001', 'Société Générale', 'Paris', '500000'],
  ['T3002', 'Crédit Agricole', 'Paris', '250000'],
  ['T3003', 'Banque d\u2019Escompte', 'Zürich', '1000000'],
];
const in05Reference = sheet('IN-05', [
  ['Trade ID', 'Counterparty', 'City', 'Notional'],
  ['T3001', 'Société Générale', 'Paris', n(500000)],
  ['T3002', 'Crédit Agricole', 'Paris', n(250000)],
  ['T3003', 'Banque d\u2019Escompte', 'Zürich', n(1000000)],
]);

// IN-06: UTF-8 with a BOM (the writer prepends EF BB BF). `Trade ID` is the first header and the Key Pair.
const bomRows: string[][] = [
  ['Trade ID', 'Book', 'Counterparty', 'Notional'],
  ['T4001', 'FX-LDN', 'Société Générale', '100000'],
  ['T4002', 'IR-LDN', 'HSBC', '200000'],
  ['T4003', 'EQ-HKG', 'Nomura', '300000'],
];
const in06Reference = sheet('IN-06', [
  ['Trade ID', 'Book', 'Counterparty', 'Notional'],
  ['T4001', 'FX-LDN', 'Société Générale', n(100000)],
  ['T4002', 'IR-LDN', 'HSBC', n(200000)],
  ['T4003', 'EQ-HKG', 'Nomura', n(300000)],
]);

// IN-07: raw text. Every Trade ID is 5 characters, so no key is padded and the displayed key shows the
// original text; `03/04/2027` is day first.
const rawTextRows: string[][] = [
  ['Trade ID', 'Trade Date', 'Notional'],
  ['00123', '03/04/2027', '500000'],
  ['00456', '15/04/2027', '750000'],
  ['00789', '30/04/2027', '125000'],
];
const in07Reference = sheet('IN-07', [
  ['Trade ID', 'Trade Date', 'Notional'],
  ['00123', d('2027-04-03'), n(500000)],
  ['00456', d('2027-04-15'), n(750000)],
  ['00789', d('2027-04-30'), n(125000)],
]);

// IN-24: the same rows with CRLF, LF and CR-only line endings (each with a final line ending).
const lineEndingRows: string[][] = [
  ['Trade ID', 'Book', 'Notional', 'Counterparty'],
  ['T5001', 'FX-LDN', '100000', 'Barclays'],
  ['T5002', 'IR-LDN', '250000', 'HSBC'],
  ['T5003', 'EQ-HKG', '75000', 'UBS'],
  ['T5004', 'FX-LDN', '500000', 'Citibank'],
];
const in24Reference = sheet('IN-24', [
  ['Trade ID', 'Book', 'Notional', 'Counterparty'],
  ['T5001', 'FX-LDN', n(100000), 'Barclays'],
  ['T5002', 'IR-LDN', n(250000), 'HSBC'],
  ['T5003', 'EQ-HKG', n(75000), 'UBS'],
  ['T5004', 'FX-LDN', n(500000), 'Citibank'],
]);

// ---------------------------------------------------------------- workbook features

const TNC = ['Trade ID', 'Notional', 'Counterparty'];

// IN-11: formulas with cached values in both compare columns (rows 2-4); row 5 is a plain control row.
const in11Comparison = sheet('IN-11', [
  TNC,
  ['T6001', { formula: '500*2000', result: 1000000 }, { formula: '"Barc"&"lays"', result: 'Barclays' }],
  ['T6002', { formula: 'SUM(250000,500000)', result: 750000 }, 'HSBC'],
  ['T6003', n(300000), { formula: 'UPPER("ubs")', result: 'UBS' }],
  ['T6004', n(450000), 'Citibank'],
]);
const in11Reference = sheet('IN-11', [
  TNC,
  ['T6001', n(1000000), 'Barclays'],
  ['T6002', n(750000), 'HSBC'],
  ['T6003', n(300000), 'UBS'],
  ['T6004', n(450000), 'Citibank'],
]);

// IN-12: Notional formulas without a cached value on rows 3 and 4; row 2 is the control row.
const in12Comparison = sheet('IN-12', [
  TNC,
  ['T7001', n(1000000), 'Barclays'],
  ['T7002', { formula: 'B2*0.5' }, 'HSBC'],
  ['T7003', { formula: 'B2*0.25' }, 'UBS'],
]);
const in12Reference = sheet('IN-12', [
  TNC,
  ['T7001', n(1000000), 'Barclays'],
  ['T7002', null, 'HSBC'], // blank: blank vs blank is TRUE
  ['T7003', n(0), 'UBS'], // 0: blank vs 0 is FALSE (§8.4)
]);

// IN-13: Comparison rows 3 and 5 hidden inside an autoFilter range; Reference row 4 hidden.
const in13Comparison = sheet(
  'IN-13',
  [
    TNC,
    ['T8101', n(1000000), 'Barclays'],
    ['T8102', n(2000000), 'HSBC'],
    ['T8103', n(1500000), 'UBS'],
    ['T8104', n(500000), 'Nomura'],
    ['T8105', n(750000), 'Citibank'],
  ],
  { hiddenRows: [3, 5], autoFilter: 'A1:C6' },
);
const in13Reference = sheet(
  'IN-13',
  [
    TNC,
    ['T8101', n(1000000), 'Barclays'],
    ['T8102', n(2000000), 'HSBC'],
    ['T8103', n(1500000), 'UBS'],
    ['T8104', n(500000), 'Nomura'],
    ['T8105', n(750000), 'Citibank'],
  ],
  { hiddenRows: [4] },
);

// IN-14: Comparison row 3 is empty and row 5 holds only spaces; Reference row 4 is empty.
const in14Comparison = sheet('IN-14', [
  TNC,
  ['T8201', n(1000000), 'Barclays'],
  [null, null, null],
  ['T8202', n(2000000), 'HSBC'],
  ['   ', ' ', '  '],
  ['T8203', n(500000), 'UBS'],
]);
const in14Reference = sheet('IN-14', [
  TNC,
  ['T8201', n(1000000), 'Barclays'],
  ['T8202', n(2000000), 'HSBC'],
  [null, null, null],
  ['T8203', n(500000), 'UBS'],
]);

// IN-15: the same date cells in a 1900-system sheet (Comparison) and a 1904-system workbook (Reference).
const in15Rows = (): CellValue[][] => [
  ['Trade ID', 'Trade Date', 'Settlement Date', 'Notional'],
  ['T8301', d('2027-03-15'), d('2027-03-17'), n(1000000)],
  ['T8302', d('2028-02-29'), d('2028-03-02'), n(2000000)],
  ['T8303', d('2027-12-31'), d('2028-01-04'), n(500000)],
];
const in15Comparison = sheet('IN-15', in15Rows());

// IN-16: Counterparty C2:C4 merged (value `Barclays`); Counterparty is a compare column.
const in16Comparison = sheet(
  'IN-16',
  [
    TNC,
    ['T8401', n(1000000), 'Barclays'],
    ['T8402', n(2000000), null],
    ['T8403', n(1500000), null],
    ['T8404', n(750000), 'HSBC'],
  ],
  { merges: ['C2:C4'] },
);
const in16Reference = sheet('IN-16', [
  TNC,
  ['T8401', n(1000000), 'Barclays'],
  ['T8402', n(2000000), 'Barclays'],
  ['T8403', n(1500000), 'Barclays'],
  ['T8404', n(750000), 'HSBC'],
]);

// IN-17: Book B2:B4 merged (value `FX-LDN`); Book is the second Key Pair.
const in17Comparison = sheet(
  'IN-17',
  [
    ['Trade ID', 'Book', 'Notional'],
    ['T8501', 'FX-LDN', n(1000000)],
    ['T8502', null, n(2000000)],
    ['T8503', null, n(1500000)],
    ['T8504', 'IR-LDN', n(750000)],
  ],
  { merges: ['B2:B4'] },
);
const in17Reference = sheet('IN-17', [
  ['Trade ID', 'Book', 'Notional'],
  ['T8501', 'FX-LDN', n(1000000)],
  ['T8502', 'FX-LDN', n(2000000)],
  ['T8503', 'FX-LDN', n(1500000)],
  ['T8504', 'IR-LDN', n(750000)],
]);

// IN-18: Desk D2:D4 merged (value `Rates Desk`); Desk is in no pair.
const in18Comparison = sheet(
  'IN-18',
  [
    [...TNC, 'Desk'],
    ['T8601', n(1000000), 'Barclays', 'Rates Desk'],
    ['T8602', n(2000000), 'HSBC', null],
    ['T8603', n(1500000), 'UBS', null],
    ['T8604', n(750000), 'Citibank', 'FX Desk'],
  ],
  { merges: ['D2:D4'] },
);
const in18Reference = sheet('IN-18', [
  [...TNC, 'Desk'],
  ['T8601', n(1000000), 'Barclays', 'Rates Desk'],
  ['T8602', n(2000000), 'HSBC', 'Rates Desk'],
  ['T8603', n(1500000), 'UBS', 'Rates Desk'],
  ['T8604', n(750000), 'Citibank', 'FX Desk'],
]);

// IN-19: row 1 empty; the headers are in row 2 instead.
const in19Comparison = sheet('IN-19', [
  [],
  TNC,
  ['T8701', n(1000000), 'Barclays'],
  ['T8702', n(2000000), 'HSBC'],
  ['T8703', n(500000), 'UBS'],
]);
const in19Reference = sheet('IN-19', [
  TNC,
  ['T8701', n(1000000), 'Barclays'],
  ['T8702', n(2000000), 'HSBC'],
  ['T8703', n(500000), 'UBS'],
]);

// IN-20: row 1 has a group heading `Trade Details` merged over B1:D1; the pairs use A1, E1 and F1.
const in20Comparison = sheet(
  'IN-20',
  [
    ['Trade ID', 'Trade Details', null, null, 'Counterparty', 'Notional'],
    ['T8801', 'FX-LDN', 'USD', 'EMEA', 'Barclays', n(1000000)],
    ['T8802', 'IR-LDN', 'GBP', 'EMEA', 'HSBC', n(2000000)],
    ['T8803', 'EQ-HKG', 'HKD', 'APAC', 'Nomura', n(500000)],
  ],
  { merges: ['B1:D1'] },
);
const in20Reference = sheet('IN-20', [
  ['Trade ID', 'Counterparty', 'Notional'],
  ['T8801', 'Barclays', n(1000000)],
  ['T8802', 'HSBC', n(2000000)],
  ['T8803', 'Nomura', n(500000)],
]);

// IN-21: `Notional` appears twice in row 1 of the Comparison sheet (B1 and D1).
const in21Comparison = sheet('IN-21', [
  ['Trade ID', 'Notional', 'Counterparty', 'Notional'],
  ['T8901', n(1000000), 'Barclays', n(1000000)],
  ['T8902', n(2000000), 'HSBC', n(2000000)],
  ['T8903', n(500000), 'UBS', n(500000)],
]);
const in21Reference = sheet('IN-21', [
  TNC,
  ['T8901', n(1000000), 'Barclays'],
  ['T8902', n(2000000), 'HSBC'],
  ['T8903', n(500000), 'UBS'],
]);

// ---------------------------------------------------------------- folder listing

const protectedWorkbook: FileSpec = {
  kind: 'xlsx',
  path: 'Protected.xlsx',
  password: 'pramaan',
  sheets: [
    sheet('IN-08', [
      ['Trade ID', 'Book', 'Notional'],
      ['P1001', 'FX-LDN', n(1000000)],
      ['P1002', 'IR-LDN', n(500000)],
    ]),
  ],
};

const LISTING_NOTE =
  'The `folderListing` lists name the files this scenario is about plus `Comparison.xlsx` and `Reference.xlsx` as a minimum: ' +
  'the folder holds other files that are not enumerated (`listed` = shown and selectable; `unreadable` = shown, marked ' +
  '"Can\'t read this file", not selectable; `notListed` = absent). Run `IN-xx` reuses the `Main` Setup, because every scenario needs a run.';

// ---------------------------------------------------------------- scenarios

export const inScenarios: Scenario[] = [
  {
    id: 'IN-04',
    title: 'Semicolon-delimited CSV',
    kind: 'engine',
    sheets: { reference: [in04Reference] },
    files: [csv('Semicolon.csv', semicolonRows, { delimiter: ';' })],
    runs: [{ name: 'IN-04', setup: setup(csvSide('Semicolon.csv'), { file: 'Reference.xlsx', sheet: 'IN-04' }, ['Trade ID'], ['Book', 'Notional', 'Counterparty']) }],
    outcome:
      'The delimiter `;` is detected and every record splits into 4 columns, including `T2001;FX-LDN;1,250,000.00;Barclays`, whose ' +
      'Notional holds commas. All 3 keys `Found`, every Match TRUE: Notional `1,250,000.00` reads as 1250000 (the last `,` is before ' +
      'the last `.` and is followed by 3 digits, so it is not a decimal comma) and equals the Reference number 1,250,000.00. No data issues.',
  },
  {
    id: 'IN-05',
    title: 'Windows-1252 CSV with accented text (e.g. `Société`)',
    kind: 'engine',
    sheets: { reference: [in05Reference] },
    files: [csv('Windows-1252.csv', windows1252Rows, { encoding: 'windows-1252' })],
    runs: [
      { name: 'IN-05', setup: setup(csvSide('Windows-1252.csv'), { file: 'Reference.xlsx', sheet: 'IN-05' }, ['Trade ID'], ['Counterparty', 'City', 'Notional']) },
    ],
    outcome:
      'Strict UTF-8 decoding fails and the Windows-1252 fallback decodes `Société Générale`, `Crédit Agricole`, `Banque d\u2019Escompte` ' +
      'and `Zürich` correctly; they equal the Reference text, so all 3 keys are `Found` with every Match TRUE. No data issues.',
    notes:
      'Every accented letter is precomposed (NFC) in both files; `é` is byte 0xE9 and `ü` 0xFC in the CSV. The right single quotation ' +
      'mark in `Banque d\u2019Escompte` (U+2019) is byte 0x92, which Windows-1252 and ISO-8859-1 decode differently (ISO-8859-1 gives ' +
      'the control character U+0092), so the T3003 Counterparty Match is TRUE only under a true Windows-1252 decode. ' +
      'WHATWG `TextDecoder(\'iso-8859-1\')` already decodes as Windows-1252, so the byte catches byte-wise Latin-1 ' +
      'decoders (Node `Buffer` \'latin1\', `String.fromCharCode` per byte, SheetJS codepage paths), not that label.',
  },
  {
    id: 'IN-06',
    title: 'UTF-8 CSV with a BOM',
    kind: 'engine',
    sheets: { reference: [in06Reference] },
    files: [csv('UTF-8 BOM.csv', bomRows, { encoding: 'utf-8-bom' })],
    runs: [
      { name: 'IN-06', setup: setup(csvSide('UTF-8 BOM.csv'), { file: 'Reference.xlsx', sheet: 'IN-06' }, ['Trade ID'], ['Book', 'Counterparty', 'Notional']) },
    ],
    outcome:
      'The first header is `Trade ID` without the BOM, so the Key Pair `Trade ID` = `Trade ID` validates; all 3 keys `Found` with every ' +
      'Match TRUE (`Société Générale` decoded as UTF-8). No data issues.',
    notes:
      'Header matching trims, and JavaScript `trim()` also removes U+FEFF, so a BOM left in the first header would not show ' +
      'in the results. `expected/IN-06.json` therefore also pins the raw header row with a `headers` assertion: after ' +
      'exactly one BOM is stripped, the first header is exactly `Trade ID`.',
  },
  {
    id: 'IN-07',
    title: 'CSV containing `00123` and `03/04/2027`',
    kind: 'engine',
    sheets: { reference: [in07Reference] },
    files: [csv('Raw Text.csv', rawTextRows)],
    runs: [{ name: 'IN-07', setup: setup(csvSide('Raw Text.csv'), { file: 'Reference.xlsx', sheet: 'IN-07' }, ['Trade ID'], ['Trade Date', 'Notional']) }],
    outcome:
      'The key `00123` keeps its zeros: its displayed key is `00123` (displayed keys use original values without padding, so a reader ' +
      'that turned it into 123 would show `123`). Trade Date `03/04/2027` is 3 April 2027 (day first) and matches the Reference date ' +
      'cell 03/04/2027 (2027-04-03). All 3 keys `Found`, every Match TRUE; the CSV values stay text in the results. No data issues.',
  },
  {
    id: 'IN-08',
    title: 'Password-protected workbook',
    kind: 'ui',
    files: [protectedWorkbook],
    runs: [{ name: 'IN-08', setup: mainXlsxSetup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      '`Protected.xlsx` (password `pramaan`) is listed marked "Can\'t read this file" and cannot be selected as the Comparison or ' +
      'Reference file, in both folder modes. Run `IN-08` (the `Main` Setup) gives the same results as run `Main`.',
    notes: LISTING_NOTE,
  },
  {
    id: 'IN-09',
    title: 'Corrupt workbook',
    kind: 'ui',
    runs: [{ name: 'IN-09', setup: mainXlsxSetup() }],
    uses: ['Corrupt.xlsx', 'Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      '`Corrupt.xlsx` (a valid workbook cut off after 512 bytes) is listed marked "Can\'t read this file" and cannot be selected, in both ' +
      'folder modes. Run `IN-09` (the `Main` Setup) gives the same results as run `Main`.',
    notes: LISTING_NOTE,
  },
  {
    id: 'IN-10',
    title: '`~$` lock file in the folder',
    kind: 'ui',
    runs: [{ name: 'IN-10', setup: mainXlsxSetup() }],
    uses: ['~$Comparison.xlsx', 'Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      '`~$Comparison.xlsx` is not listed (not even as unreadable) in either folder mode; `Comparison.xlsx` is listed. Run `IN-10` ' +
      '(the `Main` Setup) gives the same results as run `Main`.',
    notes: LISTING_NOTE,
  },
  {
    id: 'IN-11',
    title: 'Formula cells with cached values',
    kind: 'engine',
    sheets: { comparison: [in11Comparison], reference: [in11Reference] },
    runs: [{ name: 'IN-11', setup: setup(xlsx('IN-11').comparison, xlsx('IN-11').reference, ['Trade ID'], ['Notional', 'Counterparty']) }],
    outcome:
      'The cached values are used: `=500*2000` → 1000000, `=SUM(250000,500000)` → 750000, `="Barc"&"lays"` → `Barclays`, ' +
      '`=UPPER("ubs")` → `UBS`. They equal the Reference values, so all 4 keys are `Found` with every Match TRUE. No data issues.',
  },
  {
    id: 'IN-12',
    title: 'Formula cell without a cached value, in a compare column',
    kind: 'engine',
    sheets: { comparison: [in12Comparison], reference: [in12Reference] },
    runs: [{ name: 'IN-12', setup: setup(xlsx('IN-12').comparison, xlsx('IN-12').reference, ['Trade ID'], ['Notional', 'Counterparty']) }],
    outcome:
      'Comparison Notional on rows 3 (`=B2*0.5`) and 4 (`=B2*0.25`) has no cached value: each is blank and records a ' +
      '`Formula without cached value` data issue (2 in all). `T7002` Notional blank vs Reference blank is TRUE; `T7003` Notional ' +
      'blank vs Reference 0 is FALSE (blank vs 0, §8.4), so All Match is FALSE for `T7003` only. Control `T7001` all TRUE.',
    notes:
      'A formula cell without a cached value is represented as `blank` (C9), both as the prepared value and as the data issue\'s value. ' +
      'The Reference 0 shows the cell is not read as 0 (SheetJS reports such a cell as a stub with `v: 0`; it must be read as blank).',
  },
  {
    id: 'IN-13',
    title: 'Hidden rows and filtered rows',
    kind: 'engine',
    sheets: { comparison: [in13Comparison], reference: [in13Reference] },
    runs: [{ name: 'IN-13', setup: setup(xlsx('IN-13').comparison, xlsx('IN-13').reference, ['Trade ID'], ['Notional', 'Counterparty']) }],
    outcome:
      'Hidden and filtered rows are included: all 5 rows on each side are compared (Comparison rows 3 and 5 are hidden inside the ' +
      'autoFilter range `A1:C6`; Reference row 4 is hidden). All 5 keys `Found`, every Match TRUE. The Summary notes that all rows ' +
      'were included, whether hidden or filtered.',
    notes:
      'ExcelJS writes the autoFilter range but no filter criteria, so the "filtered" rows are hidden rows inside the autoFilter range, ' +
      'which is how Excel stores rows a filter hides.',
  },
  {
    id: 'IN-14',
    title: 'Empty rows, including one between data rows',
    kind: 'engine',
    sheets: { comparison: [in14Comparison], reference: [in14Reference] },
    runs: [{ name: 'IN-14', setup: setup(xlsx('IN-14').comparison, xlsx('IN-14').reference, ['Trade ID'], ['Notional', 'Counterparty']) }],
    outcome:
      'Comparison rows 3 (empty) and 5 (only spaces) and Reference row 4 (empty) are skipped and not counted: 3 source rows per side, ' +
      'row numbers unchanged (C1). All 3 keys `Found`, every Match TRUE; no `Blank key` issue for the skipped rows.',
  },
  {
    id: 'IN-15',
    title: 'Workbook using the 1904 date system',
    kind: 'engine',
    sheets: { comparison: [in15Comparison] },
    files: [{ kind: 'xlsx', path: 'Dates 1904.xlsx', date1904: true, sheets: [sheet('IN-15', in15Rows())] }],
    runs: [
      {
        name: 'IN-15',
        setup: setup({ file: 'Comparison.xlsx', sheet: 'IN-15' }, { file: 'Dates 1904.xlsx', sheet: 'IN-15' }, ['Trade ID'], ['Trade Date', 'Settlement Date', 'Notional']),
      },
    ],
    outcome:
      'The Reference workbook `Dates 1904.xlsx` uses the 1904 date system; its date cells read as the same dates as the 1900-system ' +
      'Comparison sheet (e.g. 15/03/2027, and the leap day 29/02/2028). All 3 keys `Found`, every Match TRUE. No data issues.',
  },
  {
    id: 'IN-16',
    title: 'Vertical merged range in a compare column',
    kind: 'engine',
    sheets: { comparison: [in16Comparison], reference: [in16Reference] },
    runs: [{ name: 'IN-16', setup: setup(xlsx('IN-16').comparison, xlsx('IN-16').reference, ['Trade ID'], ['Notional', 'Counterparty']) }],
    outcome:
      'The merged range `C2:C4` (Counterparty) is filled: rows 2, 3 and 4 all hold `Barclays`, matching the Reference, so all 4 keys ' +
      'are `Found` with every Match TRUE. One `Merged cell in compare column` data issue: Comparison, rows 2-4, Counterparty, `Barclays`.',
  },
  {
    id: 'IN-17',
    title: 'Merged range in a key column',
    kind: 'engine',
    sheets: { comparison: [in17Comparison], reference: [in17Reference] },
    runs: [{ name: 'IN-17', setup: setup(xlsx('IN-17').comparison, xlsx('IN-17').reference, ['Trade ID', 'Book'], ['Notional']) }],
    outcome:
      'The merged range `B2:B4` (Book, a Key Pair column) is filled before keys are built, so rows 3 and 4 have keys ' +
      '`T8502|FX-LDN` and `T8503|FX-LDN` (not partly blank). All 4 keys `Found`, every Match TRUE. No data issues.',
  },
  {
    id: 'IN-18',
    title: 'Merged range in a column used in no pair',
    kind: 'engine',
    sheets: { comparison: [in18Comparison], reference: [in18Reference] },
    runs: [{ name: 'IN-18', setup: setup(xlsx('IN-18').comparison, xlsx('IN-18').reference, ['Trade ID'], ['Notional', 'Counterparty']) }],
    outcome:
      'The merged range `D2:D4` (Desk, in no pair) is filled with `Rates Desk` on rows 2-4 and records no data issue. ' +
      'All 4 keys `Found`, every Match TRUE.',
  },
  {
    id: 'IN-19',
    title: 'Sheet with an empty row 1',
    kind: 'engine',
    sheets: { comparison: [in19Comparison], reference: [in19Reference] },
    runs: [{ name: 'IN-19', setup: setup(xlsx('IN-19').comparison, xlsx('IN-19').reference, ['Trade ID'], ['Notional', 'Counterparty']) }],
    outcome:
      'The run is blocked with "Row 1 of IN-19 is empty. Row 1 must hold the column headers." under the Comparison sheet. ' +
      'Only this failure is reported for the sheet (not its pair headers as missing).',
    notes:
      'The headers sit in row 2, so the sheet\'s used range starts at A2; the header row is still row 1, which is empty. ' +
      'The Reference sheet and the rest of the Setup are valid.',
  },
  {
    id: 'IN-20',
    title: 'Sheet with merged cells in row 1',
    kind: 'engine',
    sheets: { comparison: [in20Comparison], reference: [in20Reference] },
    runs: [{ name: 'IN-20', setup: setup(xlsx('IN-20').comparison, xlsx('IN-20').reference, ['Trade ID'], ['Counterparty', 'Notional']) }],
    outcome:
      'The run is blocked with "Row 1 of IN-20 has merged cells (B1:D1). Row 1 must be a single row of column headers." under the ' +
      'Comparison sheet. Only this failure is reported for the sheet.',
    notes: 'The Setup uses only headers outside the merged range (`Trade ID` A1, `Counterparty` E1, `Notional` F1); the Reference sheet is valid.',
  },
  {
    id: 'IN-21',
    title: 'Header that appears twice in row 1, selected in a pair',
    kind: 'engine',
    sheets: { comparison: [in21Comparison], reference: [in21Reference] },
    runs: [{ name: 'IN-21', setup: setup(xlsx('IN-21').comparison, xlsx('IN-21').reference, ['Trade ID'], ['Notional', 'Counterparty']) }],
    outcome:
      '`Notional` is in row 1 of the Comparison sheet `IN-21` twice (B1 and D1) and is selected in Compare Pair 1, so validation ' +
      'fails for Compare Pairs row 1, naming the sheet `IN-21` and the header `Notional`; the run is blocked.',
  },
  {
    id: 'IN-24',
    title: 'CSV files with CRLF, LF and CR-only line endings',
    kind: 'engine',
    sheets: { reference: [in24Reference] },
    files: [
      csv('Line endings CRLF.csv', lineEndingRows, { lineEnding: '\r\n' }),
      csv('Line endings LF.csv', lineEndingRows, { lineEnding: '\n' }),
      csv('Line endings CR.csv', lineEndingRows, { lineEnding: '\r' }),
    ],
    runs: [
      { name: 'IN-24-crlf', setup: setup(csvSide('Line endings CRLF.csv'), { file: 'Reference.xlsx', sheet: 'IN-24' }, ['Trade ID'], ['Book', 'Notional', 'Counterparty']) },
      { name: 'IN-24-lf', setup: setup(csvSide('Line endings LF.csv'), { file: 'Reference.xlsx', sheet: 'IN-24' }, ['Trade ID'], ['Book', 'Notional', 'Counterparty']) },
      { name: 'IN-24-cr', setup: setup(csvSide('Line endings CR.csv'), { file: 'Reference.xlsx', sheet: 'IN-24' }, ['Trade ID'], ['Book', 'Notional', 'Counterparty']) },
    ],
    outcome:
      'All three files read as the same 4 data records (records 2-5) with 4 columns each; the final line ending adds no record (C18). ' +
      'Runs `IN-24-lf` and `IN-24-cr` give the same results as `IN-24-crlf`: all 4 keys `Found`, every Match TRUE, no data issues.',
  },
  {
    id: 'IN-25',
    title: 'A `.DS_Store` file, a `._Comparison.xlsx` file and a subfolder with a spreadsheet in the folder',
    kind: 'ui',
    runs: [{ name: 'IN-25', setup: mainXlsxSetup() }],
    uses: ['.DS_Store', '._Comparison.xlsx', 'Archive/Old Comparison.xlsx', 'Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'None of `.DS_Store`, `._Comparison.xlsx` and `Archive/Old Comparison.xlsx` is listed (not even as unreadable), in either folder ' +
      'mode; in read-only folder mode the browser passes the subfolder file, and the app ignores it. Run `IN-25` (the `Main` Setup) ' +
      'gives the same results as run `Main`.',
    notes: LISTING_NOTE,
  },
];
