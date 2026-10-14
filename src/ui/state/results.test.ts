import { describe, expect, it } from 'vitest';
import type { GridRow } from '../../engine';
import { formatRunTime, gridFilterActive, gridRowHighlights, gridViewOptions, matchText, rowStatusHighlight, valueText } from './results';

describe('results view helpers', () => {
  it('formats the run time as dd/mm/yyyy hh:mm in local time', () => {
    expect(formatRunTime(new Date(2027, 3, 1, 9, 5).getTime())).toBe('01/04/2027 09:05');
    expect(formatRunTime(new Date(2026, 11, 31, 23, 59).getTime())).toBe('31/12/2026 23:59');
  });

  it('offers the four filters, one mismatch filter per compare column', () => {
    expect(gridViewOptions(['Notional', 'Rate'], { comparison: 'Q3 Trades', reference: 'Ledger' })).toEqual([
      { value: 'all', label: 'All rows' },
      { value: 'all-match-false', label: 'All Match = FALSE' },
      { value: 'only-in-comparison', label: 'Only in Q3 Trades' },
      { value: 'mismatches:0', label: 'Mismatches in Notional' },
      { value: 'mismatches:1', label: 'Mismatches in Rate' },
    ]);
  });

  it('knows when a filter is active', () => {
    expect(gridFilterActive({ view: 'all', search: '' })).toBe(false);
    expect(gridFilterActive({ view: 'all', search: '  ' })).toBe(false);
    expect(gridFilterActive({ view: 'all', search: 'T1' })).toBe(true);
    expect(gridFilterActive({ view: 'only-in-comparison', search: '' })).toBe(true);
  });

  it('shows values and Match as display text', () => {
    expect(valueText(null)).toBe('');
    expect(valueText({ type: 'blank' })).toBe('');
    expect(valueText({ type: 'number', number: 1250, display: '1,250.00', format: '#,##0.00' })).toBe('1,250.00');
    expect(valueText({ type: 'error', error: '#N/A' })).toBe('#N/A');
    expect(valueText({ type: 'boolean', boolean: false })).toBe('FALSE');
    expect([matchText(true), matchText(false), matchText(null)]).toEqual(['TRUE', 'FALSE', '']);
  });

  const row = (overrides: Partial<GridRow>): GridRow => ({
    compositeKey: 'T1',
    key: 'T1',
    keyStatus: 'Found',
    duplicateNote: '',
    duplicateNoteParts: [],
    allMatch: true,
    columns: [{ column: 'Notional', reference: { type: 'text', text: 'FALSE' }, comparison: { type: 'text', text: 'Only in Comparison' }, match: true }],
    sourceRows: { comparison: [2], reference: [2] },
    ...overrides,
  });

  it('highlights by status and Match, never by the text in a cell (F26)', () => {
    expect(gridRowHighlights(row({}))).toEqual({});
    expect(gridRowHighlights(row({ allMatch: false, columns: [{ ...row({}).columns[0]!, match: false }] }))).toEqual({
      'All Match': 'false',
      Notional_Match: 'false',
    });
    expect(
      gridRowHighlights(row({ keyStatus: 'Only in Comparison', allMatch: 'Only in Comparison', columns: [{ column: 'Notional', reference: null, comparison: { type: 'blank' }, match: null }] })),
    ).toEqual({ 'Key Status': 'only-in-comparison', 'All Match': 'only-in-comparison' });
  });

  it('highlights an Annotated Comparison Key Status only for a key only on the Comparison side', () => {
    expect(rowStatusHighlight('Only in Comparison')).toBe('only-in-comparison');
    expect(rowStatusHighlight('Only in Reference')).toBeNull();
    expect(rowStatusHighlight('Found')).toBeNull();
  });
});
