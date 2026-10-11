/**
 * The comparison rules (SPEC §8): the order of rules, text (§8.1), numbers (§8.2), dates (§8.3) and mixed, blank and
 * error values (§8.4). Every place that decides whether two values match uses `valuesMatch`.
 */
import { isoDate, parseDateText, serialToDate } from './dates';
import { excelErrorOf } from './errors';
import { isBlankValue, readNumber, round10 } from './numeric';
import { cleanText } from './text';
import type { ExcelErrorCode, Value } from './types';

/** The settings that apply to a comparison (SPEC §4.6). */
export interface CompareSettings {
  threshold: number;
  ignoreSign: boolean;
}

/** A value with the 1904 flag of the workbook it came from (SPEC §8.3: a bare number is read as that system's serial). */
export interface SideValue {
  value: Value;
  date1904: boolean;
}

/**
 * How a value takes part in the comparison, decided by the first rule of SPEC §8 that fits it alone:
 * an Excel error, a blank (or placeholder), a date-like value, a number, or text.
 */
export type Interpreted =
  | { kind: 'error'; error: ExcelErrorCode }
  | { kind: 'blank' }
  /** `date` is `yyyy-mm-dd`; only the date part is ever compared. */
  | { kind: 'date'; date: string }
  | { kind: 'number'; number: number }
  /** Cleaned (SPEC §8.1) and lower-cased, for a case-insensitive match. */
  | { kind: 'text'; text: string };

export function interpret(value: Value): Interpreted {
  const error = excelErrorOf(value);
  if (error) return { kind: 'error', error };
  if (isBlankValue(value)) return { kind: 'blank' };
  if (value.type === 'date') return { kind: 'date', date: value.date };
  if (value.type === 'text') {
    const date = parseDateText(value.text);
    if (date) return { kind: 'date', date: isoDate(date) };
  }
  const reading = readNumber(value);
  if (reading.kind === 'number') return { kind: 'number', number: reading.number };
  if (value.type === 'boolean') return { kind: 'text', text: value.boolean ? 'true' : 'false' };
  return { kind: 'text', text: value.type === 'text' ? cleanText(value.text).toLowerCase() : '' };
}

/** The match rule for numbers (SPEC §8.2), after rounding both values and their difference to 10 decimal places. */
export function numbersMatch(reference: number, comparison: number, settings: CompareSettings): boolean {
  const r = round10(reference);
  const c = round10(comparison);
  const difference = settings.ignoreSign ? Math.abs(Math.abs(r) - Math.abs(c)) : Math.abs(r - c);
  return round10(difference) <= settings.threshold;
}

/** The calendar date (`yyyy-mm-dd`) a value gives when it is compared as a date, or null when it can't be one. */
function asDate(interpreted: Interpreted, date1904: boolean): string | null {
  if (interpreted.kind === 'date') return interpreted.date;
  if (interpreted.kind === 'number') return isoDate(serialToDate(interpreted.number, date1904));
  return null;
}

/**
 * Compares a Reference value with a Comparison value under the order of rules in SPEC §8; the first rule that fits
 * decides:
 * 1. Error: either is an Excel error value → TRUE only if both are the same error.
 * 2. Blank: either is blank (empty, only spaces, or a placeholder) → TRUE only if both are blank.
 * 3. Date: either is date-like → the other must be date-like, or a number read as an Excel date serial of its own
 *    workbook's date system; only the date parts are compared, exactly (no Threshold, no Ignore sign).
 * 4. Number: both read as numbers → the numeric match rule with Threshold and Ignore sign.
 * 5. Text: anything else → case-insensitive text after cleaning.
 */
export function valuesMatch(reference: SideValue, comparison: SideValue, settings: CompareSettings): boolean {
  const r = interpret(reference.value);
  const c = interpret(comparison.value);
  if (r.kind === 'error' || c.kind === 'error') return r.kind === 'error' && c.kind === 'error' && r.error === c.error;
  if (r.kind === 'blank' || c.kind === 'blank') return r.kind === c.kind;
  if (r.kind === 'date' || c.kind === 'date') {
    const rDate = asDate(r, reference.date1904);
    const cDate = asDate(c, comparison.date1904);
    return rDate !== null && rDate === cDate;
  }
  if (r.kind === 'number' && c.kind === 'number') return numbersMatch(r.number, c.number, settings);
  if (r.kind === 'text' && c.kind === 'text') return r.text === c.text;
  return false; // a number against non-numeric text
}
