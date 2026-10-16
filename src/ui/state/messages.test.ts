import { describe, expect, it } from 'vitest';
import type { FilterCheck, FilterEffect, KeyCheck, KeyCheckSide, RowFilter } from '../../engine';
import { duplicatePopupText, filterEffectLines, filterTotalLine, formatCount, keyCheckLines, mergedCellsNote, savedSetupNotice } from './messages';

const side = (overrides: Partial<KeyCheckSide> = {}): KeyCheckSide => ({
  rows: 20,
  aggregated: false,
  duplicateKeys: 0,
  duplicateRows: 0,
  groups: null,
  duplicateHandling: 'Exclude',
  longNumericIdColumns: [],
  strandedKeys: 0,
  ...overrides,
});
const check = (comparison: KeyCheckSide, reference: KeyCheckSide) => ({ comparison, reference, usedKeyPairs: [0] }) as unknown as KeyCheck;
const named = { comparison: 'Q3 Trades', reference: 'Ledger' };
const texts = (c: KeyCheck) => keyCheckLines(c, named).map((line) => line.text);

describe('live key check lines (SPEC §6.4)', () => {
  it('formats counts with a thousands separator (R21)', () => {
    expect(formatCount(7)).toBe('7');
    expect(formatCount(1204)).toBe('1,204');
    expect(formatCount(1234567)).toBe('1,234,567');
  });

  it('says the key is unique in both files, Comparison count first', () => {
    expect(texts(check(side({ rows: 1204 }), side({ rows: 1198 })))).toEqual(['✓ Key is unique in both files (1,204 and 1,198 rows)']);
  });

  it('gives each side its own line when a side has duplicates', () => {
    expect(texts(check(side({ rows: 7, duplicateKeys: 3, duplicateRows: 7 }), side({ rows: 4 })))).toEqual([
      '⚠ 3 keys repeat in Q3 Trades (7 rows). Handling: Exclude.',
      '✓ Key is unique in Ledger (4 rows)',
    ]);
    expect(texts(check(side({ duplicateKeys: 3, duplicateRows: 6, duplicateHandling: 'First occurrence' }), side({ duplicateKeys: 2, duplicateRows: 4 })))).toEqual([
      '⚠ 3 keys repeat in Q3 Trades (6 rows). Handling: First occurrence.',
      '⚠ 2 keys repeat in Ledger (4 rows). Handling: Exclude.',
    ]);
  });

  it('gives an aggregated side its group count', () => {
    expect(texts(check(side({ rows: 1204, groups: 312, aggregated: true }), side()))).toEqual([
      'Q3 Trades: 1,204 rows → 312 groups after aggregation',
      '✓ Key is unique in Ledger (20 rows)',
    ]);
  });

  it('is singular for one key, row or group (phase 0 question Q1)', () => {
    expect(texts(check(side({ duplicateKeys: 1, duplicateRows: 2 }), side()))[0]).toBe('⚠ 1 key repeats in Q3 Trades (2 rows). Handling: Exclude.');
    expect(texts(check(side({ rows: 1, groups: 1, aggregated: true }), side()))[0]).toBe('Q3 Trades: 1 row → 1 group after aggregation');
  });

  it('warns once per key column holding long numeric IDs', () => {
    const lines = texts(check(side({ longNumericIdColumns: ['Trade ID'] }), side({ longNumericIdColumns: ['Trade ID', 'Ref'] })));
    expect(lines.slice(1)).toEqual([
      '⚠ Trade ID holds numbers longer than 15 digits. Excel may already have changed their last digits.',
      '⚠ Ref holds numbers longer than 15 digits. Excel may already have changed their last digits.',
    ]);
  });
});

describe('stranded keys in the live key check (design §7.3)', () => {
  it('names the side the keys will show on and the side whose filters removed their rows, Comparison first', () => {
    expect(texts(check(side({ strandedKeys: 18 }), side({ strandedKeys: 1 })))).toEqual([
      '✓ Key is unique in both files (20 and 20 rows)',
      '⚠ 18 keys in Q3 Trades match only rows that the row filters removed from Ledger. They will show as Only in Q3 Trades.',
      '⚠ 1 key in Ledger matches only rows that the row filters removed from Q3 Trades. It will show as Only in Ledger.',
    ]);
  });

  it('says nothing for none, and the line is of kind stranded for the side that holds the keys', () => {
    expect(texts(check(side(), side()))).toEqual(['✓ Key is unique in both files (20 and 20 rows)']);
    const lines = keyCheckLines(check(side(), side({ strandedKeys: 4 })), named);
    expect(lines.map((line) => line.kind)).toEqual(['unique', 'stranded']);
    expect(lines[1]).toMatchObject({ kind: 'stranded', side: 'Reference' });
  });

  it('comes after the side lines and before the long numeric ID lines', () => {
    const lines = keyCheckLines(check(side({ duplicateKeys: 2, duplicateRows: 4, strandedKeys: 3, longNumericIdColumns: ['Ref'] }), side({ strandedKeys: 1 })), named);
    expect(lines.map((line) => line.kind)).toEqual(['duplicates', 'side-unique', 'stranded', 'stranded', 'long-numeric-id']);
  });
});

describe('duplicate pop-up (SPEC §6.5)', () => {
  it('gives the total and the per-side counts of duplicate keys', () => {
    expect(duplicatePopupText({ comparison: 3, reference: 2, total: 5 }, named)).toBe('There are 5 duplicate keys (Q3 Trades: 3, Ledger: 2). Do you want to proceed?');
  });

  it('is singular for one duplicate key (Q1)', () => {
    expect(duplicatePopupText({ comparison: 0, reference: 1, total: 1 }, named)).toBe('There is 1 duplicate key (Q3 Trades: 0, Ledger: 1). Do you want to proceed?');
  });
});

describe('the merged-cells note (decision F24)', () => {
  // Rows and columns are 0-based, as SheetJS gives them: { s: { r: 1, c: 2 }, e: { r: 3, c: 2 } } is C2:C4.
  const range = (r1: number, c1: number, r2: number, c2: number) => ({ s: { r: r1, c: c1 }, e: { r: r2, c: c2 } });

  it('is null for a sheet without merged cells, or with merged cells in row 1 only', () => {
    expect(mergedCellsNote({ merges: [] })).toBeNull();
    expect(mergedCellsNote({ merges: [range(0, 1, 0, 3)] })).toBeNull();
  });

  it('names a single range', () => {
    expect(mergedCellsNote({ merges: [range(1, 2, 3, 2)] })).toBe(
      'This sheet has 1 merged range (C2:C4). Before comparing, it is unmerged and every cell in it is filled with the merged value.',
    );
  });

  it('names ranges in sheet order, at most five, and leaves out row 1', () => {
    const merges = [range(9, 0, 10, 0), range(0, 1, 0, 3), range(1, 2, 3, 2), range(4, 0, 6, 0), range(4, 3, 4, 5), range(20, 1, 21, 1), range(30, 1, 31, 1), range(40, 1, 41, 1)];
    expect(mergedCellsNote({ merges })).toBe(
      'This sheet has 7 merged ranges (C2:C4, A5:A7, D5:F5, A10:A11, B21:B22 and 2 more). Before comparing, each range is unmerged and every cell in it is filled with the merged value.',
    );
  });
});

describe('the Save setup notice (decision F22)', () => {
  it('says the setup was saved into the folder', () => {
    expect(savedSetupNotice('Pramaan.pramaan.json', 'folder', 'Pramaan Testing', 'Rescan')).toBe('Saved Pramaan.pramaan.json to the folder Pramaan Testing.');
  });

  it('says where a download went and what to do with it', () => {
    expect(savedSetupNotice('Pramaan.pramaan.json', 'download', 'Pramaan Testing', 'Choose folder again')).toBe(
      "Saved Pramaan.pramaan.json to your Downloads folder, because Pramaan can't save into the folder Pramaan Testing here. To have it offered next time, move it into Pramaan Testing (replacing any older setup file there) and click Choose folder again.",
    );
  });
});

describe('row filter lines and totals (F31, design §7.1, §7.2)', () => {
  const effect = (overrides: Partial<FilterEffect> = {}): FilterEffect => ({ incomplete: null, kept: 0, missingValues: [], wildcardHint: false, ...overrides });
  const checkOf = (rows: number, kept: number, filters: FilterEffect[]): FilterCheck => ({ rows, kept, filters });
  const filter = (column: string | null, condition: RowFilter['condition'] = 'Equal to', values: string[] = []): RowFilter => ({ column, condition, values });

  // The seven lines and the total of RF-17's Comparison side (test-data/expected/RF-17.json), from hand-made effects.
  it('words the seven kinds of line of RF-17, and its total', () => {
    const filters = [
      filter('Desk', 'Equal to', ['FX-LDN']),
      filter('Desk', 'Equal to', ['IR-LDN']),
      filter('Desk', 'Is not null'),
      filter('Desk', 'Contains', ['%LDN']),
      filter('Type', 'Equal to', ['Swap']),
      filter(null),
      filter('Type', 'Equal to', []),
    ];
    const check = checkOf(4, 0, [
      effect({ kept: 2 }),
      effect({ kept: 1 }),
      effect({ kept: 4 }),
      effect({ kept: 0, wildcardHint: true }),
      effect({ kept: 0, missingValues: ['Swap'] }),
      effect({ incomplete: 'column' }),
      effect({ incomplete: 'value' }),
    ]);
    expect(filterEffectLines(check, filters)).toEqual([
      '✓ Keeps 2 of 4 rows.',
      '✓ Keeps 1 of 4 rows.',
      'ⓘ Removes no rows.',
      '⚠ No row passes this filter. It removes all 4 rows. Contains finds the text anywhere. %, *, _ and ? are not wildcards.',
      '⚠ Swap is not in Type. No row passes this filter. It removes all 4 rows.',
      'Choose a column.',
      'Enter a value.',
    ]);
    expect(filterTotalLine(check, 'Comparison.xlsx')).toBe('⚠ The row filters keep no rows of Comparison.xlsx.');
  });

  it('words a list with some missing values, in the one-value form for a one-value list', () => {
    const lines = (values: string[], missing: string[], kept = 2, rows = 4) =>
      filterEffectLines(checkOf(rows, kept, [effect({ kept, missingValues: missing })]), [filter('Desk', 'In list', values)]);
    expect(lines(['FX-LDN', 'EQ-TKY'], ['EQ-TKY'])).toEqual(['⚠ 1 of 2 values is not in Desk: EQ-TKY. Keeps 2 of 4 rows.']);
    expect(lines(['A', 'B', 'C', 'D', 'E'], ['A', 'B'])).toEqual(['⚠ 2 of 5 values are not in Desk: A, B. Keeps 2 of 4 rows.']);
    expect(lines(['A', 'B'], ['A', 'B'], 0)).toEqual(['⚠ 2 of 2 values are not in Desk: A, B. No row passes this filter. It removes all 4 rows.']);
    expect(lines(['EQ-TKY'], ['EQ-TKY'])).toEqual(['⚠ EQ-TKY is not in Desk. Keeps 2 of 4 rows.']);
    expect(lines(['  EQ-TKY '], ['  EQ-TKY '])).toEqual(['⚠ EQ-TKY is not in Desk. Keeps 2 of 4 rows.']);
  });

  it('names the first five missing values, then an ellipsis', () => {
    const values = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    const line = filterEffectLines(checkOf(10, 3, [effect({ kept: 3, missingValues: values })]), [filter('AC Desk', 'Not in list', values)])[0];
    expect(line).toBe('⚠ 7 of 7 values are not in AC Desk: a, b, c, d, e, … Keeps 3 of 10 rows.');
  });

  it('puts the missing values first, then the count, then the wildcard hint', () => {
    const lines = filterEffectLines(
      checkOf(1204, 412, [effect({ kept: 412 }), effect({ kept: 0, missingValues: ['FX-LDNN'] })]),
      [filter('AC Desk', 'Equal to', ['FX-LDN']), filter('AC Desk', 'Equal to', ['FX-LDNN'])],
    );
    expect(lines).toEqual(['✓ Keeps 412 of 1,204 rows.', '⚠ FX-LDNN is not in AC Desk. No row passes this filter. It removes all 1,204 rows.']);
  });

  it('gives two Equal to filters on one column no warning (owner ruling F31c)', () => {
    const lines = filterEffectLines(checkOf(6, 3, [effect({ kept: 2 }), effect({ kept: 1 })]), [
      filter('Counterparty', 'Equal to', ['Barclays']),
      filter('Counterparty', 'Equal to', ['Deutsche Bank']),
    ]);
    expect(lines).toEqual(['✓ Keeps 2 of 6 rows.', '✓ Keeps 1 of 6 rows.']);
  });

  it('words values separated by semicolons as a list (owner ruling F31d)', () => {
    const line = (condition: RowFilter['condition'], values: string[], missing: string[]) =>
      filterEffectLines(checkOf(5, 3, [effect({ kept: 3, missingValues: missing })]), [filter('Counterparty', condition, values)])[0];
    expect(line('Equal to', ['Barclays; Deutsche Bank; Lloyds'], ['Lloyds'])).toBe('⚠ 1 of 3 values is not in Counterparty: Lloyds. Keeps 3 of 5 rows.');
    expect(line('Not equal to', ['Lloyds; HSBC'], ['Lloyds', 'HSBC'])).toBe('⚠ 2 of 2 values are not in Counterparty: Lloyds, HSBC. Keeps 3 of 5 rows.');
    expect(line('Not in list', ['HSBC; Citi', 'Lloyds'], ['Lloyds'])).toBe('⚠ 1 of 3 values is not in Counterparty: Lloyds. Keeps 3 of 5 rows.');
    // One part left after splitting: the one-value form.
    expect(line('Equal to', ['Lloyds; '], ['Lloyds'])).toBe('⚠ Lloyds is not in Counterparty. Keeps 3 of 5 rows.');
    // A comma does not split.
    expect(line('Equal to', ['Smith, John'], ['Smith, John'])).toBe('⚠ Smith, John is not in Counterparty. Keeps 3 of 5 rows.');
  });

  it('uses ⓘ for a filter that removes no rows, ⚠ when it also has a warning, and ✓ otherwise', () => {
    const one = (e: FilterEffect, kept: number) => filterEffectLines(checkOf(5, kept, [e]), [filter('Desk', 'Not equal to', ['x'])])[0];
    expect(one(effect({ kept: 5 }), 5)).toBe('ⓘ Removes no rows.');
    expect(one(effect({ kept: 5, missingValues: ['x'] }), 5)).toBe('⚠ x is not in Desk. Removes no rows.');
    expect(one(effect({ kept: 3 }), 3)).toBe('✓ Keeps 3 of 5 rows.');
  });

  it('is singular for one row, and treats an empty sheet as removing no rows', () => {
    const f = [filter('Desk', 'Equal to', ['x'])];
    expect(filterEffectLines(checkOf(1, 0, [effect({ kept: 0 })]), f)).toEqual(['⚠ No row passes this filter. It removes all 1 row.']);
    expect(filterEffectLines(checkOf(1, 1, [effect({ kept: 1 })]), f)).toEqual(['ⓘ Removes no rows.']);
    expect(filterEffectLines(checkOf(0, 0, [effect({ kept: 0 })]), f)).toEqual(['ⓘ Removes no rows.']);
  });

  it('gives the total of each side: all rows with no complete filter, else how many are kept', () => {
    expect(filterTotalLine(checkOf(1180, 1180, []), 'Q3')).toBe('All 1,180 rows');
    expect(filterTotalLine(checkOf(1, 1, []), 'Q3')).toBe('All 1 row');
    expect(filterTotalLine(checkOf(4, 4, [effect({ incomplete: 'column' }), effect({ incomplete: 'value' })]), 'Q3')).toBe('All 4 rows');
    expect(filterTotalLine(checkOf(1204, 380, [effect({ kept: 380 }), effect({ incomplete: 'value' })]), 'Q3')).toBe('Keeps 380 of 1,204 rows');
    expect(filterTotalLine(checkOf(1, 1, [effect({ kept: 1 })]), 'Q3')).toBe('Keeps 1 of 1 row');
    expect(filterTotalLine(checkOf(1204, 0, [effect({ kept: 0 })]), 'Q3 Trades')).toBe('⚠ The row filters keep no rows of Q3 Trades.');
  });
});
