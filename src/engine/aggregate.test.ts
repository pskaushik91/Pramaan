import { describe, expect, it } from 'vitest';
import { aggregate, aggregatedNumber, isNonNumericForAggregation, needsNumbers } from './aggregate';
import type { Value } from './types';

const text = (t: string): Value => ({ type: 'text', text: t });
const num = (n: number): Value => ({ type: 'number', number: n, display: String(n), format: 'General' });
const blank: Value = { type: 'blank' };
const date: Value = { type: 'date', date: '2027-03-15', display: '15/03/2027', serial: 46461, format: 'dd/mm/yyyy' };
const na: Value = { type: 'error', error: '#N/A' };
const ref: Value = { type: 'error', error: '#REF!' };

const result = (values: Value[], fn: Parameters<typeof aggregate>[1]) => {
  const value = aggregate(values, fn);
  if (value.type === 'number') return value.number;
  if (value.type === 'error') return value.error;
  return value.type;
};

describe('aggregation functions (SPEC §7)', () => {
  it('Sum adds signed numeric values (AG-01, AG-08)', () => {
    expect(result([num(300), num(-500)], 'Sum')).toBe(-200);
    expect(result([num(1000000), num(250000), num(-50000)], 'Sum')).toBe(1200000);
  });

  it('Sum includes numbers stored as text and reads a lone dash as 0 (AG-10)', () => {
    expect(result([text('1,000'), text('(250)'), num(50), text('-')], 'Sum')).toBe(800);
  });

  it('Count counts non-blank values of any type, including errors, dates, text and a lone dash (AG-02)', () => {
    expect(result([text('L1'), text('L2'), text('L3')], 'Count')).toBe(3);
    expect(result([num(500000), text('TBC'), blank, text('-')], 'Count')).toBe(3);
    expect(result([date, na], 'Count')).toBe(2);
    expect(result([text('N/A'), text('NULL'), text('nil'), text('  '), blank], 'Count')).toBe(0);
    expect(result([{ type: 'boolean', boolean: false }], 'Count')).toBe(1);
  });

  it('Min gives the smallest numeric value (AG-03)', () => {
    expect(result([num(300), num(-500), text('100')], 'Min')).toBe(-500);
  });

  it('Max gives the largest numeric value (AG-04)', () => {
    expect(result([num(300), num(-500), text('1,000')], 'Max')).toBe(1000);
  });

  it('Avg gives the mean of non-blank numeric values, leaving blanks out (AG-05)', () => {
    expect(result([num(100), num(200), blank, text('N/A')], 'Avg')).toBe(150);
    expect(result([num(1), num(2), num(2)], 'Avg')).toBe(1.6666666667); // rounded to 10 decimal places
  });

  it('gives blank when every value is blank, except Count which gives 0 (AG-09)', () => {
    for (const fn of ['Sum', 'Min', 'Max', 'Avg'] as const) expect(result([blank, text('NULL')], fn), fn).toBe('blank');
    expect(result([blank, text('NULL')], 'Count')).toBe(0);
    expect(result([], 'Sum')).toBe('blank');
  });

  it('treats other non-numeric values as blank in Sum, Min, Max and Avg (AG-11)', () => {
    expect(result([num(500000), text('TBC'), num(250000)], 'Sum')).toBe(750000);
    expect(result([text('TBC'), date, { type: 'boolean', boolean: true }], 'Sum')).toBe('blank');
    expect(result([text('1,5'), num(2)], 'Max')).toBe(2);
  });

  it('gives the first Excel error in source row order when any row holds one (AG-13)', () => {
    expect(result([num(500000), na, num(250000)], 'Sum')).toBe('#N/A');
    expect(result([ref, na], 'Avg')).toBe('#REF!');
    expect(result([text('#DIV/0!'), num(5)], 'Min')).toBe('#DIV/0!');
    expect(aggregate([na], 'Max')).toEqual({ type: 'error', error: '#N/A' });
  });

  it('rounds the result to 10 decimal places and shows it in its shortest form (AG-14, C10)', () => {
    expect(aggregate([num(0.1), num(0.2)], 'Sum')).toEqual({ type: 'number', number: 0.3, display: '0.3', format: 'General' });
    expect(aggregate([num(500), num(-500)], 'Sum')).toEqual({ type: 'number', number: 0, display: '0', format: 'General' });
    expect(aggregatedNumber(1500000)).toEqual({ type: 'number', number: 1500000, display: '1500000', format: 'General' });
  });
});

describe('which values need numbers (SPEC §4.8)', () => {
  it('Sum, Min, Max and Avg need numbers; Count does not', () => {
    expect(['Sum', 'Min', 'Max', 'Avg', 'Count', null].map((fn) => needsNumbers(fn as never))).toEqual([true, true, true, true, false, false]);
  });

  it('a non-blank value that is neither numeric nor an error is a non-numeric value (AG-11)', () => {
    expect(isNonNumericForAggregation(text('TBC'))).toBe(true);
    expect(isNonNumericForAggregation(text('500 CR'))).toBe(true);
    expect(isNonNumericForAggregation(date)).toBe(true);
    expect(isNonNumericForAggregation({ type: 'boolean', boolean: true })).toBe(true);
    for (const value of [num(5), text('1,000'), text('-'), blank, text('N/A'), text('  '), na, text('#REF!'), text('1,5')]) {
      expect(isNonNumericForAggregation(value), JSON.stringify(value)).toBe(false);
    }
  });
});
