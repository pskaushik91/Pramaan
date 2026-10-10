import { describe, expect, it } from 'vitest';
import { excelSerial } from '../../scripts/test-data/excel-serial';

describe('excelSerial', () => {
  it('matches SPEC DT-07 for 2027-03-15 in the 1900 system', () => {
    expect(excelSerial('2027-03-15', false)).toBe(46461);
  });
  it('counts 1900-03-01 as 61 (after the fictitious 1900-02-29)', () => {
    expect(excelSerial('1900-03-01', false)).toBe(61);
    expect(excelSerial('1900-02-28', false)).toBe(59);
    expect(excelSerial('1900-01-01', false)).toBe(1);
  });
  it('shifts by 1462 days in the 1904 system', () => {
    expect(excelSerial('2027-03-15', true)).toBe(46461 - 1462);
    expect(excelSerial('1904-01-01', true)).toBe(0);
  });
  it('adds the time of day as a fraction', () => {
    expect(excelSerial('2027-03-15T14:30', false)).toBeCloseTo(46461 + 14.5 / 24, 9);
  });
  it('rejects impossible calendar dates', () => {
    expect(() => excelSerial('2027-02-30', false)).toThrow();
    expect(() => excelSerial('2027-13-01', false)).toThrow();
    expect(() => excelSerial('2027-00-10', false)).toThrow();
    expect(() => excelSerial('2027-04-31', false)).toThrow();
    expect(() => excelSerial('2027-02-29', false)).toThrow();
    expect(() => excelSerial('2027-03-00', false)).toThrow();
  });
  it('accepts real leap days and month ends', () => {
    expect(() => excelSerial('2028-02-29', false)).not.toThrow();
    expect(() => excelSerial('2000-02-29', false)).not.toThrow();
    expect(() => excelSerial('2100-02-29', false)).toThrow();
    expect(() => excelSerial('2027-12-31', true)).not.toThrow();
  });
  it('rejects hours above 23 and minutes above 59', () => {
    expect(() => excelSerial('2027-03-15T24:00', false)).toThrow();
    expect(() => excelSerial('2027-03-15T10:60', false)).toThrow();
    expect(() => excelSerial('2027-03-15T23:59', false)).not.toThrow();
    expect(() => excelSerial('2027-03-15T00:00', false)).not.toThrow();
  });
  it('rejects malformed input', () => {
    expect(() => excelSerial('15/03/2027', false)).toThrow();
  });
});
