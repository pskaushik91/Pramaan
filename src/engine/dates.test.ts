import { describe, expect, it } from 'vitest';
import {
  dateToSerial,
  dayNumber,
  formatDate,
  fromDayNumber,
  isValidDate,
  isoDate,
  parseDateText,
  serialTime,
  serialToDate,
} from './dates';

const d = (year: number, month: number, day: number) => ({ year, month, day });

describe('day numbers', () => {
  it('counts days from 1970-01-01', () => {
    expect(dayNumber(d(1970, 1, 1))).toBe(0);
    expect(dayNumber(d(1970, 1, 2))).toBe(1);
    expect(dayNumber(d(1969, 12, 31))).toBe(-1);
    expect(dayNumber(d(2000, 3, 1)) - dayNumber(d(2000, 2, 28))).toBe(2); // 2000 is a leap year
    expect(dayNumber(d(1900, 3, 1)) - dayNumber(d(1900, 2, 28))).toBe(1); // 1900 is not
  });

  it('round-trips every day from 1899 to 2101', () => {
    for (let day = dayNumber(d(1899, 1, 1)); day <= dayNumber(d(2101, 12, 31)); day++) {
      expect(dayNumber(fromDayNumber(day))).toBe(day);
    }
  });
});

describe('Excel serial numbers (SPEC §8.3, §11)', () => {
  it('reads 1900-system serials, including the 29 February 1900 Excel counts', () => {
    expect(serialToDate(1, false)).toEqual(d(1900, 1, 1));
    expect(serialToDate(59, false)).toEqual(d(1900, 2, 28));
    expect(serialToDate(60, false)).toEqual(d(1900, 2, 29));
    expect(serialToDate(61, false)).toEqual(d(1900, 3, 1));
    expect(serialToDate(46461, false)).toEqual(d(2027, 3, 15)); // DT-07
    expect(serialToDate(46447, false)).toEqual(d(2027, 3, 1)); // Main T1001
  });

  it('reads 1904-system serials (IN-15)', () => {
    expect(serialToDate(0, true)).toEqual(d(1904, 1, 1));
    expect(serialToDate(44999, true)).toEqual(d(2027, 3, 15));
    expect(serialToDate(45350, true)).toEqual(d(2028, 2, 29));
  });

  it('gives the same calendar date from both systems (DT-08)', () => {
    expect(serialToDate(46461, false)).toEqual(serialToDate(46461 - 1462, true));
  });

  it('ignores the time part of a serial', () => {
    expect(serialToDate(46461.75, false)).toEqual(d(2027, 3, 15));
    expect(serialToDate(46461.999, false)).toEqual(d(2027, 3, 15));
  });

  it('converts dates back to serials', () => {
    for (const serial of [1, 59, 60, 61, 46461]) expect(dateToSerial(serialToDate(serial, false), false)).toBe(serial);
    for (const serial of [0, 1, 44999]) expect(dateToSerial(serialToDate(serial, true), true)).toBe(serial);
  });

  it('gives the time of a date-time serial as hh:mm', () => {
    expect(serialTime(46461)).toBeUndefined();
    expect(serialTime(46461.75)).toBe('18:00');
    expect(serialTime(46461 + (14 * 60 + 30) / 1440)).toBe('14:30');
  });
});

describe('formatting', () => {
  it('formats dd/mm/yyyy and yyyy-mm-dd', () => {
    expect(formatDate(d(2027, 3, 5))).toBe('05/03/2027');
    expect(isoDate(d(2027, 3, 5))).toBe('2027-03-05');
  });
});

describe('isValidDate', () => {
  it('rejects dates that do not exist', () => {
    expect(isValidDate(d(2027, 2, 31))).toBe(false);
    expect(isValidDate(d(2027, 2, 29))).toBe(false);
    expect(isValidDate(d(2028, 2, 29))).toBe(true);
    expect(isValidDate(d(2027, 13, 1))).toBe(false);
    expect(isValidDate(d(2027, 4, 31))).toBe(false);
    expect(isValidDate(d(2027, 1, 0))).toBe(false);
  });
});

describe('parseDateText (SPEC §8.3)', () => {
  it.each([
    ['15/03/2027', d(2027, 3, 15)],
    ['15/3/2027', d(2027, 3, 15)],
    ['5/3/2027', d(2027, 3, 5)],
    ['03/04/2027', d(2027, 4, 3)], // always day first
    ['3/4/2027', d(2027, 4, 3)],
    ['2027-03-15', d(2027, 3, 15)],
    ['15-Mar-2027', d(2027, 3, 15)],
    ['15-mar-2027', d(2027, 3, 15)],
    ['15-MAR-2027', d(2027, 3, 15)],
    ['1-Sep-2027', d(2027, 9, 1)],
  ])('reads %j', (text, date) => {
    expect(parseDateText(text)).toEqual(date);
  });

  it.each([
    ['15/03/2027 14:30', d(2027, 3, 15)],
    ['15/03/2027 14:30:59', d(2027, 3, 15)],
    ['15/03/2027 2:30 PM', d(2027, 3, 15)],
    ['2027-03-15T14:30:00', d(2027, 3, 15)],
    ['2027-03-15T14:30:00.000Z', d(2027, 3, 15)],
    ['2027-03-15 14:30', d(2027, 3, 15)],
    ['15-Mar-2027 09:05', d(2027, 3, 15)],
    ['15/03/2027 25:00', d(2027, 3, 15)], // the time is never checked (owner ruling, Phase 1 Q3)
    ['15/03/2027 13:00 PM', d(2027, 3, 15)],
    ['2027-03-15T99:99:99', d(2027, 3, 15)],
  ])('reads %j and ignores the time', (text, date) => {
    expect(parseDateText(text)).toEqual(date);
  });

  it('cleans spaces and line breaks around the text first', () => {
    expect(parseDateText('15/03/2027\r\n')).toEqual(d(2027, 3, 15));
    expect(parseDateText('  15/03/2027\u00A0')).toEqual(d(2027, 3, 15));
  });

  it.each([
    '31/02/2027', // does not exist (DT-10)
    '29/02/2027',
    '15/13/2027',
    '15/03/27', // no two-digit years
    '15-03-2027',
    '2027/03/15',
    '2027-3-15',
    '15-Foo-2027',
    '15-March-2027',
    '15.03.2027',
    'TBC',
    '46461',
    '15/03/2027x',
    '',
  ])('does not read %j as a date', (text) => {
    expect(parseDateText(text)).toBeNull();
  });
});
