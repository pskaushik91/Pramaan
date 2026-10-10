/**
 * Key scenarios KY-01 to KY-13 (SPEC §13, Keys; SPEC §6).
 *
 * One small sheet per scenario in `Comparison.xlsx` and `Reference.xlsx`, named after the scenario ID.
 * Every Setup uses the §13 defaults (Threshold 0, Ignore sign off, no aggregation, Exclude) and the same
 * header names on both sides. Compare Pairs are `Notional` (General number cells) and `Counterparty` (text).
 *
 * Invisible characters are written as escapes: `\u00A0` (non-breaking space) and `\u200B` (zero-width space).
 *
 * Expected results are in `test-data/expected/KY-*.json`, worked out by hand.
 */
import type { CellValue, Scenario, SheetData } from '../model';
import type { SetupFile } from '../setup-schema';

// ---------------------------------------------------------------- helpers

/** A number cell in General format (Excel shows its shortest form). */
const n = (value: number): CellValue => ({ number: value });
/** A date cell, format `dd/mm/yyyy`. */
const d = (iso: string): CellValue => ({ date: iso });

const NBSP = '\u00A0';
const ZWSP = '\u200B';

/** The same sheet name in both workbooks: the scenario ID. */
function sheets(id: string, comparison: CellValue[][], reference: CellValue[][]): { comparison: SheetData[]; reference: SheetData[] } {
  return { comparison: [{ name: id, rows: comparison }], reference: [{ name: id, rows: reference }] };
}

/** A Setup with SPEC §13 defaults on `Comparison.xlsx` / `Reference.xlsx`, sheet `id`; each pair uses one header name on both sides. */
function setup(id: string, keys: string[], compares: string[] = ['Notional', 'Counterparty']): SetupFile {
  return {
    format: 'pramaan-setup',
    formatVersion: 1,
    comparison: { file: 'Comparison.xlsx', sheet: id, aggregation: 'None', duplicateHandling: 'Exclude' },
    reference: { file: 'Reference.xlsx', sheet: id, aggregation: 'None', duplicateHandling: 'Exclude' },
    keyPairs: keys.map((h) => ({ comparison: h, reference: h })),
    comparePairs: compares.map((h) => ({ comparison: h, reference: h, function: null })),
    threshold: 0,
    ignoreSign: false,
  };
}

const TNC = ['Trade ID', 'Notional', 'Counterparty'];
const TBNC = ['Trade ID', 'Book', 'Notional', 'Counterparty'];

const DISPLAYED_KEY_RULING =
  'Displayed keys join the original values exactly as stored (SPEC §2 "Original value", §6.2): only padding and case changes are ' +
  'excluded, so trailing spaces, non-breaking spaces and zero-width characters stay in the displayed key. The composite key ' +
  '(keyParts) is the cleaned value.';

// ---------------------------------------------------------------- scenarios

export const kyScenarios: Scenario[] = [
  {
    id: 'KY-01',
    title: 'Numeric key where the longest value is on one side only (`24` against `00024`)',
    kind: 'engine',
    sheets: sheets(
      'KY-01',
      [TNC, [n(24), n(1000000), 'Barclays'], [n(310), n(2000000), 'HSBC'], [n(9), n(500000), 'UBS']],
      [TNC, ['00024', n(1000000), 'Barclays'], [n(310), n(2000000), 'HSBC'], [n(9), n(500000), 'UBS']],
    ),
    runs: [{ name: 'KY-01', setup: setup('KY-01', ['Trade ID']) }],
    outcome:
      'The longest Trade ID is the Reference text `00024` (5 characters); the Comparison side has at most 3 (`310`). Every value ' +
      'is padded to 5: the Comparison number cell 24 becomes `24` then `00024`, the same key as the Reference `00024`, so it is ' +
      '`Found` (displayed key `24` in the grid). The control keys 310 and 9 (number cells on both sides) pad to `00310` and ' +
      '`00009` and are `Found`. Every Match TRUE, no data issues.',
  },
  {
    id: 'KY-02',
    title: 'Alphanumeric key: `A7` and `0A7` on the Comparison side, `000A7` on the Reference side',
    kind: 'engine',
    sheets: sheets(
      'KY-02',
      [TNC, ['A7', n(1000000), 'Barclays'], ['0A7', n(1500000), 'HSBC'], ['B1234', n(2000000), 'UBS'], ['C5678', n(750000), 'Nomura']],
      [TNC, ['000A7', n(1000000), 'Barclays'], ['B1234', n(2000000), 'UBS'], ['C5678', n(750000), 'Nomura']],
    ),
    runs: [{ name: 'KY-02', setup: setup('KY-02', ['Trade ID']) }],
    outcome:
      'Pad length 5 (`000A7`, `B1234`, `C5678`): `A7` (row 2) and `0A7` (row 3) both pad to `000A7`, the Reference `000A7`. The key ' +
      'repeats on the Comparison side, so under Exclude it is excluded entirely: Comparison rows 2 and 3 and Reference row 2 are ' +
      '`Duplicate (excluded)` (never `Only in Reference`). The Duplicates section lists `A7` (its first Comparison row), repeating ' +
      'on Comparison (2 rows; Reference 1 row), handling `Excluded`. `B1234` and `C5678` are `Found`, every Match TRUE.',
  },
  {
    id: 'KY-03',
    title: 'Composite key from three columns',
    kind: 'engine',
    sheets: sheets(
      'KY-03',
      [
        ['Trade ID', 'Leg ID', 'Book', 'Notional', 'Counterparty'],
        ['T9001', 'L1', 'FX-LDN', n(1000000), 'Barclays'],
        ['T9001', 'L2', 'FX-LDN', n(500000), 'Barclays'],
        ['T9002', 'L1', 'IR-LDN', n(2500000), 'HSBC'],
      ],
      [
        ['Book', 'Trade ID', 'Leg ID', 'Notional', 'Counterparty'],
        ['FX-LDN', 'T9001', 'L1', n(1000000), 'Barclays'],
        ['FX-LDN', 'T9001', 'L2', n(500000), 'Barclays'],
        ['IR-LDN', 'T9002', 'L1', n(2500000), 'HSBC'],
      ],
    ),
    runs: [{ name: 'KY-03', setup: setup('KY-03', ['Book', 'Trade ID', 'Leg ID']) }],
    outcome:
      'The Key Pairs are, in order, Book, Trade ID, Leg ID, which is neither sheet\'s column order (Comparison: Trade ID, Leg ID, ' +
      'Book; Reference: Book, Trade ID, Leg ID). The parts are joined in Key Pairs order: keys `FX-LDN|T9001|L1`, `FX-LDN|T9001|L2`, ' +
      '`IR-LDN|T9002|L1` on both sides. Rows 2 and 3 share Trade ID and Book and differ only in Leg ID, so they are two keys. All 3 ' +
      'keys `Found`, every Match TRUE, no padding (each pair\'s values have one length), no data issues.',
  },
  {
    id: 'KY-04',
    title: 'Date column in the key: a date cell against `15/03/2027`, `15/3/2027`, `2027-03-15` and `15-Mar-2027` text',
    kind: 'engine',
    sheets: sheets(
      'KY-04',
      [
        ['Trade ID', 'Trade Date', 'Notional', 'Counterparty'],
        ['T9101', d('2027-03-15'), n(1000000), 'Barclays'],
        ['T9102', d('2027-03-15'), n(2000000), 'HSBC'],
        ['T9103', d('2027-03-15'), n(500000), 'UBS'],
        ['T9104', d('2027-03-15'), n(750000), 'Nomura'],
        ['T9105', d('2027-03-16'), n(300000), 'Citibank'],
      ],
      [
        ['Trade ID', 'Trade Date', 'Notional', 'Counterparty'],
        ['T9101', '15/03/2027', n(1000000), 'Barclays'],
        ['T9102', '15/3/2027', n(2000000), 'HSBC'],
        ['T9103', '2027-03-15', n(500000), 'UBS'],
        ['T9104', '15-Mar-2027', n(750000), 'Nomura'],
        ['T9105', d('2027-03-16'), n(300000), 'Citibank'],
      ],
    ),
    runs: [{ name: 'KY-04', setup: setup('KY-04', ['Trade ID', 'Trade Date']) }],
    outcome:
      'Key Pairs Trade ID and Trade Date. The Comparison date cells (15/03/2027) and the Reference texts `15/03/2027`, `15/3/2027`, ' +
      '`2027-03-15` and `15-Mar-2027` all give the key part `15/03/2027`, so `T9101` to `T9104` are `Found`; control `T9105` (date ' +
      'cells 16/03/2027 on both sides) is `Found`. The grid shows the Comparison displayed keys (`T9101|15/03/2027` …); the ' +
      'Reference rows display their original text (`T9102|15/3/2027`, `T9103|2027-03-15`, `T9104|15-Mar-2027`). Every Match TRUE, ' +
      'no data issues.',
  },
  {
    id: 'KY-05',
    title: 'Case and trailing-space differences in key values',
    kind: 'engine',
    sheets: sheets(
      'KY-05',
      [
        TBNC,
        ['T9201', 'FX-LDN', n(1000000), 'Barclays'],
        ['t9202', 'FX-LDN', n(2000000), 'HSBC'],
        ['T9203', 'fx-ldn', n(500000), 'UBS'],
        ['T9204', 'IR-LDN', n(750000), 'Nomura'],
      ],
      [
        TBNC,
        ['T9201', 'FX-LDN', n(1000000), 'Barclays'],
        ['T9202 ', 'FX-LDN', n(2000000), 'HSBC'],
        ['T9203', 'FX-LDN  ', n(500000), 'UBS'],
        ['t9204 ', 'ir-ldn ', n(750000), 'Nomura'],
      ],
    ),
    runs: [{ name: 'KY-05', setup: setup('KY-05', ['Trade ID', 'Book']) }],
    outcome:
      'Key Pairs Trade ID and Book. Comparison `t9202|FX-LDN` matches Reference `T9202 `+`FX-LDN` (case and a trailing space); ' +
      'Comparison `T9203|fx-ldn` matches `T9203`+`FX-LDN  ` (case and two trailing spaces); Comparison `T9204|IR-LDN` matches ' +
      '`t9204 `+`ir-ldn ` (both). All 4 keys (with control `T9201|FX-LDN`) are `Found`, every Match TRUE, no data issues. The grid ' +
      'shows the Comparison displayed keys with their original case (`t9202|FX-LDN`, `T9203|fx-ldn`).',
    notes: `${DISPLAYED_KEY_RULING} So the Reference rows display \`T9202 |FX-LDN\`, \`T9203|FX-LDN  \` and \`t9204 |ir-ldn \`. The values with trailing spaces are on the Reference side, so the grid keys (Comparison side) hold none.`,
  },
  {
    id: 'KY-06',
    title: 'Whole-number keys stored as numbers against the same keys stored as text',
    kind: 'engine',
    sheets: sheets(
      'KY-06',
      [TNC, [n(5001), n(1000000), 'Barclays'], [n(5002), n(2000000), 'HSBC'], ['5003', n(500000), 'UBS'], [n(5004), n(750000), 'Nomura']],
      [TNC, ['5001', n(1000000), 'Barclays'], ['5002', n(2000000), 'HSBC'], [n(5003), n(500000), 'UBS'], [n(5004), n(750000), 'Nomura']],
    ),
    runs: [{ name: 'KY-06', setup: setup('KY-06', ['Trade ID']) }],
    outcome:
      'Number cells 5001 and 5002 (Comparison) against text `5001` and `5002` (Reference), and text `5003` (Comparison) against the ' +
      'number cell 5003 (Reference), give the same keys `5001`, `5002`, `5003` (whole numbers become text without decimals); control ' +
      '5004 is a number cell on both sides. All 4 keys `Found`, every Match TRUE, no padding (all 4 characters), no data issues.',
  },
  {
    id: 'KY-07',
    title: '`|` inside key values: `A|B` + `C` against `A` + `B|C`',
    kind: 'engine',
    sheets: sheets(
      'KY-07',
      [
        ['Trade ID', 'Leg ID', 'Notional', 'Counterparty'],
        ['A|B', 'C', n(1000000), 'Barclays'],
        ['T01', 'L01', n(2000000), 'HSBC'],
        ['T02', 'L02', n(500000), 'UBS'],
        [null, 'AB|', n(750000), 'Nomura'],
      ],
      [
        ['Trade ID', 'Leg ID', 'Notional', 'Counterparty'],
        ['A', 'B|C', n(1000000), 'Barclays'],
        ['T01', 'L01', n(2000000), 'HSBC'],
        ['T02', 'L02', n(500000), 'UBS'],
        ['|AB', null, n(750000), 'Nomura'],
      ],
    ),
    runs: [{ name: 'KY-07', setup: setup('KY-07', ['Trade ID', 'Leg ID']) }],
    outcome:
      'Key Pairs Trade ID and Leg ID, pad length 3 for each. Comparison row 2 (`A|B` + `C`, key parts `A|B`, `00C`) and Reference ' +
      'row 2 (`A` + `B|C`, key parts `00A`, `B|C`) are different keys: the Comparison one is `Only in Comparison` and the Reference ' +
      'one `Only in Reference` (in Exceptions). Both displayed keys are `A|B|C`, showing the `|` as typed. Controls `T01|L01` and ' +
      '`T02|L02` are `Found`, every Match TRUE. Row 5 tests the escaping: Comparison row 5 (blank + `AB|`) and Reference row 5 ' +
      '(`|AB` + blank) would both join to `|AB|` without escaping, but are different keys: `Only in Comparison` and `Only in ' +
      'Reference`, both displayed `|AB|`. Two `Partly blank key` data issues: Comparison row 5 `Trade ID`, Reference row 5 `Leg ID`.',
    notes:
      'A `|` counts as one character for padding. Every non-blank part of a Key Pair is padded to one length, so non-blank parts ' +
      'alone can never collide when joined (row 2: `A|B` vs `00A`); blank parts are not padded, so row 5 uses them: with pads 3 and ' +
      '3, the unescaped joins of `["", "AB|"]` and `["|AB", ""]` are both `|AB|`. keyParts list the parts separately, so the ' +
      'escaping itself (§6.2) is not visible in the expected file; the statuses show it.',
  },
  {
    id: 'KY-08',
    title: 'One fully blank key on each side',
    kind: 'engine',
    sheets: sheets(
      'KY-08',
      [TNC, ['T9401', n(1000000), 'Barclays'], [null, n(500000), 'HSBC'], ['T9402', n(2000000), 'UBS']],
      [TNC, ['T9401', n(1000000), 'Barclays'], ['T9402', n(2000000), 'UBS'], [null, n(500000), 'HSBC']],
    ),
    runs: [{ name: 'KY-08', setup: setup('KY-08', ['Trade ID']) }],
    outcome:
      'Comparison row 3 and Reference row 4 have an empty Trade ID (the only Key Pair), so both keys are fully blank: they match, ' +
      'display as `(blank)` and are `Found` (Notional 500000 and Counterparty `HSBC` match, TRUE). Two `Blank key` data issues: ' +
      'Comparison row 3 and Reference row 4, column `Trade ID`. Controls `T9401` and `T9402` are `Found`, every Match TRUE.',
    notes: 'A fully blank key has the key part `""` (blank is never padded).',
  },
  {
    id: 'KY-09',
    title: 'Three fully blank keys on one side',
    kind: 'engine',
    sheets: sheets(
      'KY-09',
      [
        TNC,
        ['T9501', n(1000000), 'Barclays'],
        [null, n(500000), 'HSBC'],
        [null, n(750000), 'UBS'],
        [null, n(250000), 'Nomura'],
        ['T9502', n(2000000), 'Citibank'],
      ],
      [TNC, ['T9501', n(1000000), 'Barclays'], ['T9502', n(2000000), 'Citibank']],
    ),
    runs: [{ name: 'KY-09', setup: setup('KY-09', ['Trade ID']) }],
    outcome:
      'Comparison rows 3, 4 and 5 have an empty Trade ID: one fully blank key `(blank)` on 3 rows, so it is a duplicate key on the ' +
      'Comparison side and, under Exclude, all 3 rows are `Duplicate (excluded)`. The Duplicates section lists `(blank)`, repeating ' +
      'on Comparison (3 rows; Reference 0), handling `Excluded`. Three `Blank key` data issues (Comparison rows 3, 4, 5, column ' +
      '`Trade ID`). The Reference side has no blank key. `T9501` and `T9502` are `Found`, every Match TRUE.',
  },
  {
    id: 'KY-10',
    title: 'Partly blank key (`T123|`) on both sides',
    kind: 'engine',
    sheets: sheets(
      'KY-10',
      [TBNC, ['T123', null, n(1000000), 'Barclays'], ['T124', 'FX-LDN', n(2000000), 'HSBC'], ['T125', 'IR-LDN', n(500000), 'UBS']],
      [TBNC, ['T124', 'FX-LDN', n(2000000), 'HSBC'], ['T125', 'IR-LDN', n(500000), 'UBS'], ['T123', null, n(1000000), 'Barclays']],
    ),
    runs: [{ name: 'KY-10', setup: setup('KY-10', ['Trade ID', 'Book']) }],
    outcome:
      'Key Pairs Trade ID and Book. Comparison row 2 and Reference row 4 hold `T123` with an empty Book: the partly blank key ' +
      '`T123|` (key parts `T123`, blank; the blank Book is not padded) matches across the sides and is `Found`, every Match TRUE. ' +
      'Two `Partly blank key` data issues: Comparison row 2 and Reference row 4, column `Book`. Controls `T124|FX-LDN` and ' +
      '`T125|IR-LDN` are `Found`.',
  },
  {
    id: 'KY-11',
    title: 'A 16-digit numeric ID and a number in scientific notation in key columns',
    kind: 'engine',
    sheets: sheets(
      'KY-11',
      [
        ['Trade ID', 'Leg ID', 'Notional', 'Counterparty'],
        [{ number: 1234567890123450, format: '0' }, { number: 12300000000, format: '0.00E+00' }, n(1000000), 'Barclays'],
        [{ number: 1234567890123460, format: '0' }, '45600000000', n(2000000), 'HSBC'],
        ['1234567890123470', '78900000000', n(500000), 'UBS'],
      ],
      [
        ['Trade ID', 'Leg ID', 'Notional', 'Counterparty'],
        ['1234567890123450', '12300000000', n(1000000), 'Barclays'],
        ['1234567890123460', '45600000000', n(2000000), 'HSBC'],
        ['1234567890123470', '78900000000', n(500000), 'UBS'],
      ],
    ),
    runs: [{ name: 'KY-11', setup: setup('KY-11', ['Trade ID', 'Leg ID']) }],
    outcome:
      'Comparison Trade ID rows 2 and 3 are 16-digit number cells (format `0`, shown `1234567890123450`, `1234567890123460`); ' +
      'Comparison Leg ID row 2 is the number 12300000000 in format `0.00E+00`, shown `1.23E+10`. The live key check warns for both ' +
      'columns, with `⚠ Trade ID holds numbers longer than 15 digits. Excel may already have changed their last digits.` for Trade ' +
      'ID. Two `Long numeric ID` data issues, one per column: Comparison Trade ID rows 2 and 3 (value 1234567890123450) and ' +
      'Comparison Leg ID row 2 (value 1.23E+10). The key parts are the numbers\' shortest exact forms (`1234567890123450`, ' +
      '`12300000000`), which equal the Reference text, so all 3 keys are `Found`, every Match TRUE; the Comparison displayed key ' +
      'of row 2 is `1234567890123450|1.23E+10`.',
    notes:
      'The Reference side holds the same IDs as text, and §6.8 applies to number cells only, so the Reference raises no ' +
      '`Long numeric ID` issue. The 16-digit numbers end in 0, so Excel (which shows at most 15 significant digits) and a ' +
      'number-format library show the same text. 12300000000 has 11 digits, so only its scientific-notation format makes it a ' +
      'long numeric ID. The `liveKeyCheck` lines are lines that must appear (not an exhaustive list); SPEC gives no wording for ' +
      'the scientific-notation warning, so the Leg ID warning is described in a `behaviour` assertion. Ruling: the displayed key ' +
      'of a number cell uses the text Excel shows for its number format (as C9 `display`), like date cells in §6.2, while its key ' +
      'part is the shortest exact form (§6.1): Comparison row 2 displays `1234567890123450|1.23E+10` but has key parts ' +
      '`1234567890123450`, `12300000000`.',
  },
  {
    id: 'KY-12',
    title: 'Non-breaking spaces and zero-width characters in key values',
    kind: 'engine',
    sheets: sheets(
      'KY-12',
      [TNC, ['T9801', n(1000000), 'Barclays'], ['T9802', n(2000000), 'HSBC'], ['T9803', n(500000), 'UBS'], ['T9804', n(750000), 'Nomura']],
      [
        TNC,
        [`T9801${NBSP}`, n(1000000), 'Barclays'],
        [`T98${ZWSP}02`, n(2000000), 'HSBC'],
        [`${NBSP}T9803${ZWSP}`, n(500000), 'UBS'],
        ['T9804', n(750000), 'Nomura'],
      ],
    ),
    runs: [{ name: 'KY-12', setup: setup('KY-12', ['Trade ID']) }],
    outcome:
      'Reference Trade IDs `T9801` + trailing non-breaking space, `T98` + zero-width space + `02`, and leading non-breaking space + ' +
      '`T9803` + trailing zero-width space clean to `T9801`, `T9802` and `T9803` (5 characters, no padding), the same keys as the ' +
      'clean Comparison values. All 4 keys (with control `T9804`) are `Found`, every Match TRUE, no data issues.',
    notes: `${DISPLAYED_KEY_RULING} So the Reference rows' displayed keys keep the U+00A0 and U+200B characters. The zero-width character used is U+200B (zero-width space); non-breaking spaces sit only at the ends, because an inner one would become an inner space.`,
  },
  {
    id: 'KY-13',
    title: 'Displayed key',
    kind: 'engine',
    sheets: sheets(
      'KY-13',
      [TNC, [n(24), n(1000000), 'Barclays'], ['12345', n(2000000), 'HSBC'], [n(7), n(500000), 'UBS'], ['007', n(750000), 'Nomura']],
      [TNC, ['00024', n(1000000), 'Barclays'], ['12345', n(2000000), 'HSBC'], ['0815', n(300000), 'Citibank']],
    ),
    runs: [{ name: 'KY-13', setup: setup('KY-13', ['Trade ID']) }],
    outcome:
      'Pad length 5. Everywhere a key is shown, it is the original value: the grid shows `24` (not `00024`) for the `Found` key ' +
      'of Comparison number 24 and Reference `00024`; the Duplicates section shows `7` (not `00007`) for the key of Comparison ' +
      'rows 4 (number 7) and 5 (text `007`), excluded under Exclude; the Exceptions section shows `0815` (not `00815`) for the ' +
      '`Only in Reference` key. Control `12345` is `Found`. Every Match TRUE, no data issues.',
    notes:
      'Each prepared row keeps its own displayed key (row 5 displays `007`); the duplicate key is displayed by its first row (C5).',
  },
];
