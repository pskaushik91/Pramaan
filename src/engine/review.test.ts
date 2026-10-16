import { describe, expect, it } from 'vitest';
import { duplicateReview, type ReviewInput } from './review';
import { sheet, type CellInput } from '../../tests/engine/sheets';
import { displayText } from './values';

function input(comparison: CellInput[][], reference: CellInput[][], options: Partial<ReviewInput> = {}): ReviewInput {
  return {
    comparison: { sheet: sheet('C', comparison), aggregation: 'None', duplicateHandling: 'Exclude', filters: [] },
    reference: { sheet: sheet('R', reference), aggregation: 'None', duplicateHandling: 'Exclude', filters: [] },
    keyPairs: [{ comparison: 'Trade ID', reference: 'Trade ID' }],
    comparePairs: [{ comparison: 'Notional', reference: 'Notional Amt', function: null }],
    settings: { threshold: 0, ignoreSign: false },
    ...options,
  };
}

const sameLine = (review: ReturnType<typeof duplicateReview>, key = 0) =>
  review!.columns.filter((_, c) => review!.keys[key]!.same[c]).map((column) => column.label);
const differing = (review: ReturnType<typeof duplicateReview>, key = 0) =>
  review!.columns.filter((_, c) => !review!.keys[key]!.same[c]).map((column) => column.label);

describe('duplicateReview (SPEC §6.7)', () => {
  it('lays columns out as Key Pairs, Compare Pairs, Comparison remaining, Reference remaining', () => {
    const review = duplicateReview(
      input(
        [['Trade ID', 'Book', 'Notional', 'Trader'], ['T1', 'FX', 1, 'A'], ['T1', 'FX', 2, 'B']],
        [['Region', 'Trade ID', 'Notional Amt'], ['EMEA', 'T1', 1]],
      ),
    )!;
    expect(review.columns.map((c) => [c.kind, c.label])).toEqual([
      ['key', 'Trade ID'],
      ['compare', 'Notional / Notional Amt'],
      ['comparison-remaining', 'Book'],
      ['comparison-remaining', 'Trader'],
      ['reference-remaining', 'Region'],
    ]);
  });

  it('heads a paired column with the shared name when the headers match under the header matching rule', () => {
    const review = duplicateReview(
      input([['Trade ID', 'Notional'], ['T1', 1], ['T1', 1]], [['TRADE ID', 'notional '], ['T1', 1]], {
        comparePairs: [{ comparison: 'Notional', reference: 'notional ', function: null }],
      }),
    )!;
    expect(review.columns.map((c) => c.label)).toEqual(['Trade ID', 'Notional']);
  });

  it('stacks every row of the key from both files, Comparison first, including the other side\'s single row', () => {
    const review = duplicateReview(
      input([['Trade ID', 'Notional'], ['T1', 1], ['T2', 5], ['T1', 1]], [['Trade ID', 'Notional Amt'], ['T1', 1]]),
    )!;
    expect(review.keys).toHaveLength(1);
    expect(review.keys[0]!.displayedKey).toBe('T1');
    expect(review.keys[0]!.counts).toEqual({ comparison: 2, reference: 1 });
    expect(review.keys[0]!.rows.map((row) => `${row.side} ${row.row}`)).toEqual(['Comparison 2', 'Comparison 4', 'Reference 2']);
  });

  it('fills remaining columns only on their own side, and judges them on their own side\'s rows', () => {
    const review = duplicateReview(
      input(
        [['Trade ID', 'Notional', 'Book'], ['T1', 1, 'FX'], ['T1', 1, 'FX']],
        [['Trade ID', 'Notional Amt', 'Region'], ['T1', 1, 'EMEA'], ['T1', 1, 'APAC']],
      ),
    )!;
    const book = review.columns.findIndex((c) => c.label === 'Book');
    const region = review.columns.findIndex((c) => c.label === 'Region');
    const rows = review.keys[0]!.rows;
    expect(rows.map((row) => row.values[book] && displayText(row.values[book]!))).toEqual(['FX', 'FX', null, null]);
    expect(rows.map((row) => row.values[region] && displayText(row.values[region]!))).toEqual([null, null, 'EMEA', 'APAC']);
    expect(sameLine(review)).toEqual(['Trade ID', 'Notional / Notional Amt', 'Book']);
    expect(differing(review)).toEqual(['Region']);
  });

  it('uses the comparison rules of SPEC §8: numbers stored as text, case, and the Threshold', () => {
    const rows: CellInput[][] = [['Trade ID', 'Notional', 'Cpty'], ['T1', 100, 'Barclays'], ['T1', '100.00', 'BARCLAYS'], ['T1', 100.05, 'barclays ']];
    const review = (threshold: number) =>
      duplicateReview(
        input(rows, [['Trade ID', 'Notional Amt'], ['T9', 1]], {
          comparePairs: [{ comparison: 'Notional', reference: 'Notional Amt', function: null }],
          settings: { threshold, ignoreSign: false },
        }),
      );
    expect(differing(review(0))).toEqual(['Notional / Notional Amt']);
    expect(differing(review(0.1))).toEqual([]);
    expect(sameLine(review(0.1))).toContain('Cpty');
  });

  it('checks every two rows, so values that drift beyond the Threshold differ', () => {
    const rows: CellInput[][] = [['Trade ID', 'Notional'], ['T1', 1.0], ['T1', 1.1], ['T1', 1.2]];
    const review = duplicateReview(
      input(rows, [['Trade ID', 'Notional Amt'], ['T9', 1]], { settings: { threshold: 0.1, ignoreSign: false } }),
    );
    expect(differing(review)).toEqual(['Notional / Notional Amt']);
  });

  it('shows a Key Pair column that differs as a column (A7 and 0A7 pad to the same key)', () => {
    const review = duplicateReview(
      input([['Trade ID', 'Notional'], ['A7', 1], ['0A7', 1]], [['Trade ID', 'Notional Amt'], ['000A7', 1]]),
    )!;
    expect(review.keys).toHaveLength(1);
    expect(differing(review)).toEqual(['Trade ID']);
    expect(review.keys[0]!.rows.map((row) => displayText(row.values[0]!))).toEqual(['A7', '0A7', '000A7']);
  });

  it('applies Ignore sign to "same"', () => {
    const rows: CellInput[][] = [['Trade ID', 'Notional'], ['T1', -500], ['T1', 500]];
    const reference: CellInput[][] = [['Trade ID', 'Notional Amt'], ['T9', 1]];
    expect(differing(duplicateReview(input(rows, reference)))).toEqual(['Notional / Notional Amt']);
    expect(differing(duplicateReview(input(rows, reference, { settings: { threshold: 0, ignoreSign: true } })))).toEqual([]);
  });

  it('leaves out an incomplete Compare Pair, whose columns then count as remaining columns', () => {
    const review = duplicateReview(
      input([['Trade ID', 'Notional'], ['T1', 1], ['T1', 1]], [['Trade ID', 'Notional Amt'], ['T1', 1]], {
        comparePairs: [{ comparison: 'Notional', reference: null, function: null }],
      }),
    )!;
    expect(review.columns.map((c) => [c.kind, c.label])).toEqual([
      ['key', 'Trade ID'],
      ['comparison-remaining', 'Notional'],
      ['reference-remaining', 'Notional Amt'],
    ]);
  });

  it('labels a remaining column with a blank header by its letter', () => {
    const review = duplicateReview(
      input([['Trade ID', 'Notional', null], ['T1', 1, 'x'], ['T1', 1, 'y']], [['Trade ID', 'Notional Amt'], ['T1', 1]]),
    )!;
    expect(review.columns.at(-1)!.label).toBe('Column C');
  });

  it('has no keys when no key repeats, and is null without a usable Key Pair', () => {
    const c: CellInput[][] = [['Trade ID', 'Notional'], ['T1', 1]];
    const r: CellInput[][] = [['Trade ID', 'Notional Amt'], ['T1', 1]];
    expect(duplicateReview(input(c, r))!.keys).toEqual([]);
    expect(duplicateReview(input(c, r, { keyPairs: [{ comparison: null, reference: 'Trade ID' }] }))).toBeNull();
  });
});
