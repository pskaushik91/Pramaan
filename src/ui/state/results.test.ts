import { describe, expect, it } from 'vitest';
import { formatRunTime, gridFilterActive, gridViewOptions, matchText, valueText } from './results';

describe('results view helpers', () => {
  it('formats the run time as dd/mm/yyyy hh:mm in local time', () => {
    expect(formatRunTime(new Date(2027, 3, 1, 9, 5).getTime())).toBe('01/04/2027 09:05');
    expect(formatRunTime(new Date(2026, 11, 31, 23, 59).getTime())).toBe('31/12/2026 23:59');
  });

  it('offers the four filters, one mismatch filter per compare column', () => {
    expect(gridViewOptions(['Notional', 'Rate'])).toEqual([
      { value: 'all', label: 'All rows' },
      { value: 'all-match-false', label: 'All Match = FALSE' },
      { value: 'only-in-comparison', label: 'Only in Comparison' },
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
});
