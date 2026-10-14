/**
 * Duplicate scenarios DU-01 to DU-12 (SPEC §13, Duplicates; SPEC §6.3 to §6.7).
 *
 * One small sheet per scenario in `Comparison.xlsx` and `Reference.xlsx`, named after the scenario ID. Every Setup
 * uses the §13 defaults (Threshold 0, Ignore sign off, no aggregation, Exclude) unless the scenario says otherwise.
 * Every Trade ID is 5 characters (`T8101` …), so no key is padded. Unless stated otherwise the Compare Pairs are
 * `Notional` (General number cells) and `Counterparty` (text), with the same header on both sides.
 *
 * DU-01 to DU-08 are engine scenarios with `full` expectations. DU-09 to DU-12 are UI scenarios: their expected
 * files hold assertions (live key check lines, the duplicate pop-up, Duplicate Review behaviour) plus results.
 *
 * Expected results are in `test-data/expected/DU-*.json`, worked out by hand.
 */
import type { CellValue, Scenario, SheetData } from '../model';
import type { SetupFile } from '../setup-schema';

// ---------------------------------------------------------------- helpers

/** A number cell in General format (Excel shows its shortest form). */
const n = (value: number): CellValue => ({ number: value });
/** A number cell in format `#,##0.00`. */
const amount = (value: number): CellValue => ({ number: value, format: '#,##0.00' });

/** The same sheet name in both workbooks: the scenario ID. */
function sheets(id: string, comparison: CellValue[][], reference: CellValue[][]): { comparison: SheetData[]; reference: SheetData[] } {
  return { comparison: [{ name: id, rows: comparison }], reference: [{ name: id, rows: reference }] };
}

type Handling = SetupFile['comparison']['duplicateHandling'];
type Aggregation = SetupFile['comparison']['aggregation'];
type AggregationFunction = SetupFile['comparePairs'][number]['function'];

interface SetupOptions {
  /** Key Pair headers (the same header on both sides). */
  keys?: string[];
  /** Compare Pairs: a header used on both sides, or `[Comparison header, Reference header]`. */
  compares?: (string | [string, string])[];
  comparisonHandling?: Handling;
  referenceHandling?: Handling;
  comparisonAggregation?: Aggregation;
  /** The aggregation function of every Compare Pair (null while no side is aggregated). */
  fn?: AggregationFunction;
}

/** A Setup on `Comparison.xlsx` / `Reference.xlsx`, sheet `id`, with SPEC §13 defaults unless overridden. */
function setup(id: string, o: SetupOptions = {}): SetupFile {
  return {
    format: 'pramaan-setup',
    formatVersion: 1,
    comparison: {
      file: 'Comparison.xlsx',
      sheet: id,
      aggregation: o.comparisonAggregation ?? 'None',
      duplicateHandling: o.comparisonHandling ?? 'Exclude',
    },
    reference: { file: 'Reference.xlsx', sheet: id, aggregation: 'None', duplicateHandling: o.referenceHandling ?? 'Exclude' },
    keyPairs: (o.keys ?? ['Trade ID']).map((h) => ({ comparison: h, reference: h })),
    comparePairs: (o.compares ?? ['Notional', 'Counterparty']).map((p) =>
      typeof p === 'string'
        ? { comparison: p, reference: p, function: o.fn ?? null }
        : { comparison: p[0], reference: p[1], function: o.fn ?? null },
    ),
    threshold: 0,
    ignoreSign: false,
  };
}

const TNC = ['Trade ID', 'Notional', 'Counterparty'];
const TNQ = ['Trade ID', 'Notional', 'Quantity'];

// ---------------------------------------------------------------- scenarios

export const duScenarios: Scenario[] = [
  {
    id: 'DU-01',
    title: 'Exact duplicate rows',
    kind: 'engine',
    sheets: sheets(
      'DU-01',
      [
        TNC,
        ['T8101', n(1000000), 'Barclays'],
        ['T8102', n(2000000), 'HSBC'],
        ['T8102', n(2000000), 'HSBC'],
        ['T8103', n(500000), 'UBS'],
      ],
      [TNC, ['T8101', n(1000000), 'Barclays'], ['T8102', n(2000000), 'HSBC'], ['T8103', n(500000), 'UBS']],
    ),
    runs: [{ name: 'DU-01', setup: setup('DU-01') }],
    outcome:
      'Comparison rows 3 and 4 are exact copies (`T8102`, 2000000, `HSBC`). They are not collapsed into one row: both stay ' +
      'in the prepared data and `T8102` is a duplicate key repeating on Comparison (2 rows; Reference 1 row). Under Exclude ' +
      'both Comparison rows and Reference row 3 are `Duplicate (excluded)`, and the Duplicates section lists `T8102` with ' +
      'handling `Excluded`. Controls `T8101` and `T8103` are `Found`, every Match TRUE, no data issues.',
  },
  {
    id: 'DU-02',
    title: 'Same key, different values, on the Comparison side',
    kind: 'engine',
    sheets: sheets(
      'DU-02',
      [
        TNC,
        ['T8201', n(1000000), 'Barclays'],
        ['T8202', n(2000000), 'HSBC'],
        ['T8203', n(500000), 'UBS'],
        ['T8202', n(2500000), 'Citibank'],
      ],
      [TNC, ['T8201', n(1000000), 'Barclays'], ['T8203', n(500000), 'UBS']],
    ),
    runs: [{ name: 'DU-02', setup: setup('DU-02') }],
    outcome:
      'Comparison rows 3 (2000000, `HSBC`) and 5 (2500000, `Citibank`) share the key `T8202` with different values: a ' +
      'duplicate key repeating on Comparison (2 rows; Reference 0 rows). The Reference side has no `T8202`. Under Exclude ' +
      'both rows are `Duplicate (excluded)`; the key is listed in Duplicates with handling `Excluded` and is not ' +
      '`Only in Comparison`. Controls `T8201` and `T8203` are `Found`, every Match TRUE, no data issues.',
  },
  {
    id: 'DU-03',
    title: 'Same key, different values, on the Reference side',
    kind: 'engine',
    sheets: sheets(
      'DU-03',
      [TNC, ['T8301', n(1000000), 'Barclays'], ['T8302', n(2000000), 'HSBC'], ['T8303', n(500000), 'UBS']],
      [
        TNC,
        ['T8301', n(1000000), 'Barclays'],
        ['T8305', n(750000), 'Nomura'],
        ['T8302', n(2000000), 'HSBC'],
        ['T8305', n(800000), 'Nomura'],
        ['T8303', n(500000), 'UBS'],
      ],
    ),
    runs: [{ name: 'DU-03', setup: setup('DU-03') }],
    outcome:
      'Reference rows 3 (750000) and 5 (800000) share the key `T8305` with different Notional values: a duplicate key ' +
      'repeating on Reference (2 rows; Comparison 0 rows). Under Exclude both rows are `Duplicate (excluded)`; the key is ' +
      'listed in Duplicates (displayed key from Reference row 3, C5) with handling `Excluded`, and is not `Only in ' +
      'Reference` (no Exceptions). `T8301`, `T8302` and `T8303` are `Found`, every Match TRUE, no data issues.',
  },
  {
    id: 'DU-04',
    title: 'Exclude',
    kind: 'engine',
    sheets: sheets(
      'DU-04',
      [
        TNC,
        ['T8401', n(1000000), 'Barclays'],
        ['T8402', n(2000000), 'HSBC'],
        ['T8403', n(500000), 'UBS'],
        ['T8402', n(2200000), 'HSBC'],
        ['T8405', n(300000), 'Citibank'],
        ['T8405', n(350000), 'Citibank'],
      ],
      [TNC, ['T8401', n(1000000), 'Barclays'], ['T8402', n(2000000), 'HSBC'], ['T8404', n(750000), 'Nomura']],
    ),
    runs: [{ name: 'DU-04', setup: setup('DU-04') }],
    outcome:
      'Two keys repeat on the Comparison side, both handled by Exclude: `T8402` (Comparison rows 3 and 5, and once on ' +
      'Reference, row 3) and `T8405` (Comparison rows 6 and 7, not on Reference). Every one of these rows, including ' +
      'Reference row 3, is `Duplicate (excluded)`. Neither key is in the results grid; both are listed in Duplicates with ' +
      'handling `Excluded`. Neither is counted as `Only in Comparison` or `Only in Reference`: the summary shows exactly one ' +
      'of each, the genuine `T8403` (`Only in Comparison`, in the grid with All Match `Only in Comparison`) and `T8404` ' +
      '(`Only in Reference`, in Exceptions), with 1 `Found` key (`T8401`, every Match TRUE) and 2 keys `Duplicate (excluded)`.',
  },
  {
    id: 'DU-05',
    title: 'Key repeats on the Reference side (Exclude) and appears once on the Comparison side',
    kind: 'engine',
    sheets: sheets(
      'DU-05',
      [TNC, ['T8501', n(1000000), 'Barclays'], ['T8502', n(2000000), 'HSBC'], ['T8503', n(500000), 'UBS']],
      [
        TNC,
        ['T8501', n(1000000), 'Barclays'],
        ['t8502', n(2000000), 'HSBC'],
        ['T8503', n(500000), 'UBS'],
        ['t8502', n(2100000), 'HSBC'],
      ],
    ),
    runs: [{ name: 'DU-05', setup: setup('DU-05') }],
    outcome:
      'The key is written `t8502` on Reference rows 3 and 5 (Reference handling Exclude) and `T8502` once on Comparison ' +
      '(row 3); keys match case-insensitively, so it is one key. The key is excluded ' +
      'entirely: Comparison row 3 and Reference rows 3 and 5 are `Duplicate (excluded)`, the key is not in the results grid ' +
      'and Comparison row 3 is not compared (its Notional 2000000 equals Reference row 3, but no Match is produced). The ' +
      'Duplicates section lists the key as `T8502`, displayed from its Comparison row (C5) although it repeats only on ' +
      'Reference (whose rows display `t8502`), repeating on Reference (Comparison 1 row, Reference 2 rows), handling ' +
      '`Excluded`. Controls `T8501` and `T8503` are `Found`, every Match TRUE, no data issues.',
  },
  {
    id: 'DU-06',
    title: 'First occurrence',
    kind: 'engine',
    sheets: sheets(
      'DU-06',
      [
        TNC,
        ['T8601', n(1000000), 'Barclays'],
        ['T8602', n(2000000), 'HSBC'],
        ['T8602', n(2500000), 'HSBC'],
        ['T8602', n(3000000), 'HSBC'],
        ['T8603', n(500000), 'UBS'],
        ['T8604', n(750000), 'Nomura'],
        ['T8604', n(800000), 'Nomura'],
      ],
      [
        TNC,
        ['T8601', n(1000000), 'Barclays'],
        ['T8602', n(3000000), 'HSBC'],
        ['T8603', n(500000), 'UBS'],
        ['T8603', n(450000), 'UBS'],
        ['T8604', n(750000), 'Nomura'],
        ['T8604', n(800000), 'Nomura'],
      ],
    ),
    runs: [
      { name: 'DU-06', setup: setup('DU-06', { comparisonHandling: 'First occurrence', referenceHandling: 'First occurrence' }) },
    ],
    outcome:
      'Duplicate handling is First occurrence on both sides. `T8602` repeats on Comparison (rows 3, 4, 5): row 3 (2000000) ' +
      'is compared with Reference 3000000, so Notional is FALSE; Duplicate Note `Comparison: first of 3 rows used`; rows 4 ' +
      'and 5 are `Duplicate (not used)`. `T8603` repeats on Reference (rows 4, 5): row 4 (500000) is used, Notional TRUE, ' +
      'Note `Reference: first of 2 rows used`, row 5 `Duplicate (not used)`. `T8604` repeats on both sides: Comparison row 7 ' +
      'and Reference row 6 (750000 each) are used, TRUE, Note `Comparison: first of 2 rows used; Reference: first of 2 rows ' +
      'used`, Comparison row 8 and Reference row 7 `Duplicate (not used)`. Control `T8601` `Found`, TRUE. Summary: 4 ' +
      '`Found`, 5 rows `Duplicate (not used)`, 1 Notional mismatch.',
    notes:
      'Deliberate choice beyond the §13 row: duplicate handling is set to First occurrence on BOTH sides (the row names only the mode), ' +
      'so one key repeats on Comparison only, one on Reference only and one on both, and C7\'s Reference-side note and ' +
      'joined note (`Comparison: …; Reference: …`) are tested as well as the Comparison note. ' +
      'The data of DU-06 and DU-07 is the same (Trade IDs `T86xx` and `T87xx`), so First and Last occurrence give opposite ' +
      'Match results on `T8x02` and `T8x03`. The rows of each duplicate key are contiguous, so ordering the grid by the key\'s ' +
      'first row (C4) or by the row used gives the same order.',
  },
  {
    id: 'DU-07',
    title: 'Last occurrence',
    kind: 'engine',
    sheets: sheets(
      'DU-07',
      [
        TNC,
        ['T8701', n(1000000), 'Barclays'],
        ['T8702', n(2000000), 'HSBC'],
        ['T8702', n(2500000), 'HSBC'],
        ['T8702', n(3000000), 'HSBC'],
        ['T8703', n(500000), 'UBS'],
        ['T8704', n(750000), 'Nomura'],
        ['T8704', n(800000), 'Nomura'],
      ],
      [
        TNC,
        ['T8701', n(1000000), 'Barclays'],
        ['T8702', n(3000000), 'HSBC'],
        ['T8703', n(500000), 'UBS'],
        ['T8703', n(450000), 'UBS'],
        ['T8704', n(750000), 'Nomura'],
        ['T8704', n(800000), 'Nomura'],
      ],
    ),
    runs: [
      { name: 'DU-07', setup: setup('DU-07', { comparisonHandling: 'Last occurrence', referenceHandling: 'Last occurrence' }) },
    ],
    outcome:
      'The DU-06 data with Last occurrence on both sides. `T8702`: Comparison row 5 (3000000) is used, Notional TRUE ' +
      'against 3000000, Note `Comparison: last of 3 rows used`, rows 3 and 4 `Duplicate (not used)`. `T8703`: Reference ' +
      'row 5 (450000) is used, Notional FALSE against Comparison 500000, Note `Reference: last of 2 rows used`, row 4 ' +
      '`Duplicate (not used)`. `T8704`: Comparison row 8 and Reference row 7 (800000 each) are used, TRUE, Note ' +
      '`Comparison: last of 2 rows used; Reference: last of 2 rows used`, Comparison row 7 and Reference row 6 `Duplicate ' +
      '(not used)`. Control `T8701` `Found`, TRUE. Summary: 4 `Found`, 5 rows `Duplicate (not used)`, 1 Notional mismatch.',
    notes:
      'Deliberate choice beyond the §13 row: duplicate handling is set to Last occurrence on BOTH sides (the row names only the mode), ' +
      'so one key repeats on Comparison only, one on Reference only and one on both, and C7\'s Reference-side note and ' +
      'joined note (`Comparison: …; Reference: …`) are tested as well as the Comparison note. ' +
      'The data is DU-06\'s; the rows of each duplicate key are contiguous, so ordering the grid by the key\'s first row ' +
      '(C4) or by the row used gives the same order.',
  },
  {
    id: 'DU-08',
    title: 'Key repeats on both sides: Comparison First occurrence, Reference Exclude',
    kind: 'engine',
    sheets: sheets(
      'DU-08',
      [
        TNC,
        ['T8801', n(1000000), 'Barclays'],
        ['T8802', n(2000000), 'HSBC'],
        ['T8802', n(2400000), 'HSBC'],
        ['T8803', n(500000), 'UBS'],
        ['T8803', n(600000), 'UBS'],
      ],
      [
        TNC,
        ['T8801', n(1000000), 'Barclays'],
        ['T8802', n(2000000), 'HSBC'],
        ['T8802', n(2400000), 'HSBC'],
        ['T8803', n(500000), 'UBS'],
      ],
    ),
    runs: [{ name: 'DU-08', setup: setup('DU-08', { comparisonHandling: 'First occurrence', referenceHandling: 'Exclude' }) }],
    outcome:
      '`T8802` repeats on both sides (Comparison rows 3, 4; Reference rows 3, 4). Reference handling is Exclude, so the key ' +
      'is excluded entirely although Comparison uses First occurrence: all four rows are `Duplicate (excluded)` (none ' +
      '`Duplicate (not used)`), the key is not in the grid, and Duplicates lists it repeating on Comparison and Reference ' +
      'with handling `Excluded` on both. Contrast `T8803`, which repeats on Comparison only: First occurrence uses row 5 ' +
      '(500000, TRUE against Reference row 5), Note `Comparison: first of 2 rows used`, row 6 `Duplicate (not used)`. ' +
      'Control `T8801` `Found`, TRUE.',
  },
  {
    id: 'DU-09',
    title: '**[Aggregate this side]** in the live key check',
    kind: 'ui',
    sheets: sheets(
      'DU-09',
      [
        TNQ,
        ['T8901', n(1000000), n(10)],
        ['T8902', n(2000000), n(20)],
        ['T8902', n(500000), n(5)],
        ['T8903', n(750000), n(7)],
        ['T8904', n(300000), n(3)],
        ['T8904', n(200000), n(2)],
        ['T8904', n(100000), n(1)],
      ],
      [TNQ, ['T8901', n(1000000), n(10)], ['T8902', n(2500000), n(25)], ['T8903', n(750000), n(7)], ['T8904', n(600000), n(6)]],
    ),
    runs: [
      { name: 'DU-09', setup: setup('DU-09', { compares: ['Notional', 'Quantity'] }) },
      {
        name: 'DU-09-aggregated',
        setup: setup('DU-09', { compares: ['Notional', 'Quantity'], comparisonAggregation: 'Aggregate by key', fn: 'Sum' }),
      },
    ],
    outcome:
      'With Setup DU-09 the live key check shows `⚠ 2 keys repeat in Comparison.xlsx (5 rows). Handling: Exclude.` (`T8902` on ' +
      '2 rows, `T8904` on 3) with **[Review]** and **[Aggregate this side]**. Clicking **[Aggregate this side]** sets ' +
      'Comparison to *Aggregate by key*, enables the Aggregation function column with `Sum` on both Compare Pairs and ' +
      'disables Comparison duplicate handling; the Setup then equals run DU-09-aggregated, and the duplicate line is ' +
      'replaced by `Comparison.xlsx: 7 rows → 4 groups after aggregation`. Run DU-09-aggregated: the Comparison groups sum to ' +
      'the Reference values (`T8902` 2500000 / 25, `T8904` 600000 / 6), so 4 keys `Found`, every Match TRUE, and no ' +
      'duplicate keys (an aggregated side has none).',
    notes:
      'Both Compare Pairs are numeric, so the default `Sum` passes validation. Run DU-09-aggregated keeps Comparison ' +
      'duplicate handling `Exclude` (the setting is kept but disabled while the side is aggregated, §4.6). Ruling: on an ' +
      'aggregated side the summary\'s `duplicateKeys` and `duplicateRows` are 0, because duplicates are detected only on a ' +
      'side that is not aggregated (§6.3).',
  },
  {
    id: 'DU-10',
    title: 'Run with duplicates present',
    kind: 'ui',
    sheets: sheets(
      'DU-10',
      [
        TNC,
        ['T9001', n(1000000), 'Barclays'],
        ['T9002', n(2000000), 'HSBC'],
        ['T9002', n(2100000), 'HSBC'],
        ['T9003', n(500000), 'UBS'],
        ['T9003', n(550000), 'UBS'],
        ['T9004', n(750000), 'Nomura'],
        ['T9004', n(800000), 'Nomura'],
      ],
      [
        TNC,
        ['T9001', n(1000000), 'Barclays'],
        ['T9002', n(2000000), 'HSBC'],
        ['T9003', n(500000), 'UBS'],
        ['T9004', n(750000), 'Nomura'],
        ['T9005', n(300000), 'Citibank'],
        ['T9005', n(300000), 'Citibank'],
        ['T9006', n(250000), 'BNP Paribas'],
        ['T9006', n(260000), 'BNP Paribas'],
      ],
    ),
    runs: [{ name: 'DU-10', setup: setup('DU-10', { comparisonHandling: 'First occurrence', referenceHandling: 'Exclude' }) }],
    outcome:
      'Three keys repeat on Comparison only (`T9002`, `T9003`, `T9004`) and two on Reference only (`T9005`, `T9006`). Run ' +
      'shows the pop-up `There are 5 duplicate keys (Comparison.xlsx: 3, Reference.xlsx: 2). Do you want to proceed?` with **[Proceed]** ' +
      'and **[Cancel]**. Cancel returns to the setup screen without running. Proceed runs with each side\'s handling: ' +
      'Comparison First occurrence uses rows 3, 5 and 7 (`Found`, TRUE, 3 rows `Duplicate (not used)`), and Reference ' +
      'Exclude excludes `T9005` and `T9006`; with control `T9001`, 4 keys `Found` and 2 keys `Duplicate (excluded)`.',
    notes:
      'Deliberate choice beyond the §13 default: Comparison duplicate handling is First occurrence instead of Exclude ' +
      '(Reference stays Exclude), so §6.5 "Proceed runs the comparison, using each side\'s duplicate handling setting" is ' +
      'observable: the Comparison keys are `Found` from their first rows while the Reference keys are excluded. Every ' +
      'repeating key repeats on one side only, so the total (5) is the same whether the pop-up counts distinct keys or ' +
      'adds the two side counts (C17).',
  },
  {
    id: 'DU-11',
    title: 'Run with no duplicates',
    kind: 'ui',
    sheets: sheets(
      'DU-11',
      [TNC, ['T9101', n(1000000), 'Barclays'], ['T9102', n(2000000), 'HSBC'], ['T9103', n(500000), 'UBS']],
      [TNC, ['T9101', n(1000000), 'Barclays'], ['T9102', n(2000000), 'HSBC'], ['T9103', n(500000), 'UBS']],
    ),
    runs: [{ name: 'DU-11', setup: setup('DU-11') }],
    outcome:
      'Every key is unique on both sides (`T9101`, `T9102`, `T9103`). Run goes straight to the results with no pop-up: 3 ' +
      'keys `Found`, every Match TRUE.',
  },
  {
    id: 'DU-12',
    title: 'Duplicate Review screen',
    kind: 'ui',
    sheets: sheets(
      'DU-12',
      [
        ['Trade ID', 'Book', 'Notional', 'Quantity', 'Counterparty', 'Trader'],
        ['T9201', 'FX-LDN', amount(1000000), n(100), 'Barclays', 'A. Shah'],
        ['T9201', 'FX-LDN', amount(1250000), n(100), 'BARCLAYS', 'R. Iyer'],
        ['T9202', 'IR-LDN', amount(2000000), n(200), 'HSBC', 'A. Shah'],
        ['T9203', 'FX-LDN', amount(500000), n(50), 'UBS', 'R. Iyer'],
        ['T9203', 'FX-LDN', amount(500000), n(50), 'UBS', 'R. Iyer'],
      ],
      [
        ['Trade ID', 'Region', 'Notional Amt', 'Quantity', 'Counterparty', 'Status'],
        ['T9201', 'EMEA', '1,000,000.00', '100.00', 'barclays', 'Live'],
        ['T9201', 'EMEA', n(1000000), n(100), 'Barclays', 'Amended'],
        ['T9202', 'EMEA', n(2000000), n(200), 'HSBC', 'Live'],
        ['T9203', 'EMEA', n(500000), n(50), 'UBS', 'Live'],
      ],
    ),
    runs: [{ name: 'DU-12', setup: setup('DU-12', { compares: [['Notional', 'Notional Amt'], 'Quantity', 'Counterparty'] }) }],
    outcome:
      'Duplicate Review lists `T9201 — Comparison: 2, Reference: 2` and `T9203 — Comparison: 2, Reference: 1`. For `T9201` ' +
      'it stacks Comparison rows 2, 3 and Reference rows 2, 3. Columns in §6.7 order: Trade ID; `Notional / Notional Amt`, ' +
      'Quantity, Counterparty; Comparison remaining Book, Trader; Reference remaining Region, Status. The line reads ' +
      '`Same in every row: Trade ID, Quantity, Counterparty, Book, Region`: Quantity is the same only as numbers (100, 100, ' +
      'text `100.00`, 100), Counterparty only case-insensitively (`Barclays`, `BARCLAYS`, `barclays`, `Barclays`). ' +
      '`Notional / Notional Amt` (1,000,000.00, 1,250,000.00, text `1,000,000.00`, 1000000), Trader (`A. Shah`, `R. Iyer`) ' +
      'and Status (`Live`, `Amended`) differ: shown in full with original values and highlighted. `T9203` (exact copies on ' +
      'Comparison) has every column in the Same line.',
    notes:
      'Rulings (for owner confirmation): (1) Key Pair columns are paired columns (§6.7 layout step 1) and follow the ' +
      'same/differ rule like Compare Pair columns ("A paired column is the same when every stacked row … has the same ' +
      'value"), so `Trade ID` is in the Same line. The §6.7 example (`Same in every row: Counterparty, Currency, Book` for ' +
      'key `T123|BOOKA`) is inconsistent with any single reading: it omits the Trade ID key column, which is the same on ' +
      'every row, yet lists `Book` (also a key column) last, out of layout order; so it decides neither point. ' +
      '(2) The Same line names columns by their §6.7 heading (`Notional / Notional Amt` for a pair whose headers differ), ' +
      'in column-layout order. (3) Same columns are not shown as columns, only named in the Same line; the differing ' +
      'columns are shown in column-layout order. (4) Stacked rows: Comparison rows first, then Reference rows, each in ' +
      'source row order. (5) Remaining columns keep their sheet column order. The remaining columns have different names ' +
      'on the two sides, so no heading appears twice. `T9201` repeats on both sides, so the duplicate pop-up count for this ' +
      'run depends on an unruled point (one key or two); no DU-12 assertion depends on the pop-up. ' +
      'Per C17, the Reference live key check line would be the singular `1 keys repeat in Reference.xlsx (2 rows)` wording, ' +
      'which is unruled, so it is deliberately not asserted (only the Comparison line is).',
  },
];
