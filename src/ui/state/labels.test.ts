import { describe, expect, it } from 'vitest';
import { duplicateNoteText, fullTextOf, legendItems, rowStatusText, screenLabels, shortLabel, sideLabels, sideLabelsOf } from './labels';
import { initialSetup } from './setup';

const names = (cf: string, cs: string, rf: string, rs: string) => ({ comparison: { file: cf, sheet: cs }, reference: { file: rf, sheet: rs } });

describe('side labels (F26)', () => {
  it('rule 1: the file name without its extension', () => {
    expect(sideLabels(names('Q3 Trades.xlsx', 'Main', 'Ledger.xlsx', 'Main'))).toEqual({ comparison: 'Q3 Trades', reference: 'Ledger' });
  });

  it('rule 2: the full file name when the names differ only by extension', () => {
    expect(sideLabels(names('Trades.xlsx', 'Main', 'Trades.csv', 'Trades'))).toEqual({ comparison: 'Trades.xlsx', reference: 'Trades.csv' });
  });

  it('rule 3: name · sheet when one workbook is on both sides', () => {
    expect(sideLabels(names('Book.xlsx', 'Jan', 'Book.xlsx', 'Feb'))).toEqual({ comparison: 'Book · Jan', reference: 'Book · Feb' });
  });

  it('rule 4: the role in brackets when the file and sheet are the same', () => {
    expect(sideLabels(names('Book.xlsx', 'Main', 'Book.xlsx', 'Main'))).toEqual({
      comparison: 'Book · Main (Comparison)',
      reference: 'Book · Main (Reference)',
    });
  });

  it('keeps the extension of a file named after a role, on either side', () => {
    expect(sideLabels(names('Reference.xlsx', 'UI-10b', 'Comparison.xlsx', 'UI-10a'))).toEqual({ comparison: 'Reference.xlsx', reference: 'Comparison.xlsx' });
    expect(sideLabels(names('Comparison.xlsx', 'Main', 'Q3.xlsx', 'Main'))).toEqual({ comparison: 'Comparison.xlsx', reference: 'Q3' });
    expect(sideLabels(names('Comparison.xlsx', 'Main', 'Comparison.csv', 'Comparison'))).toEqual({ comparison: 'Comparison.xlsx', reference: 'Comparison.csv' });
  });

  it('uses the stem, not the full name, in rule 3', () => {
    expect(sideLabels(names('Comparison.xlsx', 'Main', 'Comparison.xlsx', 'IN-13'))).toEqual({ comparison: 'Comparison · Main', reference: 'Comparison · IN-13' });
  });

  it('treats names that differ only in case as different', () => {
    expect(sideLabels(names('trades.xlsx', 'Main', 'Trades.xlsx', 'Main'))).toEqual({ comparison: 'trades', reference: 'Trades' });
  });

  it('keeps a name without an extension, and a leading dot, whole', () => {
    expect(sideLabels(names('README', 'Sheet1', '.hidden.csv', '.hidden'))).toEqual({ comparison: 'README', reference: '.hidden' });
    expect(sideLabels(names('.profile', 'A', 'x.csv', 'x'))).toEqual({ comparison: '.profile', reference: 'x' });
  });

  it('shows labels NFC and compares names after NFC', () => {
    expect(sideLabels(names('Société.xlsx', 'Opérations', 'Société.xlsx', 'Référence'))).toEqual({
      comparison: 'Société · Opérations',
      reference: 'Société · Référence',
    });
    expect(sideLabels(names('Société.xlsx', 'Main', 'Société.xlsx', 'Main')).comparison).toBe('Société · Main (Comparison)');
  });
});

describe('shortLabel (F26)', () => {
  it('keeps labels of up to 24 characters', () => {
    expect(shortLabel('abcdefghijklmnopqrstuvw')).toBe('abcdefghijklmnopqrstuvw');
    expect(shortLabel('abcdefghijklmnopqrstuvwx')).toBe('abcdefghijklmnopqrstuvwx');
  });

  it('shortens longer labels in the middle: the first 12 and the last 11 characters', () => {
    expect(shortLabel('abcdefghijklmnopqrstuvwxy')).toBe('abcdefghijkl…opqrstuvwxy');
    expect(shortLabel('Positions_2026_Q3_reconciliation_final_v2')).toBe('Positions_20…on_final_v2');
  });

  it('never splits a surrogate pair', () => {
    expect(Array.from(shortLabel('😀'.repeat(30)))).toEqual([...Array<string>(12).fill('😀'), '…', ...Array<string>(11).fill('😀')]);
  });
});

describe('screenLabels (F26)', () => {
  it('shortens each label for the screen', () => {
    expect(screenLabels(names('Positions_2026_Q3_reconciliation_final_v2.xlsx', 'Main', 'Ledger.xlsx', 'Main'))).toEqual({
      comparison: 'Positions_20…on_final_v2',
      reference: 'Ledger',
    });
  });

  it('keeps both labels in full when shortening would make them the same', () => {
    expect(screenLabels(names('Reconciliation_EU_2026-10-14.xlsx', 'Main', 'Reconciliation_US_2026-10-14.xlsx', 'Main'))).toEqual({
      comparison: 'Reconciliation_EU_2026-10-14',
      reference: 'Reconciliation_US_2026-10-14',
    });
  });
});

describe('fullTextOf (F26)', () => {
  const full = { comparison: 'Positions_2026_Q3_reconciliation_final_v2', reference: 'Ledger' };
  const short = { comparison: 'Positions_20…on_final_v2', reference: 'Ledger' };

  it('gives a text with every shortened label in full, for its hover text', () => {
    expect(fullTextOf('Only in Positions_20…on_final_v2', short, full)).toBe('Only in Positions_2026_Q3_reconciliation_final_v2');
    expect(fullTextOf('Positions_20…on_final_v2: 2, Ledger: 1', short, full)).toBe('Positions_2026_Q3_reconciliation_final_v2: 2, Ledger: 1');
  });

  it('gives nothing when the text holds no shortened label', () => {
    expect(fullTextOf('Only in Ledger', short, full)).toBeUndefined();
    expect(fullTextOf('Found', short, full)).toBeUndefined();
  });
});

describe('labelled phrases (F26)', () => {
  const labels = { comparison: 'A', reference: 'B' };

  it('shows the side statuses with the label and leaves the others as they are', () => {
    expect(rowStatusText('Only in Comparison', labels)).toBe('Only in A');
    expect(rowStatusText('Only in Reference', labels)).toBe('Only in B');
    expect(rowStatusText('Found', labels)).toBe('Found');
    expect(rowStatusText('Duplicate (not used)', labels)).toBe('Duplicate (not used)');
    expect(rowStatusText('Filtered out', labels)).toBe('Filtered out');
  });

  it('words a Duplicate Note with the labels (F26)', () => {
    const named = { comparison: 'Q3 Trades', reference: 'Ledger' };
    expect(
      duplicateNoteText(
        [
          { side: 'Comparison', which: 'first', of: 2 },
          { side: 'Reference', which: 'last', of: 2 },
        ],
        named,
      ),
    ).toBe('Q3 Trades: first of 2 rows used; Ledger: last of 2 rows used');
    expect(duplicateNoteText([], named)).toBe('');
  });

  it('names the file and sheet behind each role in the legend', () => {
    expect(legendItems(names('Q3 Trades.xlsx', 'Main', 'Ledger.xlsx', 'Main'))).toEqual([
      { role: 'Comparison', text: 'Q3 Trades.xlsx · Main' },
      { role: 'Reference', text: 'Ledger.xlsx · Main' },
    ]);
  });
});

describe('sideLabelsOf (F26)', () => {
  const chosen = () => {
    const state = initialSetup();
    return {
      ...state,
      comparison: { ...state.comparison, file: 'Positions_2026_Q3_reconciliation_final_v2.xlsx', sheet: 'Main' },
      reference: { ...state.reference, file: 'Ledger.xlsx', sheet: 'Main' },
    };
  };

  it('is null until both sides have a file and a sheet', () => {
    expect(sideLabelsOf({ ...chosen(), reference: { ...chosen().reference, sheet: null } }, true)).toBeNull();
    expect(sideLabelsOf(initialSetup(), false)).toBeNull();
  });

  it('gives full or shortened labels', () => {
    expect(sideLabelsOf(chosen(), false)).toEqual({ comparison: 'Positions_2026_Q3_reconciliation_final_v2', reference: 'Ledger' });
    expect(sideLabelsOf(chosen(), true)).toEqual({ comparison: 'Positions_20…on_final_v2', reference: 'Ledger' });
  });
});
