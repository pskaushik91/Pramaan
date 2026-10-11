import { describe, expect, it } from 'vitest';
import { isBlankValue, isPlaceholder, numberOf, readNumber, readNumberText, round10 } from './numeric';
import type { Value } from './types';

const num = (text: string) => {
  const reading = readNumberText(text);
  return reading.kind === 'number' ? reading.number : reading.kind;
};

describe('reading text as a number (SPEC §8.2)', () => {
  it('reads plain numbers, signs and decimals', () => {
    expect(num('123')).toBe(123);
    expect(num('-500')).toBe(-500);
    expect(num('+500')).toBe(500);
    expect(num('1250.50')).toBe(1250.5);
    expect(num('.5')).toBe(0.5);
    expect(num('5.')).toBe(5);
  });

  it('step 1: treats non-breaking spaces and tabs as spaces, removes zero-width characters, then every space (NU-08)', () => {
    expect(num('1 000')).toBe(1000);
    expect(num('1 000 000')).toBe(1000000);
    expect(num('\t1\t000 ')).toBe(1000);
    expect(num('1​000')).toBe(1000);
    expect(num('- 500')).toBe(-500);
  });

  it('step 2: removes one currency symbol at the start or end, or next to a sign or bracket (NU-03)', () => {
    expect(num('$1,000')).toBe(1000);
    expect(num('€500')).toBe(500);
    expect(num('£500')).toBe(500);
    expect(num('¥500')).toBe(500);
    expect(num('₹500')).toBe(500);
    expect(num('500$')).toBe(500);
    expect(num('-$500')).toBe(-500);
    expect(num('$-500')).toBe(-500);
    expect(num('($500)')).toBe(-500);
    expect(num('(500$)')).toBe(-500);
    expect(num('500€-')).toBe(-500);
  });

  it('step 2: removes a three-letter ISO 4217 code in any case, and Rs or Rs. (NU-03, R17)', () => {
    expect(num('USD 1,000')).toBe(1000);
    expect(num('INR 500')).toBe(500);
    expect(num('500 EUR')).toBe(500);
    expect(num('gbp500')).toBe(500);
    expect(num('Rs. 500')).toBe(500);
    expect(num('Rs.500')).toBe(500);
    expect(num('Rs 500')).toBe(500);
    expect(num('RS500')).toBe(500);
    expect(num('500 rs.')).toBe(500);
    expect(num('(USD 500)')).toBe(-500);
    expect(num('-INR 500')).toBe(-500);
  });

  it('step 2: does not remove three-letter text that is not an ISO 4217 code, or more than one marker', () => {
    expect(num('TBC')).toBe('not-number'); // NU-04
    expect(num('TBC 500')).toBe('not-number');
    expect(num('500 ABC')).toBe('not-number');
    expect(num('$500 USD')).toBe('not-number');
    expect(num('$$500')).toBe('not-number');
    expect(num('5$00')).toBe('not-number'); // inside the digits
    expect(num('USD')).toBe('not-number');
  });

  it('step 3: flags a possible decimal comma and does not read it as a number (NU-13)', () => {
    expect(num('1,5')).toBe('decimal-comma');
    expect(num('12,50')).toBe('decimal-comma');
    expect(num('1.234,56')).toBe('decimal-comma');
    expect(num('1.234.567,8')).toBe('decimal-comma');
    expect(num('(12,50)')).toBe('decimal-comma');
    expect(num('-1,5')).toBe('decimal-comma');
    expect(num('€ 1,5')).toBe('decimal-comma');
    expect(num('12,5%')).toBe('decimal-comma');
  });

  it('step 3: otherwise removes thousands-separator commas, including Indian grouping (NU-02)', () => {
    expect(num('1,250.00')).toBe(1250);
    expect(num('1,00,000')).toBe(100000);
    expect(num('1,000')).toBe(1000);
    expect(num('12,345,678.9')).toBe(12345678.9);
    expect(num('1,234.5')).toBe(1234.5);
  });

  it('step 4: reads accounting brackets as negative (NU-05)', () => {
    expect(num('(500)')).toBe(-500);
    expect(num('(1,250.00)')).toBe(-1250);
    expect(num('(5%)')).toBe(-0.05);
    expect(num('(-500)')).toBe('not-number');
    expect(num('(500')).toBe('not-number');
  });

  it('step 5: reads a trailing minus as negative (NU-05)', () => {
    expect(num('500-')).toBe(-500);
    expect(num('1,250.00-')).toBe(-1250);
    expect(num('-500-')).toBe('not-number');
  });

  it('step 6: reads a trailing % as a percentage (NU-06)', () => {
    expect(num('5%')).toBe(0.05);
    expect(num('-12.5%')).toBe(-0.125);
    expect(num('%5')).toBe('not-number');
  });

  it('step 7: reads scientific notation (NU-07)', () => {
    expect(num('1.5E+06')).toBe(1500000);
    expect(num('1.5e6')).toBe(1500000);
    expect(num('2E-3')).toBe(0.002);
    expect(num('1e999')).toBe('not-number');
  });

  it('reads a lone dash as 0, and placeholders and blank text as blank (NU-14, BL-04)', () => {
    expect(num('-')).toBe(0);
    expect(num('  -  ')).toBe(0);
    expect(num('N/A')).toBe('blank');
    expect(num('null')).toBe('blank');
    expect(num('NIL')).toBe('blank');
    expect(num('')).toBe('blank');
    expect(num('   ')).toBe('blank');
  });

  it('does not support CR/DR markers or other non-numeric text (NU-12)', () => {
    expect(num('500 CR')).toBe('not-number');
    expect(num('500 DR')).toBe('not-number');
    expect(num('NA')).toBe('not-number');
    expect(num('1-2')).toBe('not-number');
    expect(num('--5')).toBe('not-number');
    expect(num('0x10')).toBe('not-number');
    expect(num('Infinity')).toBe('not-number');
    expect(num('15/03/2027')).toBe('not-number');
  });
});

describe('reading a value as a number (SPEC §8.2)', () => {
  const date: Value = { type: 'date', date: '2027-03-15', display: '15/03/2027', serial: 46461, format: 'dd/mm/yyyy' };

  it('number cells are numbers, a percentage cell uses its stored value (NU-06)', () => {
    expect(numberOf({ type: 'number', number: 0.05, display: '5%', format: '0%' })).toBe(0.05);
    expect(numberOf({ type: 'text', text: '1,250.00' })).toBe(1250);
  });

  it('date cells, booleans and Excel error values are not numbers', () => {
    expect(readNumber(date).kind).toBe('not-number');
    expect(readNumber({ type: 'boolean', boolean: true }).kind).toBe('not-number');
    expect(readNumber({ type: 'error', error: '#N/A' }).kind).toBe('not-number');
    expect(readNumber({ type: 'text', text: '#DIV/0!' }).kind).toBe('not-number');
    expect(readNumber({ type: 'blank' }).kind).toBe('blank');
  });
});

describe('placeholders and blank values (SPEC §8 rule 2)', () => {
  it('N/A, NULL and nil in any case are placeholders; NA is ordinary text (TX-06)', () => {
    for (const text of ['N/A', 'n/a', 'NULL', 'Null', 'nil', 'NIL', ' N/A ']) expect(isPlaceholder(text), text).toBe(true);
    for (const text of ['NA', '#N/A', 'none', '-', 'N / A']) expect(isPlaceholder(text), text).toBe(false);
  });

  it('a blank value is an empty cell, a formula without a cached value, spaces only, or a placeholder', () => {
    expect(isBlankValue({ type: 'blank' })).toBe(true);
    expect(isBlankValue({ type: 'blank', uncachedFormula: true })).toBe(true);
    expect(isBlankValue({ type: 'text', text: '  \t' })).toBe(true);
    expect(isBlankValue({ type: 'text', text: 'NULL' })).toBe(true);
    expect(isBlankValue({ type: 'text', text: 'NA' })).toBe(false);
    expect(isBlankValue({ type: 'text', text: '-' })).toBe(false);
    expect(isBlankValue({ type: 'number', number: 0, display: '0', format: 'General' })).toBe(false);
  });
});

describe('rounding to 10 decimal places (SPEC §8.2)', () => {
  it('removes floating-point drift (AG-14)', () => {
    expect(round10(0.1 + 0.2)).toBe(0.3);
    expect(round10(1.1 - 1.0)).toBe(0.1);
  });

  it('keeps every digit of large values', () => {
    expect(round10(1234567.123456789)).toBe(1234567.123456789);
    expect(round10(98765432109.5)).toBe(98765432109.5);
  });

  it('rounds half away from zero, and never gives -0', () => {
    expect(round10(0.00000000005)).toBe(0.0000000001);
    expect(round10(-0.00000000005)).toBe(-0.0000000001);
    expect(Object.is(round10(-0.00000000001), 0)).toBe(true);
  });
});
