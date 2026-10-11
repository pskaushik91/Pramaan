import { describe, expect, it } from 'vitest';
import { interpret, numbersMatch, valuesMatch, type CompareSettings } from './compare';
import type { Value } from './types';

const text = (t: string): Value => ({ type: 'text', text: t });
const num = (n: number, display = String(n), format = 'General'): Value => ({ type: 'number', number: n, display, format });
const blank: Value = { type: 'blank' };
const bool = (b: boolean): Value => ({ type: 'boolean', boolean: b });
const error = (code: '#N/A' | '#REF!' | '#DIV/0!'): Value => ({ type: 'error', error: code });
/** A date cell for 2027-03-15 (1900 serial 46461), optionally with a time. */
const dateCell = (date = '2027-03-15', serial = 46461, time?: string): Value => ({
  type: 'date',
  date,
  ...(time ? { time } : {}),
  display: date.split('-').reverse().join('/') + (time ? ` ${time}` : ''),
  serial,
  format: 'dd/mm/yyyy',
});

const DEFAULT: CompareSettings = { threshold: 0, ignoreSign: false };

/** Reference value first, Comparison value second, both from 1900-system workbooks unless given. */
function match(reference: Value, comparison: Value, settings: Partial<CompareSettings> = {}, date1904 = { reference: false, comparison: false }) {
  return valuesMatch(
    { value: reference, date1904: date1904.reference },
    { value: comparison, date1904: date1904.comparison },
    { ...DEFAULT, ...settings },
  );
}

/** Both orders give the same result ("either way round", SPEC §8.4). */
function matchBothWays(a: Value, b: Value, settings: Partial<CompareSettings> = {}) {
  const forward = match(a, b, settings);
  expect(match(b, a, settings), 'the same result either way round').toBe(forward);
  return forward;
}

describe('§8.1 text', () => {
  it('is case-insensitive (TX-01)', () => {
    expect(matchBothWays(text('Barclays'), text('BARCLAYS'))).toBe(true);
  });

  it('trims leading and trailing spaces (TX-02)', () => {
    expect(matchBothWays(text('  Barclays '), text('Barclays'))).toBe(true);
  });

  it('keeps internal spaces exactly; repeated spaces are not collapsed (TX-03)', () => {
    expect(matchBothWays(text('New  York'), text('New York'))).toBe(false);
  });

  it('treats non-breaking spaces and tabs as spaces and removes zero-width characters (TX-04)', () => {
    expect(matchBothWays(text('New York'), text('New York'))).toBe(true);
    expect(matchBothWays(text('New\tYork'), text('New York'))).toBe(true);
    expect(matchBothWays(text('Bar​clays'), text('Barclays'))).toBe(true);
  });

  it('compares boolean cells as the text TRUE or FALSE (TX-05)', () => {
    expect(matchBothWays(bool(true), text('true'))).toBe(true);
    expect(matchBothWays(bool(false), text('FALSE'))).toBe(true);
    expect(matchBothWays(bool(true), bool(true))).toBe(true);
    expect(matchBothWays(bool(true), text('yes'))).toBe(false);
    expect(matchBothWays(bool(true), num(1))).toBe(false);
  });
});

describe('§8.2 numbers', () => {
  it('compares numbers stored as text with number cells (NU-01, NU-02, NU-03, NU-05)', () => {
    expect(matchBothWays(text('1,250.00'), num(1250))).toBe(true);
    expect(matchBothWays(text('1,00,000'), num(100000))).toBe(true);
    expect(matchBothWays(text('($500)'), num(-500))).toBe(true);
    expect(matchBothWays(text('500-'), text('(500)'))).toBe(true);
  });

  it('compares a percentage cell by its stored value (NU-06)', () => {
    expect(matchBothWays(num(0.05, '5%', '0%'), num(0.05))).toBe(true);
    expect(matchBothWays(text('5%'), num(0.05))).toBe(true);
  });

  it('applies the threshold inside, exactly at and outside it (NU-09)', () => {
    expect(matchBothWays(num(1.05), num(1.0), { threshold: 0.1 })).toBe(true);
    expect(matchBothWays(num(1.1), num(1.0), { threshold: 0.1 })).toBe(true);
    expect(matchBothWays(num(1.2), num(1.0), { threshold: 0.1 })).toBe(false);
  });

  it('needs equal values after rounding with threshold 0 (NU-10, AG-14)', () => {
    expect(matchBothWays(num(100), num(100))).toBe(true);
    expect(matchBothWays(num(100), num(100.01))).toBe(false);
    expect(matchBothWays(num(0.1 + 0.2), num(0.3))).toBe(true);
    expect(matchBothWays(num(1.00000000001), num(1))).toBe(true); // equal after rounding to 10 decimal places
    expect(matchBothWays(num(1.0000000001), num(1))).toBe(false);
  });

  it('compares absolute values only when Ignore sign is on (NU-11)', () => {
    expect(matchBothWays(num(-500), num(500))).toBe(false);
    expect(matchBothWays(num(-500), num(500), { ignoreSign: true })).toBe(true);
    expect(matchBothWays(num(-500), num(499), { ignoreSign: true, threshold: 1 })).toBe(true);
    expect(matchBothWays(num(-500), num(498), { ignoreSign: true, threshold: 1 })).toBe(false);
  });

  it('numbersMatch rounds both values and their difference before applying the threshold', () => {
    expect(numbersMatch(1.1, 1.0, { threshold: 0.1, ignoreSign: false })).toBe(true);
    expect(numbersMatch(-200, 200, { threshold: 0, ignoreSign: true })).toBe(true); // AG-08
  });

  it('a lone dash is 0 (NU-14)', () => {
    expect(matchBothWays(text('-'), num(0))).toBe(true);
    expect(matchBothWays(text('-'), blank)).toBe(false);
  });

  it('CR/DR markers and decimal commas are non-numeric text (NU-12, NU-13)', () => {
    expect(matchBothWays(text('500 CR'), num(500))).toBe(false);
    expect(matchBothWays(text('1,5'), num(1.5))).toBe(false);
    expect(matchBothWays(text('1,5'), text('1,5'))).toBe(true); // the same text
  });
});

describe('§8.3 dates', () => {
  it('reads d/m/yyyy text day first, with one- or two-digit day and month (DT-01, DT-02, DT-03)', () => {
    expect(matchBothWays(text('15/03/2027'), dateCell())).toBe(true);
    expect(matchBothWays(text('03/04/2027'), dateCell('2027-04-03', 46480))).toBe(true);
    expect(matchBothWays(text('3/4/2027'), dateCell('2027-04-03', 46480))).toBe(true);
    expect(matchBothWays(text('04/03/2027'), dateCell('2027-04-03', 46480))).toBe(false); // 4 March
  });

  it('reads ISO and d-mmm-yyyy text (DT-04)', () => {
    expect(matchBothWays(text('2027-03-15'), dateCell())).toBe(true);
    expect(matchBothWays(text('15-Mar-2027'), dateCell())).toBe(true);
    expect(matchBothWays(text('15-mar-2027'), text('2027-03-15'))).toBe(true);
  });

  it('compares only the date part (DT-05)', () => {
    expect(matchBothWays(text('15/03/2027 14:30'), dateCell())).toBe(true);
    expect(matchBothWays(text('2027-03-15T14:30:00'), text('15/03/2027'))).toBe(true);
    expect(matchBothWays(dateCell('2027-03-15', 46461.75, '18:00'), dateCell())).toBe(true);
  });

  it('never applies Threshold or Ignore sign to dates (DT-06)', () => {
    expect(matchBothWays(dateCell('2027-03-16', 46462), dateCell(), { threshold: 5 })).toBe(false);
    expect(matchBothWays(text('16/03/2027'), dateCell(), { threshold: 5, ignoreSign: true })).toBe(false);
  });

  it('reads a number against a date-like value as an Excel date serial (DT-07, C13, R16)', () => {
    expect(matchBothWays(dateCell(), num(46461))).toBe(true);
    expect(matchBothWays(text('15/03/2027'), num(46461))).toBe(true);
    expect(matchBothWays(dateCell(), text('46461'))).toBe(true);
    expect(matchBothWays(dateCell(), num(46461.9))).toBe(true); // the time part of the serial is ignored
    expect(matchBothWays(dateCell(), num(46462))).toBe(false);
  });

  it("reads a bare number with its own workbook's date system (DT-08, R5)", () => {
    // 15/03/2027 is serial 46461 in the 1900 system and 44999 (46461 - 1462) in the 1904 system.
    const date1904 = { reference: false, comparison: true };
    expect(match(dateCell(), num(44999), {}, date1904)).toBe(true);
    expect(match(dateCell(), num(46461), {}, date1904)).toBe(false);
    expect(match(num(44999), dateCell(), {}, { reference: true, comparison: false })).toBe(true);
  });

  it('a date against text that is neither date-like nor a number is FALSE (DT-09)', () => {
    expect(matchBothWays(dateCell(), text('TBC'))).toBe(false);
    expect(matchBothWays(text('15/03/2027'), bool(true))).toBe(false);
  });

  it('text naming a date that does not exist is compared as text (DT-10)', () => {
    expect(matchBothWays(text('31/02/2027'), text('31/02/2027'))).toBe(true);
    expect(matchBothWays(text('31/02/2027'), text('03/03/2027'))).toBe(false);
  });
});

describe('§8.4 mixed, blank and error values (every row of the table)', () => {
  it('an Excel error against the same error is TRUE (BL-05)', () => {
    expect(matchBothWays(error('#N/A'), error('#N/A'))).toBe(true);
  });

  it('an Excel error against anything else, including a different error, is FALSE (BL-06)', () => {
    expect(matchBothWays(error('#N/A'), error('#REF!'))).toBe(false);
    expect(matchBothWays(error('#N/A'), num(5))).toBe(false);
    expect(matchBothWays(error('#N/A'), blank)).toBe(false);
    expect(matchBothWays(error('#N/A'), text('N/A'))).toBe(false);
  });

  it('error text from a CSV is the same error as an error cell (BL-07)', () => {
    expect(matchBothWays(text('#N/A'), error('#N/A'))).toBe(true);
    expect(matchBothWays(text(' #DIV/0! '), error('#DIV/0!'))).toBe(true);
  });

  it('blank against blank is TRUE (BL-01)', () => {
    expect(matchBothWays(blank, blank)).toBe(true);
    expect(matchBothWays(blank, text('   '))).toBe(true);
    expect(matchBothWays(blank, { type: 'blank', uncachedFormula: true })).toBe(true);
  });

  it('a placeholder against blank is TRUE (BL-04)', () => {
    expect(matchBothWays(text('N/A'), blank)).toBe(true);
    expect(matchBothWays(text('NULL'), blank)).toBe(true);
    expect(matchBothWays(text('nil'), text('N/A'))).toBe(true);
  });

  it('blank against any non-blank value, including 0, is FALSE (BL-02, TX-06)', () => {
    expect(matchBothWays(blank, num(0))).toBe(false);
    expect(matchBothWays(blank, text('NA'))).toBe(false);
    expect(matchBothWays(blank, dateCell())).toBe(false);
    expect(matchBothWays(blank, bool(false))).toBe(false);
  });

  it('a lone dash against 0 is TRUE', () => {
    expect(matchBothWays(text('-'), num(0))).toBe(true);
  });

  it('a number or numeric text against non-numeric text is FALSE (BL-03)', () => {
    expect(matchBothWays(num(500), text('TBC'))).toBe(false);
    expect(matchBothWays(text('500'), text('five hundred'))).toBe(false);
  });

  it('a date-like value against text that is neither date-like nor a number is FALSE', () => {
    expect(matchBothWays(dateCell(), text('soon'))).toBe(false);
  });
});

describe('the order of rules (SPEC §8): the first rule that fits decides', () => {
  it('rule 1 (error) comes before rule 2 (blank): an error against blank is FALSE, not a blank comparison', () => {
    expect(interpret(error('#N/A'))).toEqual({ kind: 'error', error: '#N/A' });
    expect(matchBothWays(error('#N/A'), blank)).toBe(false);
  });

  it('rule 2 (blank) comes before rule 3 (date): blank against a date is FALSE', () => {
    expect(interpret(text('nil'))).toEqual({ kind: 'blank' });
    expect(matchBothWays(text('NULL'), dateCell())).toBe(false);
  });

  it('rule 3 (date) comes before rule 4 (number): a date against a number compares dates, without the threshold', () => {
    expect(interpret(dateCell())).toEqual({ kind: 'date', date: '2027-03-15' });
    // As numbers, 46461 and 46462 would match with Threshold 5; as dates they are a day apart.
    expect(matchBothWays(dateCell(), num(46462), { threshold: 5 })).toBe(false);
  });

  it('rule 4 (number) comes before rule 5 (text): numbers that differ as text match as numbers', () => {
    expect(interpret(text(' 1,000 '))).toEqual({ kind: 'number', number: 1000 });
    expect(matchBothWays(text('1,000.00'), text('1000'))).toBe(true);
  });

  it('rule 5 (text) is the fallback for anything else', () => {
    expect(interpret(text(' Hello '))).toEqual({ kind: 'text', text: 'hello' });
    expect(interpret(bool(true))).toEqual({ kind: 'text', text: 'true' });
    expect(matchBothWays(text('Hello'), text('HELLO'))).toBe(true);
  });
});
