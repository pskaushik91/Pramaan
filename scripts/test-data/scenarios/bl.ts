/**
 * Blank, mixed and error value scenarios BL-01 to BL-07 (SPEC §13, Blank, mixed and error values; SPEC §8 order of
 * rules, §8.2 placeholders, §8.4).
 *
 * One small sheet per scenario in `Comparison.xlsx` and `Reference.xlsx`, named after the scenario ID, except BL-07,
 * whose Comparison side is the CSV `Errors.csv` (comma, UTF-8, CRLF; every value text, C9) against sheet `BL-07` of
 * `Reference.xlsx`. Every sheet has the Key Pair `Trade ID` (5 characters on every row, so no key is padded) and the
 * Compare Pair `Notional`, with the same headers on both sides. Each case the §13 row names sits on its own key row,
 * and every sheet has a clean control row (`B..` + the number 750000 on both sides). Every Setup uses the §13
 * defaults (Threshold 0, Ignore sign off, no aggregation, Exclude).
 *
 * "X against Y" in a §13 row means the Comparison value X against the Reference value Y. `null` is an empty cell.
 *
 * Expected results are in `test-data/expected/BL-*.json`, worked out by hand.
 */
import type { CellValue, ExcelErrorCode, FileSpec, Scenario, SheetData } from '../model';
import type { SetupFile } from '../setup-schema';

// ---------------------------------------------------------------- helpers

/** A number cell in General format (Excel shows its shortest form). */
const n = (value: number): CellValue => ({ number: value });
/** An Excel error cell. */
const e = (error: ExcelErrorCode): CellValue => ({ error });

/** The same sheet name in both workbooks: the scenario ID. */
function sheets(id: string, comparison: CellValue[][], reference: CellValue[][]): { comparison: SheetData[]; reference: SheetData[] } {
  return { comparison: [{ name: id, rows: comparison }], reference: [{ name: id, rows: reference }] };
}

/** A Setup with SPEC §13 defaults, Key Pair `Trade ID`, Compare Pair `Notional`. */
function setup(comparison: { file: string; sheet: string }, reference: { file: string; sheet: string }): SetupFile {
  return {
    format: 'pramaan-setup',
    formatVersion: 1,
    comparison: { ...comparison, aggregation: 'None', duplicateHandling: 'Exclude' },
    reference: { ...reference, aggregation: 'None', duplicateHandling: 'Exclude' },
    keyPairs: [{ comparison: 'Trade ID', reference: 'Trade ID' }],
    comparePairs: [{ comparison: 'Notional', reference: 'Notional', function: null }],
    threshold: 0,
    ignoreSign: false,
  };
}

/** A Setup on `Comparison.xlsx` / `Reference.xlsx`, sheet `id` on both sides. */
const xlsxSetup = (id: string): SetupFile => setup({ file: 'Comparison.xlsx', sheet: id }, { file: 'Reference.xlsx', sheet: id });

const TN = ['Trade ID', 'Notional'];
const CONTROL = n(750000);

/** BL-07: comma-delimited UTF-8 CSV with CRLF line endings and a final line ending; sheet name `Errors` (C2). */
const errorsCsv: Extract<FileSpec, { kind: 'csv' }> = {
  kind: 'csv',
  path: 'Errors.csv',
  rows: [TN, ['B0701', '#N/A'], ['B0702', '750000']],
  delimiter: ',',
  encoding: 'utf-8',
  lineEnding: '\r\n',
  trailingLineEnding: true,
};

// ---------------------------------------------------------------- scenarios

export const blScenarios: Scenario[] = [
  {
    id: 'BL-01',
    title: 'Blank against blank',
    kind: 'engine',
    sheets: sheets(
      'BL-01',
      [TN, ['B0101', null], ['B0102', '   '], ['B0103', CONTROL]],
      [TN, ['B0101', null], ['B0102', null], ['B0103', CONTROL]],
    ),
    runs: [{ name: 'BL-01', setup: xlsxSetup('BL-01') }],
    outcome:
      '`B0101`: an empty Notional cell against an empty cell, TRUE (§8 rule 2). Beyond the §13 row, `B0102`: a text cell holding ' +
      'only three spaces is blank too, so against an empty cell it is TRUE. Control `B0103` TRUE. All 3 keys `Found` (each row ' +
      'has its key, so none is an empty row), every Match TRUE, no data issues; the grid shows the empty value and the text of ' +
      'three spaces as stored.',
  },
  {
    id: 'BL-02',
    title: 'Blank against 0',
    kind: 'engine',
    sheets: sheets(
      'BL-02',
      [TN, ['B0201', null], ['B0202', n(0)], ['B0203', CONTROL]],
      [TN, ['B0201', n(0)], ['B0202', null], ['B0203', CONTROL]],
    ),
    runs: [{ name: 'BL-02', setup: xlsxSetup('BL-02') }],
    outcome:
      'Blank against any non-blank value, including 0, is FALSE, either way round (§8 rule 2). `B0201`: an empty Comparison cell ' +
      'against the number cell 0, FALSE. `B0202`: the number cell 0 against an empty Reference cell, FALSE. Control `B0203` TRUE. ' +
      'All 3 keys `Found`; Notional mismatches 2, All Match FALSE 2; no data issues.',
  },
  {
    id: 'BL-03',
    title: 'A number against non-numeric text',
    kind: 'engine',
    sheets: sheets(
      'BL-03',
      [TN, ['B0301', n(500)], ['B0302', '500'], ['B0303', CONTROL]],
      [TN, ['B0301', 'Pending'], ['B0302', 'Pending'], ['B0303', CONTROL]],
    ),
    runs: [{ name: 'BL-03', setup: xlsxSetup('BL-03') }],
    outcome:
      '`Pending` is non-numeric text, so the pair is not two numbers and compares as text (§8 rule 5): FALSE. `B0301`: the number ' +
      'cell 500 against `Pending`, FALSE. `B0302`: the numeric text `500` against `Pending`, FALSE. Control `B0303` TRUE. All 3 ' +
      'keys `Found`; Notional mismatches 2, All Match FALSE 2; no data issues.',
  },
  {
    id: 'BL-04',
    title: '`N/A`, `NULL` and `nil` against blank',
    kind: 'engine',
    sheets: sheets(
      'BL-04',
      [TN, ['B0401', 'N/A'], ['B0402', 'NULL'], ['B0403', 'nil'], ['B0404', null], ['B0405', 'NA'], ['B0406', CONTROL]],
      [TN, ['B0401', null], ['B0402', null], ['B0403', null], ['B0404', 'Null'], ['B0405', null], ['B0406', CONTROL]],
    ),
    runs: [{ name: 'BL-04', setup: xlsxSetup('BL-04') }],
    outcome:
      'Placeholders are blank (§8.2), so against an empty cell they are TRUE (§8 rule 2): `B0401` `N/A`, `B0402` `NULL` and ' +
      '`B0403` `nil` (Comparison) against empty Reference cells, all TRUE. Beyond the §13 row: `B0404`, an empty Comparison cell ' +
      'against `Null` (Reference; placeholders are blank in any case, either way round), TRUE; `B0405`, a bare `NA` is not a ' +
      'placeholder, so against an empty cell it is FALSE. Control `B0406` TRUE. All 6 keys `Found`; Notional mismatches 1, All ' +
      'Match FALSE 1; no data issues; the grid shows the placeholders as stored.',
  },
  {
    id: 'BL-05',
    title: '`#N/A` against `#N/A`',
    kind: 'engine',
    sheets: sheets(
      'BL-05',
      [TN, ['B0501', e('#N/A')], ['B0502', CONTROL]],
      [TN, ['B0501', e('#N/A')], ['B0502', CONTROL]],
    ),
    runs: [{ name: 'BL-05', setup: xlsxSetup('BL-05') }],
    outcome:
      '`B0501`: the `#N/A` error cell against the `#N/A` error cell is the same error (§8 rule 1), TRUE. Each error cell records ' +
      'an `Excel error value` data issue (C8): Comparison row 2 and Reference row 2, column Notional, value `#N/A`. Control ' +
      '`B0502` TRUE. Both keys `Found`, every Match TRUE; 2 data issues.',
  },
  {
    id: 'BL-06',
    title: '`#N/A` against `#REF!`, and `#N/A` against 5',
    kind: 'engine',
    sheets: sheets(
      'BL-06',
      [TN, ['B0601', e('#N/A')], ['B0602', e('#N/A')], ['B0603', CONTROL]],
      [TN, ['B0601', e('#REF!')], ['B0602', n(5)], ['B0603', CONTROL]],
    ),
    runs: [{ name: 'BL-06', setup: xlsxSetup('BL-06') }],
    outcome:
      'An error against anything but the same error is FALSE (§8 rule 1). `B0601`: `#N/A` against `#REF!` (error cells), FALSE. ' +
      '`B0602`: the `#N/A` error cell against the number cell 5, FALSE. Control `B0603` TRUE. All 3 keys `Found`; Notional ' +
      'mismatches 2, All Match FALSE 2. 3 `Excel error value` data issues, one per error cell (C8): Comparison rows 2 and 3 ' +
      '(`#N/A`), Reference row 2 (`#REF!`).',
  },
  {
    id: 'BL-07',
    title: 'The text `#N/A` from a CSV against an `#N/A` error cell',
    kind: 'engine',
    sheets: { reference: [{ name: 'BL-07', rows: [TN, ['B0701', e('#N/A')], ['B0702', CONTROL]] }] },
    files: [errorsCsv],
    runs: [{ name: 'BL-07', setup: setup({ file: 'Errors.csv', sheet: 'Errors' }, { file: 'Reference.xlsx', sheet: 'BL-07' }) }],
    outcome:
      'The Comparison side is `Errors.csv` (sheet `Errors`). `B0701`: the CSV text `#N/A` exactly matches an error code, so it is ' +
      'the error value `#N/A` (§8.4); against the `#N/A` error cell in `Reference.xlsx` it is the same error, TRUE. Each records ' +
      'an `Excel error value` data issue (C8): Comparison row 2 (the text `#N/A`, as stored) and Reference row 2 (the error cell). ' +
      'Control `B0702` (CSV text `750000` against the number cell 750000) TRUE. Both keys `Found`, every Match TRUE; 2 data issues.',
  },
];
