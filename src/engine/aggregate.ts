/** Aggregation (SPEC §7): reducing the compare values of a Group to one value per compare column. */
import { numberToKeyText } from './numbers';
import { excelErrorOf } from './errors';
import { isBlankValue, readNumber, round10 } from './numeric';
import { BLANK, type AggregationFunction, type Value } from './types';

/** The functions that need numbers (SPEC §4.8): every function but Count. */
export function needsNumbers(fn: AggregationFunction | null): boolean {
  return fn === 'Sum' || fn === 'Min' || fn === 'Max' || fn === 'Avg';
}

/**
 * An aggregated result as a number value (SPEC §7, convention C10): rounded to 10 decimal places, displayed in its
 * shortest decimal form (`0.30000000000000004` → `0.3`). Aggregated results are shown and exported as numbers.
 */
export function aggregatedNumber(n: number): Value {
  const number = round10(n);
  return { type: 'number', number, display: numberToKeyText(number), format: 'General' };
}

/**
 * True when a value in a Sum, Min, Max or Avg column on an aggregated side is treated as blank and recorded as a
 * `Non-numeric value in aggregated column` data issue (SPEC §4.8, §7): it is not blank, not a placeholder, not an
 * Excel error and can't be read as a number. A possible decimal comma is excluded: it has its own data issue.
 */
export function isNonNumericForAggregation(value: Value): boolean {
  if (isBlankValue(value) || excelErrorOf(value)) return false;
  return readNumber(value).kind === 'not-number';
}

/**
 * The result of a Group for one compare column (SPEC §7), from its values in source row order.
 * - Sum, Min, Max and Avg run on signed numeric values (numbers stored as text included, a lone `-` is 0). Blanks,
 *   placeholders and other non-numeric values are left out. If any value is an Excel error, the result is the first
 *   error in source row order. If no value is numeric, the result is blank.
 * - Count counts non-blank values of any type, error values included; an all-blank Group counts 0.
 */
export function aggregate(values: readonly Value[], fn: AggregationFunction): Value {
  if (fn === 'Count') return aggregatedNumber(values.filter((value) => !isBlankValue(value)).length);

  const numbers: number[] = [];
  for (const value of values) {
    const error = excelErrorOf(value);
    if (error) return { type: 'error', error };
    const reading = readNumber(value);
    if (reading.kind === 'number') numbers.push(reading.number);
  }
  if (numbers.length === 0) return BLANK;
  switch (fn) {
    case 'Sum':
      return aggregatedNumber(sum(numbers));
    case 'Avg':
      return aggregatedNumber(sum(numbers) / numbers.length);
    case 'Min':
      return aggregatedNumber(numbers.reduce((a, b) => Math.min(a, b)));
    case 'Max':
      return aggregatedNumber(numbers.reduce((a, b) => Math.max(a, b)));
  }
}

function sum(numbers: readonly number[]): number {
  let total = 0;
  for (const n of numbers) total += n;
  return total;
}
