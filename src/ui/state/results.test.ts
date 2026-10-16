import { describe, expect, it } from 'vitest';
import type { GridRow } from '../../engine';
import { filterText, formatRunTime, gridFilterActive, gridRowHighlights, gridViewOptions, matchText, rowStatusHighlight, valueText } from './results';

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

  it('highlights by status and Match, never by a label (F26)', () => {
    // The value cells read `FALSE` (text) and `Only in Comparison`: the first is red as any value showing FALSE is
    // (Phase 5 decision F6), the second is not amber, since amber follows the status.
    expect(gridRowHighlights(row({}))).toEqual({ Notional_Reference: 'false' });
    expect(gridRowHighlights(row({ columns: [{ column: 'Notional', reference: { type: 'boolean', boolean: false }, comparison: { type: 'boolean', boolean: true }, match: false }] }))).toEqual({
      Notional_Reference: 'false',
      Notional_Match: 'false',
    });
    const plain = { column: 'Notional', reference: { type: 'text' as const, text: 'x' }, comparison: { type: 'text' as const, text: 'x' }, match: true };
    expect(gridRowHighlights(row({ allMatch: false, columns: [{ ...plain, match: false }] }))).toEqual({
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

describe('row filter text (F31, SPEC §7.4)', () => {
  it('words a filter as column, condition and value', () => {
    expect(filterText({ column: 'Desk', condition: 'Equal to', values: ['FX-LDN'] })).toBe('Desk Equal to FX-LDN');
    expect(filterText({ column: 'Status', condition: 'Not in list', values: ['Cancelled', 'Void'] })).toBe('Status Not in list Cancelled; Void');
    expect(filterText({ column: 'Counterparty', condition: 'Is not null or empty', values: [] })).toBe('Counterparty Is not null or empty');
  });

  it('uses only the first value of a one-value condition and drops blank values, as the engine does', () => {
    expect(filterText({ column: 'Desk', condition: 'Contains', values: ['LDN', 'NYC'] })).toBe('Desk Contains LDN');
    expect(filterText({ column: 'Desk', condition: 'In list', values: ['A', ' ', 'B'] })).toBe('Desk In list A; B');
  });

  it('shows values separated by semicolons as stored (owner ruling F31d)', () => {
    expect(filterText({ column: 'Counterparty', condition: 'Equal to', values: ['Barclays; Deutsche Bank; Lloyds'] })).toBe(
      'Counterparty Equal to Barclays; Deutsche Bank; Lloyds',
    );
    expect(filterText({ column: 'Counterparty', condition: 'Not in list', values: ['HSBC;Citi', 'Lloyds'] })).toBe('Counterparty Not in list HSBC;Citi; Lloyds');
    expect(filterText({ column: 'Trader', condition: 'Equal to', values: ['Smith, John'] })).toBe('Trader Equal to Smith, John');
  });
});
