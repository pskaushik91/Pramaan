/**
 * Key status scenarios ST-01 and ST-02 (SPEC §13, Key status; SPEC §8.5, §9.2, §9.3).
 *
 * One small sheet per scenario in `Comparison.xlsx` and `Reference.xlsx`, named after the scenario ID. Every sheet has
 * the Key Pair `Trade ID` (5 characters on every row, so no key is padded) and the Compare Pairs `Notional` and
 * `Counterparty`; in ST-02 the Reference header of the first Compare Pair is `Notional Amt`, so the Exceptions
 * section's Comparison-header labels (C14) are visible. Every value of a key on both sides matches, so the only
 * effect in each scenario is the key status. Every Setup uses the §13 defaults (Threshold 0, Ignore sign off, no
 * aggregation, Exclude).
 *
 * Expected results are in `test-data/expected/ST-*.json`, worked out by hand.
 */
import type { CellValue, Scenario } from '../model';
import type { SetupFile } from '../setup-schema';

// ---------------------------------------------------------------- helpers

/** A number cell in General format (Excel shows its shortest form). */
const n = (value: number): CellValue => ({ number: value });

/** A Setup on `Comparison.xlsx` / `Reference.xlsx`, sheet `id`, Key Pair `Trade ID`, Compare Pairs Notional and Counterparty. */
function setup(id: string, referenceNotional: string): SetupFile {
  return {
    format: 'pramaan-setup',
    formatVersion: 1,
    comparison: { file: 'Comparison.xlsx', sheet: id, aggregation: 'None', duplicateHandling: 'Exclude' },
    reference: { file: 'Reference.xlsx', sheet: id, aggregation: 'None', duplicateHandling: 'Exclude' },
    keyPairs: [{ comparison: 'Trade ID', reference: 'Trade ID' }],
    comparePairs: [
      { comparison: 'Notional', reference: referenceNotional, function: null },
      { comparison: 'Counterparty', reference: 'Counterparty', function: null },
    ],
    threshold: 0,
    ignoreSign: false,
  };
}

const TNC = ['Trade ID', 'Notional', 'Counterparty'];

// ---------------------------------------------------------------- scenarios

export const stScenarios: Scenario[] = [
  {
    id: 'ST-01',
    title: 'Keys only on the Comparison side',
    kind: 'engine',
    sheets: {
      comparison: [
        {
          name: 'ST-01',
          rows: [
            TNC,
            ['S0101', n(1000000), 'Barclays'],
            ['S0102', n(2000000), 'HSBC'],
            ['S0103', n(500000), 'UBS'],
            ['S0104', n(750000), 'Nomura'],
          ],
        },
      ],
      reference: [{ name: 'ST-01', rows: [TNC, ['S0101', n(1000000), 'Barclays'], ['S0103', n(500000), 'UBS']] }],
    },
    runs: [{ name: 'ST-01', setup: setup('ST-01', 'Notional') }],
    outcome:
      '`S0102` and `S0104` exist only on the Comparison side: status `Only in Comparison`. Their grid rows show the Comparison ' +
      'values, with every Reference value and Match blank (`null`) and All Match `Only in Comparison`; they are not compared and ' +
      'not counted as mismatches. `S0101` and `S0103` are `Found` with every Match TRUE. Summary: Found 2, Only in Comparison 2, ' +
      'Only in Reference 0; Notional and Counterparty mismatches 0, All Match FALSE 0; no data issues.',
  },
  {
    id: 'ST-02',
    title: 'Keys only on the Reference side',
    kind: 'engine',
    sheets: {
      comparison: [{ name: 'ST-02', rows: [TNC, ['S0201', n(1000000), 'Barclays'], ['S0203', n(500000), 'UBS']] }],
      reference: [
        {
          name: 'ST-02',
          rows: [
            ['Trade ID', 'Notional Amt', 'Counterparty'],
            ['S0201', n(1000000), 'Barclays'],
            ['S0202', n(2000000), 'HSBC'],
            ['S0203', n(500000), 'UBS'],
            ['S0204', n(750000), 'Nomura'],
          ],
        },
      ],
    },
    runs: [{ name: 'ST-02', setup: setup('ST-02', 'Notional Amt') }],
    outcome:
      'Compare Pairs `Notional` / `Notional Amt` and `Counterparty`. `S0202` (Reference row 3) and `S0204` (Reference row 5) exist ' +
      'only on the Reference side: status `Only in Reference`. They are listed in the Exceptions section only, with their source ' +
      'row and Reference values labelled by the Comparison headers `Notional` and `Counterparty` (C14), and are not in the ' +
      'results grid, which has the 2 `Found` keys `S0201` and `S0203` with every Match TRUE. Summary: Found 2, Only in ' +
      'Comparison 0, Only in Reference 2; Reference compared rows 4; mismatches 0, All Match FALSE 0; no data issues.',
  },
];
