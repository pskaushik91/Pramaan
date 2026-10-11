import { describe, expect, it } from 'vitest';
import { cleanText, codePointLength, findHeaderColumns, headersMatch, isBlankText, normaliseHeader, sameName } from './text';

describe('cleanText (SPEC §8.1, §6.1 step 2)', () => {
  it('treats non-breaking spaces and tabs as ordinary spaces', () => {
    expect(cleanText('New York')).toBe('New York');
    expect(cleanText('New\tYork')).toBe('New York');
    expect(cleanText('1 000')).toBe('1 000');
  });

  it('removes zero-width characters', () => {
    expect(cleanText('T98​02')).toBe('T9802');
    expect(cleanText('‌A‍B⁠C﻿')).toBe('ABC');
  });

  it('trims leading and trailing spaces, including ones that were non-breaking spaces or tabs', () => {
    expect(cleanText('  T9202 ')).toBe('T9202');
    expect(cleanText(' T9803​')).toBe('T9803');
    expect(cleanText('\tFX-LDN\t')).toBe('FX-LDN');
  });

  it('keeps internal spaces exactly; repeated spaces are not collapsed', () => {
    expect(cleanText('New  York')).toBe('New  York');
  });

  it('keeps case', () => {
    expect(cleanText('Barclays')).toBe('Barclays');
  });
});

describe('isBlankText (SPEC §3: a cell holding only spaces counts as blank)', () => {
  it.each(['', ' ', '   ', ' ', '\t', '​', '  \t '])('%j is blank', (text) => {
    expect(isBlankText(text)).toBe(true);
  });

  it.each(['0', '-', 'N/A', 'NA', '.'])('%j is not blank', (text) => {
    expect(isBlankText(text)).toBe(false);
  });
});

describe('header matching rule (SPEC §4.2)', () => {
  it('trims, treats non-breaking spaces and tabs as spaces, and ignores case', () => {
    expect(headersMatch('Notional ', 'notional')).toBe(true);
    expect(headersMatch(' Trade\tID', 'trade id')).toBe(true);
    expect(headersMatch('TRADE ID', 'Trade ID')).toBe(true);
    expect(normaliseHeader('  Notional Amt ')).toBe('notional amt');
  });

  it('keeps internal spaces', () => {
    expect(headersMatch('Trade  ID', 'Trade ID')).toBe(false);
  });

  it('does not match different names', () => {
    expect(headersMatch('Notional', 'Notional Amt')).toBe(false);
  });

  it('finds every matching column, so a repeated header is ambiguous', () => {
    expect(findHeaderColumns(['Trade ID', 'Notional', 'notional '], 'Notional')).toEqual([1, 2]);
    expect(findHeaderColumns(['Trade ID', 'Notional'], 'Book')).toEqual([]);
  });

  it('never matches blank headers', () => {
    expect(findHeaderColumns(['', ' ', 'Book'], '')).toEqual([]);
    expect(findHeaderColumns(['', ' ', 'Book'], ' ')).toEqual([]);
  });
});

describe('sameName (SPEC §4.9: NFC normalisation)', () => {
  it('matches a decomposed name with its precomposed form', () => {
    expect(sameName('Société.xlsx', 'Société.xlsx')).toBe(true);
    expect(sameName('Main', 'main')).toBe(false);
  });
});

describe('codePointLength', () => {
  it('counts a character outside the BMP once', () => {
    expect(codePointLength('A|B')).toBe(3);
    expect(codePointLength('\u{1F600}A')).toBe(2);
  });
});
