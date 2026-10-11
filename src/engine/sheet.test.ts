import { describe, expect, it } from 'vitest';
import { cellReference, checkHeaderRow, headerTexts, rangeReference, unmergeAndFill } from './sheet';
import { range, sheet } from '../../tests/engine/sheets';
import { displayText } from './values';

describe('header row checks (SPEC §4.2)', () => {
  it('accepts a row 1 of column headers', () => {
    expect(checkHeaderRow(sheet('Main', [['Trade ID', 'Book'], ['T1', 'FX']]), 'Comparison')).toBeNull();
  });

  it('blocks an empty row 1 with the message under that sheet (IN-19)', () => {
    expect(checkHeaderRow(sheet('IN-19', [[null, '  '], ['Trade ID', 'Book']]), 'Comparison')).toEqual({
      problem: 'row1-empty',
      table: 'Comparison sheet',
      message: 'Row 1 of IN-19 is empty. Row 1 must hold the column headers.',
    });
  });

  it('blocks merged cells in row 1, naming the range (IN-20)', () => {
    const merged = sheet('IN-20', [['Trade ID', 'Trade Details', null, null, 'Notional']], { merges: ['B1:D1'] });
    expect(checkHeaderRow(merged, 'Reference')).toEqual({
      problem: 'row1-merged',
      table: 'Reference sheet',
      message: 'Row 1 of IN-20 has merged cells (B1:D1). Row 1 must be a single row of column headers.',
    });
  });

  it('names every merged range in row 1, including one that reaches down into the data', () => {
    const merged = sheet('Two', [['A', null, 'C', null, 'E'], [null, null, null, null, 'x']], { merges: ['A1:B1', 'C1:D2'] });
    expect(checkHeaderRow(merged, 'Comparison')?.message).toBe(
      'Row 1 of Two has merged cells (A1:B1, C1:D2). Row 1 must be a single row of column headers.',
    );
  });

  it('ignores merged ranges below row 1', () => {
    expect(checkHeaderRow(sheet('Main', [['A', 'B'], ['1', 'x'], ['2', null]], { merges: ['B2:B3'] }), 'Comparison')).toBeNull();
  });
});

describe('headerTexts', () => {
  it('reads row 1 as text, one per column, blank headers as empty text', () => {
    expect(headerTexts(sheet('S', [['Trade ID', null, 2027, ' Notional '], ['x']]))).toEqual(['Trade ID', '', '2027', ' Notional ']);
  });
});

describe('A1 references', () => {
  it('writes columns past Z', () => {
    expect(cellReference(0, 0)).toBe('A1');
    expect(cellReference(9, 25)).toBe('Z10');
    expect(cellReference(0, 26)).toBe('AA1');
    expect(cellReference(0, 701)).toBe('ZZ1');
    expect(cellReference(0, 702)).toBe('AAA1');
    expect(rangeReference(range('B1:D1'))).toBe('B1:D1');
  });
});

describe('unmerge and fill (SPEC §5)', () => {
  const merged = sheet(
    'S',
    [
      ['Trade ID', 'Book', 'Counterparty', 'Notes'],
      ['T1', 'FX-LDN', 'Barclays', 'a'],
      [null, null, null, null],
      ['T3', null, 'HSBC', 'c'],
    ],
    { merges: ['A2:A3', 'B2:B4', 'D2:D3'] },
  );

  it('fills every cell of a former merged range with the merged value, key columns included', () => {
    const rows = unmergeAndFill(merged);
    expect(rows.map((row) => row.map(displayText))).toEqual([
      ['Trade ID', 'Book', 'Counterparty', 'Notes'],
      ['T1', 'FX-LDN', 'Barclays', 'a'],
      ['T1', 'FX-LDN', '', 'a'],
      ['T3', 'FX-LDN', 'HSBC', 'c'],
    ]);
  });

  it('works on a copy and leaves the sheet as read', () => {
    unmergeAndFill(merged);
    expect(merged.rows[2]![0]).toEqual({ type: 'blank' });
  });

  it('fills horizontal and block ranges too', () => {
    const block = sheet('S', [['A', 'B', 'C'], ['x', null, 'y'], [null, null, 'z']], { merges: ['A2:B3'] });
    expect(unmergeAndFill(block).map((row) => row.map(displayText))).toEqual([
      ['A', 'B', 'C'],
      ['x', 'x', 'y'],
      ['x', 'x', 'z'],
    ]);
  });
});
