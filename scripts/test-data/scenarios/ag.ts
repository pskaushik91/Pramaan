/**
 * Aggregation scenarios AG-01 to AG-16 (SPEC §13, Aggregation; SPEC §4.4, §4.5, §4.8 Aggregation, §7, §8).
 *
 * One small sheet per scenario in `Comparison.xlsx` and `Reference.xlsx`, named after the scenario ID (AG-16 reuses
 * the AG-07 sheets). Every Setup uses the §13 defaults (Threshold 0, Ignore sign off, Exclude) except for the
 * aggregation the scenario is about. Unless stated otherwise the Comparison side is *Aggregate by key* and the
 * Reference side is not aggregated: the Comparison sheet holds one row per trade leg (`Trade ID`, `Leg ID`,
 * `Notional`) and the Reference sheet one row per trade (`Trade ID`, `Notional`). `Leg ID` is in no pair, so it is
 * not carried into the aggregated data (§7). Every Trade ID is 5 characters (`T0101` …), so no key is padded.
 * Numbers are General number cells (Excel shows their shortest form).
 *
 * Representation on an aggregated side: `prepared.<side>.rows` lists every non-empty source row with its own original
 * compare values and its key's status; `groups` lists each group (displayed key = its first row in source order, its
 * rows, and the aggregated value per compare column, C10). The grid shows the aggregated value, and its `sourceRows`
 * are all rows of the group (drill-down, §7, §9.2).
 *
 * AG-01 to AG-15 are engine scenarios (AG-12 is blocked by validation); AG-16 is a results-screen scenario.
 * Expected results are in `test-data/expected/AG-*.json`, worked out by hand.
 */
import type { CellValue, Scenario, SheetData } from '../model';
import type { SetupFile } from '../setup-schema';

// ---------------------------------------------------------------- helpers

/** A number cell in General format (Excel shows its shortest form). */
const n = (value: number): CellValue => ({ number: value });

/** The same sheet name in both workbooks: the scenario ID. */
function sheets(
  id: string,
  comparison: CellValue[][],
  reference: CellValue[][],
  comparisonMerges?: string[],
): { comparison: SheetData[]; reference: SheetData[] } {
  const c: SheetData = comparisonMerges ? { name: id, rows: comparison, merges: comparisonMerges } : { name: id, rows: comparison };
  return { comparison: [c], reference: [{ name: id, rows: reference }] };
}

type Aggregation = SetupFile['comparison']['aggregation'];
type Handling = SetupFile['comparison']['duplicateHandling'];
type AggregationFunction = NonNullable<SetupFile['comparePairs'][number]['function']>;

interface SetupOptions {
  /** Compare Pairs as `[Comparison header, Reference header, function]`. Default: Notional / Notional, Sum. */
  compares?: [string, string, AggregationFunction][];
  comparisonAggregation?: Aggregation;
  referenceAggregation?: Aggregation;
  referenceHandling?: Handling;
  ignoreSign?: boolean;
}

/**
 * A Setup on `Comparison.xlsx` / `Reference.xlsx`, sheet `sheet`, Key Pair `Trade ID`. Defaults: Comparison
 * *Aggregate by key*, Reference not aggregated, Exclude on both sides, Threshold 0, Ignore sign off.
 */
function setup(sheet: string, o: SetupOptions = {}): SetupFile {
  return {
    format: 'pramaan-setup',
    formatVersion: 1,
    comparison: {
      file: 'Comparison.xlsx',
      sheet,
      aggregation: o.comparisonAggregation ?? 'Aggregate by key',
      duplicateHandling: 'Exclude',
    },
    reference: {
      file: 'Reference.xlsx',
      sheet,
      aggregation: o.referenceAggregation ?? 'None',
      duplicateHandling: o.referenceHandling ?? 'Exclude',
    },
    keyPairs: [{ comparison: 'Trade ID', reference: 'Trade ID' }],
    comparePairs: (o.compares ?? [['Notional', 'Notional', 'Sum']]).map(([comparison, reference, fn]) => ({
      comparison,
      reference,
      function: fn,
    })),
    threshold: 0,
    ignoreSign: o.ignoreSign ?? false,
  };
}

/** Comparison headers: one row per trade leg. */
const LEGS = ['Trade ID', 'Leg ID', 'Notional'];
/** Reference headers: one row per trade. */
const TRADES = ['Trade ID', 'Notional'];

// AG-07's sheets, reused by AG-16.
const ag07Sheets = sheets(
  'AG-07',
  [
    LEGS,
    ['T0701', 'L1', n(1000000)],
    ['T0702', 'L1', n(600000)],
    ['T0702', 'L2', n(400000)],
    ['T0703', 'L1', n(300000)],
    ['T0703', 'L2', n(200000)],
    ['T0703', 'L3', n(100000)],
  ],
  [
    ['Trade ID', 'Cashflow ID', 'Notional'],
    ['T0701', 'CF1', n(1000000)],
    ['T0702', 'CF1', n(250000)],
    ['T0703', 'CF1', n(300000)],
    ['T0702', 'CF2', n(750000)],
    ['T0703', 'CF2', n(250000)],
  ],
);
const ag07Setup = (): SetupFile => setup('AG-07', { referenceAggregation: 'Aggregate by key' });

const AGGREGATED_SIDE_RULING =
  'Ruling (applies to every AG scenario): on an aggregated side, `prepared.rows` lists every non-empty source row with ' +
  'its own original compare values and the status of its key; `groups` lists each group (displayed key from its first ' +
  'row in source order, its rows, the aggregated values); the grid shows the aggregated value and its `sourceRows` are ' +
  'all rows of the group; the side reports 0 duplicate keys and rows (§6.3).';

const AGGREGATED_NUMBER_RULING =
  'The aggregated `number` is stored rounded to 10 dp and compared after rounding, per C10.';

// ---------------------------------------------------------------- scenarios

export const agScenarios: Scenario[] = [
  {
    id: 'AG-01',
    title: 'Sum',
    kind: 'engine',
    sheets: sheets(
      'AG-01',
      [
        LEGS,
        ['T0101', 'L1', n(1000000)],
        ['T0102', 'L1', n(500000)],
        ['T0102', 'L2', n(-200000)],
        ['T0103', 'L1', n(250000)],
        ['T0102', 'L3', n(100000)],
        ['T0103', 'L2', n(250000)],
      ],
      [TRADES, ['T0101', n(1000000)], ['T0102', n(400000)], ['T0103', n(600000)]],
    ),
    runs: [{ name: 'AG-01', setup: setup('AG-01') }],
    outcome:
      'Comparison is aggregated with Sum on Notional. `T0102` (rows 3, 4 and 6, not contiguous) sums to the signed total ' +
      '500000 − 200000 + 100000 = 400000, equal to the Reference, TRUE. `T0103` (rows 5 and 7) sums to 500000 against ' +
      'Reference 600000, FALSE. Control `T0101` (one row) 1000000, TRUE. 3 keys `Found`, 1 Notional mismatch, no data issues.',
    notes: AGGREGATED_SIDE_RULING,
  },
  {
    id: 'AG-02',
    title: 'Count on a numeric column and on a text column (e.g. a Leg ID column)',
    kind: 'engine',
    sheets: sheets(
      'AG-02',
      [
        LEGS,
        ['T0201', 'L1', n(1000000)],
        ['T0202', 'L1', n(500000)],
        ['T0202', 'L2', 'TBC'],
        ['T0202', 'L3', null],
        ['T0202', 'L4', '-'],
        ['T0203', 'L1', { date: '2027-03-15' }],
        ['T0203', 'L2', { error: '#N/A' }],
      ],
      [
        ['Trade ID', 'Leg Count', 'Notional Count'],
        ['T0201', n(1), n(1)],
        ['T0202', n(4), n(3)],
        ['T0203', n(3), n(2)],
      ],
    ),
    runs: [
      {
        name: 'AG-02',
        setup: setup('AG-02', {
          compares: [
            ['Leg ID', 'Leg Count', 'Count'],
            ['Notional', 'Notional Count', 'Count'],
          ],
        }),
      },
    ],
    outcome:
      'Comparison is aggregated with Count on `Leg ID` (text) and on `Notional` (mixed: numbers, text, a date, an error ' +
      'and an empty cell); validation does not block either column, since Count needs no numbers. Count counts non-blank values of any type (§7). `T0202` (rows 3-6): Leg ID count 4 (`L1` to `L4`); ' +
      'Notional count 3: the number 500000, the text `TBC` and the lone `-` (row 6, which is 0) are counted, the empty ' +
      'cell of row 5 is not; both TRUE against the Reference counts 4 and 3. `T0203` (rows 7-8): Notional count 2: the ' +
      'date cell 15/03/2027 (row 7) and the error cell `#N/A` (row 8) are both counted (the first-error rule applies only ' +
      'to Sum/Min/Max/Avg, C10), TRUE against Reference 2; Leg ID count 2 against Reference 3, FALSE. Control `T0201`: ' +
      'counts 1 and 1, TRUE. `TBC`, `-` and the date raise no data issue in a Count column (C8); the `#N/A` cell raises one ' +
      '`Excel error value` issue (Comparison, row 8, Notional). 3 keys `Found`, 1 Leg ID mismatch.',
    notes:
      'The date cell and the error cell in the Notional column are deliberate data-entry errors, placed so that an ' +
      'implementation that skips a lone `-`, a date or an error value, or that returns the error as the Count result, ' +
      'gives a different Count and a FALSE Match.',
  },
  {
    id: 'AG-03',
    title: 'Min',
    kind: 'engine',
    sheets: sheets(
      'AG-03',
      [
        LEGS,
        ['T0301', 'L1', n(1000000)],
        ['T0302', 'L1', n(500000)],
        ['T0302', 'L2', n(-200000)],
        ['T0302', 'L3', null],
        ['T0303', 'L1', n(300000)],
        ['T0303', 'L2', n(100000)],
      ],
      [TRADES, ['T0301', n(1000000)], ['T0302', n(-200000)], ['T0303', n(300000)]],
    ),
    runs: [{ name: 'AG-03', setup: setup('AG-03', { compares: [['Notional', 'Notional', 'Min']] }) }],
    outcome:
      'Comparison is aggregated with Min on Notional. `T0302` (500000, −200000 and an empty cell) gives −200000: the ' +
      'smallest signed value, with the blank ignored; TRUE against Reference −200000. `T0303` (300000, 100000) gives ' +
      '100000 against Reference 300000 (its first row\'s value), FALSE. Control `T0301` 1000000, TRUE. 3 keys `Found`, ' +
      '1 Notional mismatch, no data issues.',
  },
  {
    id: 'AG-04',
    title: 'Max',
    kind: 'engine',
    sheets: sheets(
      'AG-04',
      [
        LEGS,
        ['T0401', 'L1', n(1000000)],
        ['T0402', 'L1', n(-500000)],
        ['T0402', 'L2', n(-200000)],
        ['T0402', 'L3', null],
        ['T0403', 'L1', n(100000)],
        ['T0403', 'L2', n(300000)],
      ],
      [TRADES, ['T0401', n(1000000)], ['T0402', n(-200000)], ['T0403', n(100000)]],
    ),
    runs: [{ name: 'AG-04', setup: setup('AG-04', { compares: [['Notional', 'Notional', 'Max']] }) }],
    outcome:
      'Comparison is aggregated with Max on Notional. `T0402` (−500000, −200000 and an empty cell) gives −200000: the ' +
      'blank is ignored, not read as 0 (which would give 0); TRUE against Reference −200000. `T0403` (100000, 300000) ' +
      'gives 300000 against Reference 100000 (its first row\'s value), FALSE. Control `T0401` 1000000, TRUE. 3 keys ' +
      '`Found`, 1 Notional mismatch, no data issues.',
  },
  {
    id: 'AG-05',
    title: 'Avg',
    kind: 'engine',
    sheets: sheets(
      'AG-05',
      [
        LEGS,
        ['T0501', 'L1', n(1000000)],
        ['T0502', 'L1', n(300000)],
        ['T0502', 'L2', n(500000)],
        ['T0502', 'L3', null],
        ['T0503', 'L1', n(200000)],
        ['T0503', 'L2', n(-100000)],
      ],
      [TRADES, ['T0501', n(1000000)], ['T0502', n(400000)], ['T0503', n(100000)]],
    ),
    runs: [{ name: 'AG-05', setup: setup('AG-05', { compares: [['Notional', 'Notional', 'Avg']] }) }],
    outcome:
      'Comparison is aggregated with Avg on Notional. `T0502` (300000, 500000 and an empty cell) gives 400000: the mean ' +
      'of the 2 non-blank values (the blank is not counted as 0, which would give 266666.67); TRUE against Reference ' +
      '400000. `T0503` (200000, −100000) gives the signed mean 50000 against Reference 100000 (the Sum), FALSE. Control ' +
      '`T0501` 1000000, TRUE. 3 keys `Found`, 1 Notional mismatch, no data issues.',
  },
  {
    id: 'AG-06',
    title: 'Only the Comparison side aggregated',
    kind: 'engine',
    sheets: sheets(
      'AG-06',
      [
        LEGS,
        ['T0601', 'L1', n(1000000)],
        ['T0602', 'L1', n(600000)],
        ['T0602', 'L2', n(400000)],
        ['T0603', 'L1', n(300000)],
        ['T0603', 'L2', n(200000)],
      ],
      [TRADES, ['T0601', n(1000000)], ['T0602', n(1000000)], ['T0603', n(500000)], ['T0603', n(500000)]],
    ),
    runs: [{ name: 'AG-06', setup: setup('AG-06') }],
    outcome:
      'Comparison is aggregated (Sum on Notional); Reference is not, with duplicate handling Exclude. `T0602` (Comparison ' +
      'rows 3 and 4) sums to 1000000 and is compared with the single Reference row 3 (1000000), TRUE. `T0603` repeats on ' +
      'Reference (rows 4 and 5, exact copies): Reference Exclude still applies, so the key is excluded entirely, although ' +
      'the Comparison group would sum to 500000. Comparison rows 5 and 6 and Reference rows 4 and 5 are `Duplicate ' +
      '(excluded)`, and the Duplicates section lists `T0603` repeating on Reference with handling `Excluded`. Control ' +
      '`T0601` TRUE. 2 keys `Found`, 1 key `Duplicate (excluded)`; Comparison 0 duplicate keys (aggregated side).',
    notes:
      'Ruling: duplicate handling (§4.7 step 5) comes before aggregation (step 6), and an excluded key is "excluded from ' +
      'the comparison entirely" (§6.6), so the excluded key `T0603` forms no group: `groups` on the Comparison side lists ' +
      'only `T0601` and `T0602`, while Comparison rows 5 and 6 stay in the prepared rows with status `Duplicate ' +
      '(excluded)`. The duplicate entry lists those Comparison rows (5, 6), but the Comparison side\'s `duplicateKeys` is ' +
      '0 (an aggregated side has no duplicates, §6.3). Exactly one key repeats on Reference, so the duplicate pop-up and ' +
      'the live key check would use the singular-vs-plural wording that is not ruled (C17): UI tasks must not use AG-06 ' +
      'for pop-up or live-key-check text.',
  },
  {
    id: 'AG-07',
    title: 'Both sides aggregated',
    kind: 'engine',
    sheets: ag07Sheets,
    runs: [{ name: 'AG-07', setup: ag07Setup() }],
    outcome:
      'Both sides are aggregated with Sum on Notional; the Reference sheet splits each trade into cashflows ' +
      '(`Cashflow ID`, not in any pair), its rows not contiguous. `T0702`: Comparison rows 3 and 4 (600000 + 400000) give ' +
      '1000000 and Reference rows 3 and 5 (250000 + 750000) give 1000000, TRUE although no single row matches. `T0703`: ' +
      'Comparison rows 5-7 give 600000 and Reference rows 4 and 6 give 550000, FALSE. Control `T0701` (one row each ' +
      'side) TRUE. 3 keys `Found`, 1 Notional mismatch, no data issues.',
  },
  {
    id: 'AG-08',
    title: 'Group with +300 and −500 (Sum), against a Reference value of 200',
    kind: 'engine',
    sheets: sheets(
      'AG-08',
      [LEGS, ['T0801', 'L1', n(1000000)], ['T0802', 'L1', n(300)], ['T0802', 'L2', n(-500)]],
      [TRADES, ['T0801', n(1000000)], ['T0802', n(200)]],
    ),
    runs: [
      { name: 'AG-08', setup: setup('AG-08') },
      { name: 'AG-08-ignore-sign-on', setup: setup('AG-08', { ignoreSign: true }) },
    ],
    outcome:
      'Comparison is aggregated with Sum. `T0802` (rows 3 and 4: 300 and −500) sums to −200. Run AG-08 (Ignore sign ' +
      'off): |200 − (−200)| = 400, FALSE. Run AG-08-ignore-sign-on: |200| − |−200| = 0, TRUE; aggregation comes first and ' +
      'the absolute value is taken of the result (taking it row by row would give 800, FALSE). Control `T0801` TRUE in ' +
      'both runs. The grid shows the aggregated value −200 in both runs.',
  },
  {
    id: 'AG-09',
    title: 'Group where every value is blank',
    kind: 'engine',
    sheets: sheets(
      'AG-09',
      [
        ['Trade ID', 'Notional', 'Fee', 'Commission', 'Accrued', 'Settlement Ref'],
        ['T0901', n(1000000), n(50), n(20), n(10), 'STL-0901'],
        ['T0902', null, null, null, null, null],
        ['T0902', null, null, null, null, 'N/A'],
      ],
      [
        ['Trade ID', 'Notional', 'Fee', 'Commission', 'Accrued', 'Settlement Count'],
        ['T0901', n(1000000), n(50), n(20), n(10), n(1)],
        ['T0902', null, null, null, null, n(0)],
      ],
    ),
    runs: [
      {
        name: 'AG-09',
        setup: setup('AG-09', {
          compares: [
            ['Notional', 'Notional', 'Sum'],
            ['Fee', 'Fee', 'Min'],
            ['Commission', 'Commission', 'Max'],
            ['Accrued', 'Accrued', 'Avg'],
            ['Settlement Ref', 'Settlement Count', 'Count'],
          ],
        }),
      },
    ],
    outcome:
      'Comparison is aggregated with a different function on each of five columns: Notional Sum, Fee Min, Commission ' +
      'Max, Accrued Avg, Settlement Ref Count. Every compare value of group `T0902` (rows 3 and 4) is blank (empty cells, ' +
      'and the placeholder `N/A` in Settlement Ref row 4), so its Sum, Min, Max and Avg are blank and its Count is 0. ' +
      'They are compared with Reference blanks (blank vs blank, TRUE) and Reference Count 0 (TRUE). Control `T0901` ' +
      'gives the numeric values that let the columns pass validation, every Match TRUE. 2 keys `Found`, no data issues.',
    notes:
      'One Compare Pair per function, each on its own column, because a header may be used only once per side within a ' +
      'table (§4.8). The placeholder `N/A` (text, not the error `#N/A`) is blank (§7), so it is neither counted nor a data issue.',
  },
  {
    id: 'AG-10',
    title: 'Numbers stored as text in a Sum column',
    kind: 'engine',
    sheets: sheets(
      'AG-10',
      [
        LEGS,
        ['T1001', 'L1', n(1000000)],
        ['T1002', 'L1', '1,250.00'],
        ['T1002', 'L2', '750'],
        ['T1002', 'L3', n(500)],
        ['T1003', 'L1', '2,000'],
        ['T1003', 'L2', '(500)'],
      ],
      [TRADES, ['T1001', n(1000000)], ['T1002', n(2500)], ['T1003', n(1500)]],
    ),
    runs: [{ name: 'AG-10', setup: setup('AG-10') }],
    outcome:
      'Comparison is aggregated with Sum on Notional, which holds text cells. `T1002`: text `1,250.00` (1250) + text `750` ' +
      '+ number 500 = 2500; `T1003`: text `2,000` (2000) + text `(500)` (−500) = 1500. Both equal the Reference numbers, ' +
      'TRUE. Control `T1001` TRUE. The prepared rows keep the text values as stored; no data issues (none of the texts ' +
      'is a possible decimal comma).',
  },
  {
    id: 'AG-11',
    title: 'A stray `TBC` in a Sum column',
    kind: 'engine',
    sheets: sheets(
      'AG-11',
      [LEGS, ['T1101', 'L1', n(1000000)], ['T1102', 'L1', n(500000)], ['T1102', 'L2', 'TBC'], ['T1102', 'L3', n(250000)]],
      [TRADES, ['T1101', n(1000000)], ['T1102', n(750000)]],
    ),
    runs: [{ name: 'AG-11', setup: setup('AG-11') }],
    outcome:
      'Comparison is aggregated with Sum on Notional. The text `TBC` in row 4 does not block the run; it is treated as ' +
      'blank, so `T1102` sums 500000 + 250000 = 750000, TRUE against the Reference. One data issue: Comparison, row 4, ' +
      'Notional, `TBC`, `Non-numeric value in aggregated column`. Control `T1101` TRUE.',
  },
  {
    id: 'AG-12',
    title: 'All-text column set to Sum',
    kind: 'engine',
    sheets: sheets(
      'AG-12',
      [
        ['Trade ID', 'Leg ID', 'Notional', 'Counterparty'],
        ['T1201', 'L1', n(1000000), 'Barclays'],
        ['T1202', 'L1', n(500000), 'HSBC'],
        ['T1202', 'L2', n(250000), 'HSBC'],
      ],
      [
        ['Trade ID', 'Notional', 'Counterparty'],
        ['T1201', n(1000000), 'Barclays'],
        ['T1202', n(750000), 'HSBC'],
      ],
    ),
    runs: [
      {
        name: 'AG-12',
        setup: setup('AG-12', {
          compares: [
            ['Notional', 'Notional', 'Sum'],
            ['Counterparty', 'Counterparty', 'Sum'],
          ],
        }),
      },
    ],
    outcome:
      'Comparison is aggregated, with Sum on Notional (numeric) and on Counterparty (text only: `Barclays`, `HSBC`). ' +
      'Counterparty has no numeric value on the aggregated side, so validation blocks the run with one failure on ' +
      'Compare Pairs row 2 naming the column `Counterparty` and the function `Sum`. The Reference side is not ' +
      'aggregated, so its Counterparty column is not checked.',
  },
  {
    id: 'AG-13',
    title: '`#N/A` in one row of a Sum group',
    kind: 'engine',
    sheets: sheets(
      'AG-13',
      [
        LEGS,
        ['T1301', 'L1', n(1000000)],
        ['T1302', 'L1', n(500000)],
        ['T1302', 'L2', { error: '#N/A' }],
        ['T1302', 'L3', n(250000)],
        ['T1303', 'L1', n(100000)],
        ['T1303', 'L2', { error: '#REF!' }],
        ['T1303', 'L3', { error: '#N/A' }],
      ],
      [TRADES, ['T1301', n(1000000)], ['T1302', n(750000)], ['T1303', { error: '#REF!' }]],
    ),
    runs: [{ name: 'AG-13', setup: setup('AG-13') }],
    outcome:
      'Comparison is aggregated with Sum on Notional. `T1302` holds the error cell `#N/A` in row 4, so its group result ' +
      'is `#N/A` (not 750000, the sum of the other rows); under §8.4 `#N/A` against the Reference number 750000 is FALSE. ' +
      '`T1303` holds `#REF!` (row 7) then `#N/A` (row 8): the result is the first error in source order, `#REF!`, which ' +
      'equals the Reference error cell `#REF!`, TRUE. Control `T1301` TRUE. One `Excel error value` data issue per error ' +
      'cell: Comparison rows 4, 7 and 8, and Reference row 4 (4 in all); the group results add none (C8).',
  },
  {
    id: 'AG-14',
    title: 'Floating-point sum (0.1 + 0.2) against 0.3, Threshold 0',
    kind: 'engine',
    sheets: sheets(
      'AG-14',
      [LEGS, ['T1401', 'L1', n(1000000)], ['T1402', 'L1', n(0.1)], ['T1402', 'L2', n(0.2)]],
      [TRADES, ['T1401', n(1000000)], ['T1402', n(0.3)]],
    ),
    runs: [{ name: 'AG-14', setup: setup('AG-14') }],
    outcome:
      'Comparison is aggregated with Sum, Threshold 0. `T1402` sums 0.1 + 0.2 (0.30000000000000004 in floating point); ' +
      'rounded to 10 decimal places it equals the Reference 0.3, TRUE. The aggregated value is shown as `0.3` (C10). ' +
      'Control `T1401` TRUE.',
    notes: AGGREGATED_NUMBER_RULING,
  },
  {
    id: 'AG-15',
    title: 'Vertical merged range in a Sum column',
    kind: 'engine',
    sheets: sheets(
      'AG-15',
      [
        LEGS,
        ['T1501', 'L1', n(1000000)],
        ['T1502', 'L1', n(250000)],
        ['T1502', 'L2', null],
        ['T1502', 'L3', null],
      ],
      [TRADES, ['T1501', n(1000000)], ['T1502', n(750000)]],
      ['C3:C5'],
    ),
    runs: [{ name: 'AG-15', setup: setup('AG-15') }],
    outcome:
      'Notional `C3:C5` is merged (value 250000) and Comparison is aggregated with Sum. After unmerging, rows 3, 4 and 5 ' +
      'each hold 250000, so `T1502` sums to 750000 (the filled value counted once per row), TRUE against the Reference. ' +
      'One data issue: Comparison, rows 3-5, Notional, 250000, `Merged cell in compare column`. Control `T1501` TRUE.',
  },
  {
    id: 'AG-16',
    title: 'Drill-down from an aggregated row',
    kind: 'results-screen',
    runs: [{ name: 'AG-16', setup: ag07Setup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'Run AG-16 has the Setup of AG-07 (sheet AG-07 of both workbooks, both sides aggregated, Sum on Notional) and gives ' +
      'the same results as run AG-07. Clicking the ' +
      'grid row `T0703` opens the drill-down panel: Comparison source rows 5, 6 and 7 (Notional 300000, 200000, 100000; ' +
      'aggregated 600000) and Reference source rows 4 and 6 (Notional 300000, 250000; aggregated 550000), each with its ' +
      'source row number. In run AG-06 (only Comparison aggregated), clicking `T0602` shows Comparison rows 3 and 4 and ' +
      'the single Reference row 3.',
    notes:
      'Run AG-16 repeats the AG-07 Setup because every scenario declares its own run. The behaviour assertions fix only ' +
      'which source rows appear per side, their source row numbers and their original Notional values; which other ' +
      'columns the drill-down panel shows (for example `Leg ID`) is left to Phase 4.',
  },
];
