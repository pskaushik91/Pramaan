import { describe, expect, it } from 'vitest';
import { integerDigitCount, isScientificDisplay, numberToKeyText } from './numbers';

describe('numberToKeyText (SPEC §6.1 step 1)', () => {
  it('writes whole numbers without a decimal part', () => {
    expect(numberToKeyText(123)).toBe('123');
    expect(numberToKeyText(123.0)).toBe('123');
    expect(numberToKeyText(-24)).toBe('-24');
    expect(numberToKeyText(-0)).toBe('0');
  });

  it('writes other numbers in their shortest exact form', () => {
    expect(numberToKeyText(1.5)).toBe('1.5');
    expect(numberToKeyText(0.1 + 0.2)).toBe('0.30000000000000004');
    expect(numberToKeyText(-0.25)).toBe('-0.25');
  });

  it('never uses scientific notation', () => {
    expect(numberToKeyText(12300000000)).toBe('12300000000'); // KY-11
    expect(numberToKeyText(1234567890123450)).toBe('1234567890123450');
    expect(numberToKeyText(1e21)).toBe('1000000000000000000000');
    expect(numberToKeyText(1.5e-7)).toBe('0.00000015');
    expect(numberToKeyText(-1e-7)).toBe('-0.0000001');
    expect(numberToKeyText(1.25e-10)).toBe('0.000000000125');
  });
});

describe('Long numeric ID helpers (SPEC §6.8)', () => {
  it('counts integer digits', () => {
    expect(integerDigitCount(1234567890123450)).toBe(16);
    expect(integerDigitCount(123456789012345)).toBe(15);
    expect(integerDigitCount(-12.5)).toBe(2);
    expect(integerDigitCount(0.5)).toBe(1);
  });

  it('spots scientific notation in displayed text', () => {
    expect(isScientificDisplay('1.23E+10')).toBe(true);
    expect(isScientificDisplay('1.23457E+15')).toBe(true);
    expect(isScientificDisplay('5e-3')).toBe(true);
    expect(isScientificDisplay('12300000000')).toBe(false);
    expect(isScientificDisplay('EUR 100')).toBe(false);
  });
});
