/**
 * Row filter scenarios RF-01 to RF-19 (SPEC §13, Row filters; SPEC §4.2a, §4.7, §4.8, §6.4, §8; owner rulings F31, F31c
 * and F31d).
 *
 * One small sheet per scenario in `Comparison.xlsx` and `Reference.xlsx`, named after the scenario ID (RF-14 reuses
 * the RF-09 sheets and RF-16 the RF-04 Setup). Every Key Pair is `Trade ID` / `Trade ID` and every Compare Pair is
 * `Notional` / `Notional`. Every Setup uses the §13 defaults (neither side aggregated, Exclude, Threshold 0, Ignore
 * sign off) except where a scenario says otherwise, and is a format version 2 Setup carrying the row filters of each
 * side. Every Trade ID is 5 characters (`T0101` …), so no key is padded. Numbers are General number cells unless noted.
 * The side labels are `Comparison.xlsx` and `Reference.xlsx` (the role-word rule, SPEC §2).
 *
 * Representation: `prepared.<side>.rows` lists the kept rows only; `prepared.<side>.filteredOutRows` lists the rows the
 * side's row filters removed, and `sourceRows` counts both (rows after skipping empty rows, before row filters). Both
 * sides carry `filteredOutRows` (and the summary's `filteredOutRows` and `strandedKeys`) whenever the run's Setup has a
 * row filter on either side. A side's summary `strandedKeys` counts its `Only in` keys that match only rows the other
 * side's row filters removed (SPEC §6.4, §9.1).
 *
 * RF-01 to RF-13, RF-15, RF-18 and RF-19 are engine scenarios (RF-13 is blocked by validation); RF-14 and RF-17 are setup screen
 * scenarios and RF-16 an export scenario. Expected results are in `test-data/expected/RF-*.json`, worked out by hand.
 */
import type { CellValue, Scenario, SheetData } from '../model';
import type { SetupFile } from '../setup-schema';

// ---------------------------------------------------------------- helpers

type SetupFileV2 = Extract<SetupFile, { formatVersion: 2 }>;
type Filter = SetupFileV2['comparison']['filters'][number];
type Condition = Filter['condition'];

/** A number cell in General format (Excel shows its shortest form). */
const n = (value: number): CellValue => ({ number: value });
/** A number cell with the thousands format `#,##0.00`. */
const money = (value: number): CellValue => ({ number: value, format: '#,##0.00' });

/** A row filter. */
const f = (column: string | null, condition: Condition, ...values: string[]): Filter => ({ column, condition, values });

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

interface SetupOptions {
  comparison?: Filter[];
  reference?: Filter[];
  /** Aggregate the Comparison side by key (Compare Pair function Sum). */
  comparisonAggregated?: boolean;
}

/**
 * A version 2 Setup on `Comparison.xlsx` / `Reference.xlsx`, sheet `sheet`, Key Pair `Trade ID`, Compare Pair
 * `Notional`, with the given row filters. Its keys are in the order the app writes them (`setupFileOf`).
 */
function setup(sheet: string, o: SetupOptions = {}): SetupFile {
  return {
    format: 'pramaan-setup',
    formatVersion: 2,
    comparison: {
      file: 'Comparison.xlsx',
      sheet,
      aggregation: o.comparisonAggregated ? 'Aggregate by key' : 'None',
      duplicateHandling: 'Exclude',
      filters: o.comparison ?? [],
    },
    reference: { file: 'Reference.xlsx', sheet, aggregation: 'None', duplicateHandling: 'Exclude', filters: o.reference ?? [] },
    keyPairs: [{ comparison: 'Trade ID', reference: 'Trade ID' }],
    comparePairs: [{ comparison: 'Notional', reference: 'Notional', function: o.comparisonAggregated ? 'Sum' : null }],
    threshold: 0,
    ignoreSign: false,
  };
}

const ID_DESK_NOTIONAL = ['Trade ID', 'Desk', 'Notional'];
const ID_NOTIONAL = ['Trade ID', 'Notional'];

// RF-04's Setup, reused by RF-16.
const rf04Setup = (): SetupFile => setup('RF-04', { comparison: [f('Desk', 'Equal to', 'FX-LDN')] });

// RF-09's sheets, reused by RF-14.
const rf09Rows: CellValue[][] = [
  ID_DESK_NOTIONAL,
  ['T0901', 'FX-LDN', n(1)],
  ['T0902', 'IR-LDN', n(2)],
  ['T0903', 'IR-NYC', n(3)],
  ['T0904', 'FX-LDN', n(4)],
];

// RF-10: one run per null condition on the Comparison column Note.
const RF10_RUNS: [string, Condition][] = [
  ['RF-10-null', 'Is null'],
  ['RF-10-not-null', 'Is not null'],
  ['RF-10-null-or-empty', 'Is null or empty'],
  ['RF-10-not-null-or-empty', 'Is not null or empty'],
];

const KEPT_ROWS_RULING =
  'Ruling (applies to every RF scenario): `prepared.<side>.rows` lists the kept rows only and `filteredOutRows` the rows ' +
  'the row filters removed; `sourceRows` counts both. Both sides carry `filteredOutRows`, and the summary its ' +
  '`filteredOutRows` and `strandedKeys`, whenever the Setup has a row filter on either side.';

// ---------------------------------------------------------------- scenarios

export const rfScenarios: Scenario[] = [
  {
    id: 'RF-01',
    title: '`Equal to` on a column that is neither key nor compare, both sides, neither aggregated: only kept rows compared',
    kind: 'engine',
    sheets: sheets(
      'RF-01',
      [
        ['Trade ID', 'Desk', 'Type', 'Notional'],
        ['T0101', 'FX-LDN', 'Spot', n(100)],
        ['T0102', 'IR-LDN', 'Spot', n(200)],
        ['T0103', 'FX-LDN', 'Fwd', n(300)],
        ['T0104', 'IR-NYC', 'Spot', n(400)],
      ],
      [ID_DESK_NOTIONAL, ['T0101', 'FX-LDN', n(100)], ['T0102', 'IR-LDN', n(250)], ['T0103', 'FX-LDN', n(300)], ['T0104', 'IR-NYC', n(400)]],
    ),
    runs: [{ name: 'RF-01', setup: setup('RF-01', { comparison: [f('Desk', 'Equal to', 'FX-LDN')], reference: [f('Desk', 'Equal to', 'FX-LDN')] }) }],
    outcome:
      'Both sides keep rows 2 and 4 (`FX-LDN`) and filter out rows 3 and 5. `T0101` (100) and `T0103` (300) are `Found`, ' +
      'TRUE. `T0102` (200 against 250) and `T0104` are removed on both sides, so `T0102`\'s mismatch is never compared and ' +
      'neither key appears anywhere. No stranded keys, no data issues.',
    notes: KEPT_ROWS_RULING,
  },
  {
    id: 'RF-02',
    title: 'Comparison aggregated, filter on an unrelated column changes the Sum (the pivot case)',
    kind: 'engine',
    sheets: sheets(
      'RF-02',
      [
        ['Trade ID', 'Type', 'Notional'],
        ['T0201', 'Spot', n(100)],
        ['T0201', 'Fwd', n(50)],
        ['T0201', 'Spot', n(25)],
        ['T0202', 'Fwd', n(70)],
      ],
      [ID_NOTIONAL, ['T0201', n(125)], ['T0202', n(70)]],
    ),
    runs: [{ name: 'RF-02', setup: setup('RF-02', { comparisonAggregated: true, comparison: [f('Type', 'Equal to', 'Spot')] }) }],
    outcome:
      'Comparison is aggregated with Sum and keeps rows 2 and 4 (`Spot`); rows 3 and 5 (`Fwd`) are filtered out. Group ' +
      '`T0201` (rows 2 and 4) sums to 100 + 25 = 125 (not 175), TRUE against the Reference 125. `T0202` has only a ' +
      'filtered-out Comparison row, so it is `Only in Reference` (an exception) and counts as 1 Reference stranded key.',
    notes:
      `${KEPT_ROWS_RULING} On the aggregated side, \`rows\` lists the kept rows with their own values and \`groups\` the ` +
      'groups of kept rows (as in the AG scenarios).',
  },
  {
    id: 'RF-03',
    title: 'Two filters on one side (`AC Desk` Equal to, `AC Type` Equal to): AND',
    kind: 'engine',
    sheets: sheets(
      'RF-03',
      [
        ['Trade ID', 'Desk', 'Type', 'Notional'],
        ['T0301', 'FX-LDN', 'Spot', n(10)],
        ['T0302', 'FX-LDN', 'Fwd', n(20)],
        ['T0303', 'IR-LDN', 'Spot', n(30)],
        ['T0304', 'FX-LDN', 'Spot', n(40)],
      ],
      [ID_NOTIONAL, ['T0301', n(10)], ['T0304', n(40)]],
    ),
    runs: [{ name: 'RF-03', setup: setup('RF-03', { comparison: [f('Desk', 'Equal to', 'FX-LDN'), f('Type', 'Equal to', 'Spot')] }) }],
    outcome:
      'Comparison keeps only the rows that pass both filters: rows 2 and 5 (`FX-LDN`, `Spot`). Row 3 fails Type and row 4 ' +
      'fails Desk, so both are filtered out. `T0301` and `T0304` are `Found`, TRUE. No stranded keys.',
    notes: KEPT_ROWS_RULING,
  },
  {
    id: 'RF-04',
    title: 'Filter on one side only: keys whose other-side rows are filtered out become `Only in Reference`; stranded count',
    kind: 'engine',
    sheets: sheets(
      'RF-04',
      [ID_DESK_NOTIONAL, ['T0401', 'FX-LDN', n(1)], ['T0402', 'IR-LDN', n(2)], ['T0403', 'FX-LDN', n(3)]],
      [ID_DESK_NOTIONAL, ['T0401', 'FX-LDN', n(1)], ['T0402', 'IR-LDN', n(2)], ['T0403', 'FX-LDN', n(3)], ['T0404', 'IR-NYC', n(4)]],
    ),
    runs: [{ name: 'RF-04', setup: rf04Setup() }],
    outcome:
      'Only the Comparison side has a filter (Desk Equal to `FX-LDN`): it keeps rows 2 and 4 and filters out row 3 ' +
      '(`T0402`). `T0401` and `T0403` are `Found`, TRUE. The Reference keeps all 4 rows: `T0402` and `T0404` are ' +
      '`Only in Reference` (exceptions). `T0402` matches only a filtered-out Comparison row, so the Reference side has 1 ' +
      'stranded key; `T0404` is in no Comparison row and is not stranded. The live key check reads ' +
      '`✓ Key is unique in both files (2 and 4 rows)` and `⚠ 1 key in Reference.xlsx matches only rows that the row ' +
      'filters removed from Comparison.xlsx. It will show as Only in Reference.xlsx.`',
    notes: KEPT_ROWS_RULING,
  },
  {
    id: 'RF-05',
    title: 'A key that repeats only because of a filtered-out row is not a duplicate; no pop-up',
    kind: 'engine',
    sheets: sheets(
      'RF-05',
      [['Trade ID', 'Status', 'Notional'], ['T0501', 'Live', n(100)], ['T0501', 'Cancelled', n(999)], ['T0502', 'Live', n(200)]],
      [ID_NOTIONAL, ['T0501', n(100)], ['T0502', n(200)]],
    ),
    runs: [{ name: 'RF-05', setup: setup('RF-05', { comparison: [f('Status', 'Not equal to', 'Cancelled')] }) }],
    outcome:
      'Comparison filters out row 3 (`T0501`, `Cancelled`, 999), so `T0501` no longer repeats: no duplicate keys and no ' +
      'duplicate pop-up. `T0501` (100) and `T0502` (200) are `Found`, TRUE. No stranded keys (`T0501` also has a kept ' +
      'Comparison row).',
    notes: KEPT_ROWS_RULING,
  },
  {
    id: 'RF-06',
    title: 'Equality under §8: `1,000` vs a number cell, text date vs date cell, case, `5%`',
    kind: 'engine',
    sheets: sheets(
      'RF-06',
      [
        ['Trade ID', 'Ref', 'Notional'],
        ['T0601', n(1000), n(1)],
        ['T0602', { date: '2027-03-15' }, n(2)],
        ['T0603', 'FX-LDN', n(3)],
        ['T0604', { number: 0.05, format: '0%' }, n(4)],
        ['T0605', '1000.5', n(5)],
        ['T0606', '14/03/2027', n(6)],
        ['T0607', 'FX-LDNX', n(7)],
        ['T0608', null, n(8)],
      ],
      [ID_NOTIONAL, ['T0601', n(1)], ['T0602', n(2)], ['T0603', n(3)], ['T0604', n(4)]],
    ),
    runs: [{ name: 'RF-06', setup: setup('RF-06', { comparison: [f('Ref', 'Equal to', '1,000; 15/03/2027; fx-ldn; 5%')] }) }],
    outcome:
      'Comparison filter Ref Equal to `1,000; 15/03/2027; fx-ldn; 5%`. Kept: row 2 (number 1000 equals `1,000`), row 3 ' +
      '(date cell 15/03/2027 equals `15/03/2027`), row 4 (`FX-LDN` equals `fx-ldn`, case ignored), row 5 (0.05 shown as ' +
      '`5%` equals `5%`). Filtered out: row 6 (`1000.5` is not 1000, and read as a date serial it is not 15/03/2027), row 7 ' +
      '(`14/03/2027`), row 8 (`FX-LDNX`), row 9 (blank, which never equals a value). `T0601` to `T0604` are `Found`, TRUE; ' +
      'no exceptions, no stranded keys.',
    notes: KEPT_ROWS_RULING,
  },
  {
    id: 'RF-07',
    title: '`Not equal to`, with one value or several, keeps blank cells',
    kind: 'engine',
    sheets: sheets(
      'RF-07',
      [
        ['Trade ID', 'Status', 'Notional'],
        ['T0701', 'Live', n(1)],
        ['T0702', 'Cancelled', n(2)],
        ['T0703', null, n(3)],
        ['T0704', '   ', n(4)],
        ['T0705', 'N/A', n(5)],
      ],
      [['Trade ID', 'Status', 'Notional'], ['T0701', 'Live', n(1)], ['T0702', 'Void', n(2)], ['T0703', null, n(3)]],
    ),
    runs: [
      {
        name: 'RF-07',
        setup: setup('RF-07', { comparison: [f('Status', 'Not equal to', 'Cancelled')], reference: [f('Status', 'Not equal to', 'Cancelled; Void')] }),
      },
    ],
    outcome:
      'Comparison Status Not equal to `Cancelled` filters out row 3 only: the empty cell (row 4), the spaces (row 5) and ' +
      '`N/A` (row 6) are blank, never equal a value, and are kept. Reference Status Not equal to `Cancelled; Void` filters ' +
      'out row 3 only and keeps the empty cell (row 4). `T0701` and `T0703` are `Found`, TRUE; `T0704` and `T0705` are ' +
      '`Only in Comparison`; `T0702` is removed on both sides and appears nowhere. No stranded keys on either side.',
    notes: KEPT_ROWS_RULING,
  },
  {
    id: 'RF-08',
    title: '`Contains` / `Does not contain`: case-insensitive; literal `%`; a number cell matched on its displayed text',
    kind: 'engine',
    sheets: sheets(
      'RF-08',
      [
        ID_DESK_NOTIONAL,
        ['T0801', 'FX-LDN', money(1250000)],
        ['T0802', 'fx-ldn-2', money(1250)],
        ['T0803', 'IR-NYC', money(1250000)],
        ['T0804', '5% Desk', money(10)],
        ['T0805', null, money(20)],
      ],
      [ID_NOTIONAL, ['T0801', money(1250000)], ['T0802', money(1250)], ['T0803', money(1250000)], ['T0804', money(10)], ['T0805', money(20)]],
    ),
    runs: [
      {
        name: 'RF-08',
        setup: setup('RF-08', { comparison: [f('Desk', 'Contains', 'ldn')], reference: [f('Notional', 'Contains', '1,250,000')] }),
      },
      { name: 'RF-08-not', setup: setup('RF-08', { comparison: [f('Desk', 'Does not contain', 'LDN')] }) },
      { name: 'RF-08-percent', setup: setup('RF-08', { comparison: [f('Desk', 'Contains', '5%')] }) },
    ],
    outcome:
      'Notional is formatted `#,##0.00` on both sides. Run `RF-08`: Comparison Desk Contains `ldn` keeps rows 2 (`FX-LDN`) ' +
      'and 3 (`fx-ldn-2`), case ignored; the empty Desk (row 6) contains nothing. Reference Notional Contains `1,250,000` ' +
      'keeps rows 2 and 4 (shown `1,250,000.00`) but not row 3 (shown `1,250.00`). `T0801` is `Found`, TRUE; `T0802` is ' +
      '`Only in Comparison` (Comparison stranded 1); `T0803` is `Only in Reference` (Reference stranded 1). Run ' +
      '`RF-08-not`: Desk Does not contain `LDN` keeps rows 4 to 6 (`T0803` to `T0805`, the empty Desk included); 3 `Found`, ' +
      'TRUE; `T0801` and `T0802` are `Only in Reference`, both stranded. Run `RF-08-percent`: Desk Contains `5%` keeps row 5 ' +
      '(`T0804`) only (`%` is an ordinary character); 1 `Found`, TRUE; the other 4 keys are `Only in Reference`, all stranded.',
    notes: KEPT_ROWS_RULING,
  },
  {
    id: 'RF-09',
    title: '`Equal to` and `Not equal to` with several values, one of them in no row',
    kind: 'engine',
    sheets: sheets('RF-09', rf09Rows, rf09Rows),
    runs: [
      {
        name: 'RF-09',
        setup: setup('RF-09', { comparison: [f('Desk', 'Equal to', 'FX-LDN; EQ-TKY')], reference: [f('Desk', 'Not equal to', 'IR-NYC; CR-HKG')] }),
      },
    ],
    outcome:
      'Comparison Desk Equal to `FX-LDN; EQ-TKY` keeps rows 2 and 5; Reference Desk Not equal to `IR-NYC; CR-HKG` keeps ' +
      'rows 2, 3 and 5. `T0901` and `T0904` are `Found`, TRUE; `T0902` is `Only in Reference` (Reference stranded 1); ' +
      '`T0903` is removed on both sides. The Row filters section reads `Keeps 2 of 4 rows` and `⚠ 1 of 2 values is not in ' +
      'Desk: EQ-TKY. Keeps 2 of 4 rows.` for Comparison, and `Keeps 3 of 4 rows` and `⚠ 1 of 2 values is not in Desk: ' +
      'CR-HKG. Keeps 3 of 4 rows.` for Reference.',
    notes: KEPT_ROWS_RULING,
  },
  {
    id: 'RF-10',
    title: '`Is null` vs `Is null or empty`, and their NOT forms: empty, spaces only, `N/A`, `nil`, lone `-`, `#N/A`',
    kind: 'engine',
    sheets: sheets(
      'RF-10',
      [
        ['Trade ID', 'Note', 'Notional'],
        ['T1001', null, n(1)],
        ['T1002', '   ', n(2)],
        ['T1003', 'N/A', n(3)],
        ['T1004', 'nil', n(4)],
        ['T1005', '-', n(5)],
        ['T1006', { error: '#N/A' }, n(6)],
        ['T1007', 'x', n(7)],
      ],
      [ID_NOTIONAL, ...[1, 2, 3, 4, 5, 6, 7].map((i) => [`T100${i}`, n(i)])],
    ),
    runs: RF10_RUNS.map(([name, condition]) => ({ name, setup: setup('RF-10', { comparison: [f('Note', condition)] }) })),
    outcome:
      'One run per null condition on the Comparison column Note. `RF-10-null` keeps `T1001` (empty) only; ' +
      '`RF-10-not-null` keeps `T1002` to `T1007`; `RF-10-null-or-empty` keeps `T1001` to `T1004` (empty, spaces only, ' +
      '`N/A`, `nil`); `RF-10-not-null-or-empty` keeps `T1005` to `T1007` (a lone `-` is 0 and `#N/A` is an error, neither ' +
      'is blank). The kept keys are `Found`, TRUE; every other key is `Only in Reference` and stranded. The `#N/A` in Note ' +
      'raises no data issue, since Note is neither a key nor a compare column.',
    notes: KEPT_ROWS_RULING,
  },
  {
    id: 'RF-11',
    title: 'Merged cell in a filter column: every covered row is filtered as the filled value',
    kind: 'engine',
    sheets: sheets(
      'RF-11',
      [ID_DESK_NOTIONAL, ['T1101', 'FX-LDN', n(1)], ['T1102', null, n(2)], ['T1103', null, n(3)], ['T1104', 'IR-LDN', n(4)]],
      [ID_NOTIONAL, ['T1101', n(1)], ['T1102', n(2)], ['T1103', n(3)]],
      ['B2:B4'],
    ),
    runs: [{ name: 'RF-11', setup: setup('RF-11', { comparison: [f('Desk', 'Equal to', 'FX-LDN')] }) }],
    outcome:
      'Comparison Desk B2:B4 is merged with `FX-LDN`. After unmerging, rows 2 to 4 hold `FX-LDN` and pass Desk Equal to ' +
      '`FX-LDN`; row 5 (`IR-LDN`) is filtered out. `T1101` to `T1103` are `Found`, TRUE. No data issue: the merged range ' +
      'is in a filter column, not a compare column.',
    notes: KEPT_ROWS_RULING,
  },
  {
    id: 'RF-12',
    title: 'Filters keep no row of one side: run goes ahead; every other-side key is `Only in …`',
    kind: 'engine',
    sheets: sheets('RF-12', [ID_DESK_NOTIONAL, ['T1201', 'FX-LDN', n(1)], ['T1202', 'IR-LDN', n(2)]], [ID_NOTIONAL, ['T1201', n(1)], ['T1202', n(2)]]),
    runs: [{ name: 'RF-12', setup: setup('RF-12', { comparison: [f('Desk', 'Equal to', 'ZZ')] }) }],
    outcome:
      'Comparison Desk Equal to `ZZ` keeps no row (both rows filtered out). The run is not blocked: the grid is empty, ' +
      'Comparison compares 0 rows, and both Reference keys `T1201` and `T1202` are `Only in Reference` (exceptions), both ' +
      'stranded.',
    notes: KEPT_ROWS_RULING,
  },
  {
    id: 'RF-13',
    title: 'Validation: no column, column not in row 1, column twice in row 1, value missing, only semicolons (blocked)',
    kind: 'engine',
    sheets: sheets('RF-13', [['Trade ID', 'Desk', 'Desk', 'Notional'], ['T1301', 'FX-LDN', 'FX-LDN', n(1)]], [ID_DESK_NOTIONAL, ['T1301', 'FX-LDN', n(1)]]),
    runs: [
      {
        name: 'RF-13',
        setup: setup('RF-13', {
          comparison: [f(null, 'Equal to', 'x'), f('Region', 'Equal to', 'x'), f('Desk', 'Equal to', 'FX-LDN')],
          reference: [f('Desk', 'Equal to'), f('Desk', 'Not equal to', ' ; ;')],
        }),
        allowMissing: true,
      },
    ],
    outcome:
      'The run is blocked with five Row filters failures, each naming the side and the filter number: ' +
      '`Row filters, Comparison filter 1: choose a column.`, `Row filters, Comparison filter 2: the column Region is not in ' +
      'row 1 of RF-13.`, `Row filters, Comparison filter 3: the column Desk appears more than once in row 1 of RF-13.`, ' +
      '`Row filters, Reference filter 1: enter a value for Equal to.` and `Row filters, Reference filter 2: enter a value ' +
      'for Not equal to.` (its value ` ; ;` holds only semicolons and spaces, so no value is left). The Comparison sheet has `Desk` twice, but the pairs use `Trade ID` and `Notional`, so no ' +
      'pair failure is raised.',
    notes:
      'Run `RF-13` is marked `allowMissing` because its filters name a missing column (`null`) and a column that is not ' +
      'in row 1 (`Region`) on purpose; the check of filter columns is skipped for it.',
  },
  {
    id: 'RF-14',
    title: 'Setup file: v1 loads with no filters; v2 save and load round-trip; Swap exchanges the lists; a missing column on load',
    kind: 'ui',
    runs: [
      {
        name: 'RF-14',
        setup: setup('RF-09', {
          comparison: [f('Desk', 'Equal to', 'FX-LDN; EQ-TKY'), f('Desk', 'Is not null')],
          reference: [f('Desk', 'Not equal to', 'IR-NYC')],
        }),
      },
    ],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'Loading Setup `RF-14` (the RF-09 sheets) and saving it again gives the same version 2 file. Swap moves the ' +
      'Comparison filters to the Reference side and the Reference filter to the Comparison side; Swap twice gives the ' +
      'Setup back.',
    notes: 'Run `RF-14` uses the sheets of RF-09.',
  },
  {
    id: 'RF-15',
    title: 'Data issues are not recorded for filtered-out rows (an `#N/A` in a compare column of a removed row)',
    kind: 'engine',
    sheets: sheets(
      'RF-15',
      [ID_DESK_NOTIONAL, ['T1501', 'FX-LDN', n(100)], ['T1502', 'IR-LDN', { error: '#N/A' }]],
      [ID_DESK_NOTIONAL, ['T1501', 'FX-LDN', n(100)], ['T1502', 'IR-LDN', { error: '#N/A' }]],
    ),
    runs: [{ name: 'RF-15', setup: setup('RF-15', { comparison: [f('Desk', 'Equal to', 'FX-LDN')], reference: [f('Desk', 'Equal to', 'FX-LDN')] }) }],
    outcome:
      'Both sides filter out row 3 (`T1502`, whose Notional is the error `#N/A`). `T1501` is `Found`, TRUE. No data issue ' +
      'is recorded: the `#N/A` is only in filtered-out rows.',
    notes: KEPT_ROWS_RULING,
  },
  {
    id: 'RF-16',
    title: 'Export: Annotated Comparison `Filtered out` rows (Key, blank added columns); Summary lines and run settings',
    kind: 'export',
    runs: [{ name: 'RF-16', setup: rf04Setup() }],
    uses: ['Comparison.xlsx', 'Reference.xlsx'],
    outcome:
      'Run `RF-16` (the RF-04 Setup) gives the results of RF-04. In the export, the Annotated Comparison row for source ' +
      'row 3 has Key `T0402`, Key Status `Filtered out`, a blank Duplicate Note, and blank `Notional_Reference.xlsx` and ' +
      '`Notional_Match` cells with no fill. The Summary sheet has the row filter lines and run settings.',
    notes: 'Run `RF-16` reuses the Setup of run `RF-04`.',
  },
  {
    id: 'RF-17',
    title: 'Setup screen: effect lines and warnings of §7.1 and §7.2, the stranded-keys line, Copy enabled and disabled, suggestions',
    kind: 'ui',
    sheets: sheets(
      'RF-17',
      [
        ['Trade ID', 'Desk', 'Type', 'Notional'],
        ['T1701', 'FX-LDN', 'Spot', n(1)],
        ['T1702', 'IR-LDN', 'Spot', n(2)],
        ['T1703', 'FX-LDN', 'Fwd', n(3)],
        ['T1704', 'IR-NYC', 'Spot', n(4)],
      ],
      [ID_NOTIONAL, ['T1701', n(1)], ['T1702', n(2)], ['T1703', n(3)], ['T1704', n(4)]],
    ),
    runs: [
      {
        name: 'RF-17',
        setup: setup('RF-17', {
          comparison: [
            f('Desk', 'Equal to', 'FX-LDN'),
            f('Desk', 'Equal to', 'IR-LDN'),
            f('Desk', 'Is not null'),
            f('Desk', 'Contains', '%LDN'),
            f('Type', 'Equal to', 'Swap'),
            f(null, 'Equal to'),
            f('Type', 'Equal to'),
          ],
        }),
        allowMissing: true,
      },
    ],
    outcome:
      'The Comparison Row filters section shows one effect line per filter: `✓ Keeps 2 of 4 rows.`; `✓ Keeps 1 of 4 ' +
      'rows.` (filter 2 on the same column as filter 1 gets no warning: owner ruling F31c); `ⓘ Removes no rows.`; the ' +
      'wildcard hint for `%LDN`; `⚠ Swap is not in Type. No row passes this filter. It removes all 4 rows.`; `Choose a ' +
      'column.`; `Enter a value.` Its total is `⚠ The row filters keep no rows of Comparison.xlsx.`: on Desk, filters 1, ' +
      '2 and 4 keep and filter 3 excludes, so T1701 to T1703 pass Desk; but Type has only filter 5 (Equal to `Swap`), which ' +
      'keeps no row. The Reference side has no filters (`All 4 rows`). The live key check warns that all 4 Reference ' +
      'keys match only filtered-out Comparison rows. Run is blocked by filters 6 and 7.',
    notes:
      'Run `RF-17` is marked `allowMissing` because filter 6 has no column on purpose. Filters 6 and 7 are incomplete, so ' +
      'they are left out of the total and the key check, and they block the run (`Row filters, Comparison filter 6: ' +
      'choose a column.` and `Row filters, Comparison filter 7: enter a value for Equal to.`).',
  },
  {
    id: 'RF-18',
    title: 'Several filters on one column (pivot-style): keep filters combine with OR, exclude filters and other columns with AND',
    kind: 'engine',
    sheets: sheets(
      'RF-18',
      [
        ['Trade ID', 'Counterparty', 'Desk', 'Notional'],
        ['T1801', 'Barclays', 'FX-LDN', n(1)],
        ['T1802', 'Deutsche Bank', 'FX-LDN', n(2)],
        ['T1803', 'HSBC', 'FX-LDN', n(3)],
        ['T1804', 'Citi', 'FX-LDN', n(4)],
        ['T1805', null, 'FX-LDN', n(5)],
        ['T1806', 'Barclays', 'IR-NYC', n(6)],
      ],
      [ID_NOTIONAL, ['T1801', n(1)], ['T1802', n(2)], ['T1803', n(3)], ['T1806', n(6)]],
    ),
    runs: [
      {
        name: 'RF-18',
        setup: setup('RF-18', {
          comparison: [
            f('Counterparty', 'Equal to', 'Barclays'),
            f('Counterparty', 'Equal to', 'Deutsche Bank'),
            f('Counterparty', 'Not equal to', 'HSBC'),
            f('Desk', 'Equal to', 'FX-LDN'),
          ],
        }),
      },
    ],
    outcome:
      'Owner ruling F31c. The Comparison filters 1 and 2 (Equal to `Barclays`, Equal to `Deutsche Bank`) keep rows and ' +
      'filter 3 (Not equal to `HSBC`) excludes rows, all on Counterparty: a row passes Counterparty when it is `Barclays` ' +
      'or `Deutsche Bank` and not `HSBC` (rows 2, 3 and 7). Filter 4 is on Desk, so it applies as well (rows 2 to 6). ' +
      'Kept: rows 2 and 3 (`T1801`, `T1802`); filtered out: rows 4 to 7. Each effect line counts its filter on its own, ' +
      'with no warning: `✓ Keeps 2 of 6 rows.`, `✓ Keeps 1 of 6 rows.`, `✓ Keeps 5 of 6 rows.` (the empty cell is kept), ' +
      '`✓ Keeps 5 of 6 rows.`; the total is `Keeps 2 of 6 rows`. `T1801` and `T1802` are `Found`, TRUE; `T1803` and ' +
      '`T1806` are `Only in Reference`, both stranded.',
    notes: KEPT_ROWS_RULING,
  },
  {
    id: 'RF-19',
    title: 'Several values separated by semicolons in `Equal to` and `Not equal to`; commas do not split',
    kind: 'engine',
    sheets: sheets(
      'RF-19',
      [
        ['Trade ID', 'Counterparty', 'Trader', 'Notional'],
        ['T1901', 'Barclays', 'Smith, John', n(100)],
        ['T1902', 'Deutsche Bank', 'Smith, John', n(200)],
        ['T1903', 'Barclays', 'Jones, Amy', n(300)],
        ['T1904', 'HSBC', 'Smith, John', n(400)],
        ['T1905', 'Citi', 'Smith, John', n(500)],
      ],
      [
        ['Trade ID', 'Counterparty', 'Notional'],
        ['T1901', 'Barclays', n(100)],
        ['T1902', 'Deutsche Bank', n(200)],
        ['T1903', 'Barclays', n(300)],
        ['T1904', 'HSBC', n(400)],
        ['T1905', 'Citi', n(500)],
        ['T1906', 'Lloyds', n(1250)],
      ],
    ),
    runs: [
      {
        name: 'RF-19',
        setup: setup('RF-19', {
          comparison: [f('Counterparty', 'Equal to', 'Barclays; Deutsche Bank; Lloyds'), f('Trader', 'Equal to', 'Smith, John')],
          reference: [f('Counterparty', 'Not equal to', 'HSBC; Citi'), f('Notional', 'Not equal to', '1,250.00; 500')],
        }),
      },
    ],
    outcome:
      'Owner ruling F31d. Comparison filter 1, Counterparty Equal to `Barclays; Deutsche Bank; Lloyds`, keeps a row equal ' +
      'to any of the three: rows 2 to 4; `Lloyds` is in no row, so its line is `⚠ 1 of 3 values is not in Counterparty: ' +
      'Lloyds. Keeps 3 of 5 rows.` Filter 2, Trader Equal to `Smith, John`, is one value (a comma does not split): rows 2, ' +
      '3, 5 and 6, `✓ Keeps 4 of 5 rows.` Comparison keeps rows 2 and 3 (`Keeps 2 of 5 rows`). Reference filter 1, ' +
      'Counterparty Not equal to `HSBC; Citi`, removes rows 5 and 6; filter 2, Notional Not ' +
      'equal to `1,250.00; 500`, removes row 6 (500) and row 7 (1250 equals `1,250.00`). Each reads `✓ Keeps 4 of 6 ' +
      'rows.`; Reference keeps rows 2 to 4 (`Keeps 3 of 6 rows`). `T1901` and `T1902` are `Found`, TRUE; `T1903` is ' +
      '`Only in Reference`, stranded (its Comparison row 4 was removed). The Run settings show the values as stored, for ' +
      'example `Counterparty Equal to Barclays; Deutsche Bank; Lloyds`.',
    notes: KEPT_ROWS_RULING,
  },
];
