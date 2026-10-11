/**
 * Text scenarios TX-01 to TX-06 (SPEC §13, Text; SPEC §8 order of rules, §8.1, §8.4).
 *
 * One small sheet per scenario in `Comparison.xlsx` and `Reference.xlsx`, named after the scenario ID. Every sheet
 * has the Key Pair `Trade ID` (5 characters on every row, so no key is padded) and one text Compare Pair with the same
 * header on both sides (`Counterparty`, `Branch`, `Confirmed` or `Region`). Each case the §13 row names sits on its
 * own key row, and every sheet has a clean control row. Every Setup uses the §13 defaults (Threshold 0, Ignore sign
 * off, no aggregation, Exclude).
 *
 * "X against Y" in a §13 row means the Comparison value X against the Reference value Y.
 *
 * Invisible characters are written as escapes: `\u00A0` (non-breaking space) and `\u200B` (zero-width space).
 *
 * Expected results are in `test-data/expected/TX-*.json`, worked out by hand.
 */
import type { CellValue, Scenario, SheetData } from '../model';
import type { SetupFile } from '../setup-schema';

// ---------------------------------------------------------------- helpers

/** A boolean cell. */
const b = (value: boolean): CellValue => ({ boolean: value });

const NBSP = '\u00A0';
const ZWSP = '\u200B';

/** The same sheet name in both workbooks: the scenario ID. */
function sheets(id: string, comparison: CellValue[][], reference: CellValue[][]): { comparison: SheetData[]; reference: SheetData[] } {
  return { comparison: [{ name: id, rows: comparison }], reference: [{ name: id, rows: reference }] };
}

/** A Setup with SPEC §13 defaults on `Comparison.xlsx` / `Reference.xlsx`, sheet `id`, Key Pair `Trade ID`, one Compare Pair. */
function setup(id: string, compare: string): SetupFile {
  return {
    format: 'pramaan-setup',
    formatVersion: 1,
    comparison: { file: 'Comparison.xlsx', sheet: id, aggregation: 'None', duplicateHandling: 'Exclude' },
    reference: { file: 'Reference.xlsx', sheet: id, aggregation: 'None', duplicateHandling: 'Exclude' },
    keyPairs: [{ comparison: 'Trade ID', reference: 'Trade ID' }],
    comparePairs: [{ comparison: compare, reference: compare, function: null }],
    threshold: 0,
    ignoreSign: false,
  };
}

const TC = ['Trade ID', 'Counterparty'];

// ---------------------------------------------------------------- scenarios

export const txScenarios: Scenario[] = [
  {
    id: 'TX-01',
    title: 'Case difference',
    kind: 'engine',
    sheets: sheets(
      'TX-01',
      [TC, ['X0101', 'BARCLAYS'], ['X0102', 'hsbc'], ['X0103', 'UBS']],
      [TC, ['X0101', 'Barclays'], ['X0102', 'HSBC'], ['X0103', 'UBS']],
    ),
    runs: [{ name: 'TX-01', setup: setup('TX-01', 'Counterparty') }],
    outcome:
      'Text compares case-insensitively: `BARCLAYS` against `Barclays` and `hsbc` against `HSBC` are TRUE. Control `X0103` ' +
      '(`UBS`) TRUE. All 3 keys `Found`, every Match TRUE, no data issues; the grid shows each side\'s original text.',
  },
  {
    id: 'TX-02',
    title: 'Leading and trailing space difference',
    kind: 'engine',
    sheets: sheets(
      'TX-02',
      [TC, ['X0201', '  Barclays'], ['X0202', 'HSBC '], ['X0203', 'UBS'], ['X0204', 'Nomura']],
      [TC, ['X0201', 'Barclays'], ['X0202', 'HSBC'], ['X0203', ' UBS  '], ['X0204', 'Nomura']],
    ),
    runs: [{ name: 'TX-02', setup: setup('TX-02', 'Counterparty') }],
    outcome:
      'Leading and trailing spaces are trimmed before text is compared: `  Barclays` (two leading spaces) against `Barclays`, ' +
      '`HSBC ` (trailing space) against `HSBC`, and `UBS` against ` UBS  ` (Reference, both) are TRUE. Control `X0204` TRUE. All 4 ' +
      'keys `Found`, every Match TRUE, no data issues; the grid shows the original text with its spaces.',
  },
  {
    id: 'TX-03',
    title: 'Internal space difference (`New  York` against `New York`)',
    kind: 'engine',
    sheets: sheets(
      'TX-03',
      [['Trade ID', 'Branch'], ['X0301', 'New  York'], ['X0302', 'London']],
      [['Trade ID', 'Branch'], ['X0301', 'New York'], ['X0302', 'London']],
    ),
    runs: [{ name: 'TX-03', setup: setup('TX-03', 'Branch') }],
    outcome:
      'Compare Pair `Branch`. Internal spaces are kept exactly and repeated spaces are not collapsed, so `New  York` (two spaces) ' +
      'against `New York` (one space) is FALSE. Control `X0302` (`London`) TRUE. Both keys `Found`; Branch mismatches 1, All Match ' +
      'FALSE 1; no data issues.',
  },
  {
    id: 'TX-04',
    title: 'Non-breaking space against a space; a zero-width character',
    kind: 'engine',
    sheets: sheets(
      'TX-04',
      [TC, ['X0401', `Credit${NBSP}Suisse`], ['X0402', `Nom${ZWSP}ura`], ['X0403', 'HSBC']],
      [TC, ['X0401', 'Credit Suisse'], ['X0402', 'Nomura'], ['X0403', 'HSBC']],
    ),
    runs: [{ name: 'TX-04', setup: setup('TX-04', 'Counterparty') }],
    outcome:
      '`X0401`: `Credit`+U+00A0+`Suisse` (non-breaking space) against `Credit Suisse` (ordinary space): the non-breaking space is ' +
      'treated as a space, TRUE. `X0402`: `Nom`+U+200B+`ura` (a zero-width space inside) against `Nomura`: the zero-width character ' +
      'is removed, TRUE. Control `X0403` TRUE. All 3 keys `Found`, every Match TRUE, no data issues; the grid shows the original ' +
      'text with its invisible characters.',
  },
  {
    id: 'TX-05',
    title: 'Boolean TRUE cell against the text `true`',
    kind: 'engine',
    sheets: sheets(
      'TX-05',
      [['Trade ID', 'Confirmed'], ['X0501', b(true)], ['X0502', 'false'], ['X0503', b(true)]],
      [['Trade ID', 'Confirmed'], ['X0501', 'true'], ['X0502', b(false)], ['X0503', b(true)]],
    ),
    runs: [{ name: 'TX-05', setup: setup('TX-05', 'Confirmed') }],
    outcome:
      'Compare Pair `Confirmed`. Boolean cells compare as the text `TRUE` or `FALSE`, case-insensitively: the Comparison boolean ' +
      'TRUE cell against the Reference text `true` is TRUE, and (the other way round) the Comparison text `false` against the ' +
      'Reference boolean FALSE cell is TRUE. Control `X0503` (boolean TRUE cells on both sides) TRUE. All 3 keys `Found`, every ' +
      'Match TRUE, no data issues.',
  },
  {
    id: 'TX-06',
    title: '`NA` against blank',
    kind: 'engine',
    sheets: sheets(
      'TX-06',
      [['Trade ID', 'Region'], ['X0601', 'NA'], ['X0602', 'N/A'], ['X0603', 'EMEA']],
      [['Trade ID', 'Region'], ['X0601', null], ['X0602', null], ['X0603', 'EMEA']],
    ),
    runs: [{ name: 'TX-06', setup: setup('TX-06', 'Region') }],
    outcome:
      'Compare Pair `Region`. `X0601`: `NA` is ordinary text (a region code), not a placeholder, so against an empty Reference cell ' +
      'the blank rule (§8 rule 2) gives FALSE. Beyond the §13 row, `X0602` shows the contrast: the placeholder `N/A` is blank, so ' +
      'against an empty cell it is TRUE. Control `X0603` (`EMEA`) TRUE. All 3 keys `Found`; Region mismatches 1, All Match FALSE ' +
      '1; no data issues.',
  },
];
