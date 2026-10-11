/**
 * Reading a value as a number (SPEC §8.2), placeholders and the blank rule (SPEC §8 rule 2, §8.4). Validation,
 * aggregation and comparison all read numbers through `readNumber`.
 */
import { excelErrorOf } from './errors';
import { cleanText, isBlankText } from './text';
import type { Value } from './types';

/** Placeholders (SPEC §2, §8.2): text treated as blank, in any case. A bare `NA` is ordinary text. */
const PLACEHOLDERS: ReadonlySet<string> = new Set(['n/a', 'null', 'nil']);

export function isPlaceholder(text: string): boolean {
  return PLACEHOLDERS.has(cleanText(text).toLowerCase());
}

/**
 * True when a compare value is blank (SPEC §8 rule 2): an empty cell, a formula without a cached value, a cell
 * holding only spaces, or a placeholder. Key values never use this rule: in a key, placeholders are ordinary text.
 */
export function isBlankValue(value: Value): boolean {
  if (value.type === 'blank') return true;
  return value.type === 'text' && (isBlankText(value.text) || isPlaceholder(value.text));
}

/**
 * Active ISO 4217 alphabetic codes (including fund and precious-metal codes). Three-letter text outside this list,
 * such as `TBC`, is not a currency marker.
 */
const ISO_4217 = new Set(
  (
    'AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BOV BRL BSD BTN BWP BYN BZD CAD CDF ' +
    'CHE CHF CHW CLF CLP CNY COP COU CRC CUC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD ' +
    'GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR ' +
    'LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MXV MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK ' +
    'PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SLL SOS SRD SSP STN SVC SYP SZL THB TJS TMT ' +
    'TND TOP TRY TTD TWD TZS UAH UGX USD USN UYI UYU UYW UZS VED VES VND VUV WST XAF XAG XAU XBA XBB XBC XBD XCD XCG ' +
    'XDR XOF XPD XPF XPT XSU XTS XUA XXX YER ZAR ZMW ZWG ZWL'
  ).split(' '),
);

const CURRENCY_SYMBOLS = new Set(['$', '€', '£', '¥', '₹']);

/** The length of a currency marker at the start of `text`, or 0 (SPEC §8.2 step 2). */
function markerAtStart(text: string): number {
  if (CURRENCY_SYMBOLS.has(text.charAt(0))) return 1;
  if (/^rs\./i.test(text)) return 3;
  if (/^[a-z]{3}/i.test(text) && ISO_4217.has(text.slice(0, 3).toUpperCase())) return 3;
  if (/^rs(?![a-z])/i.test(text)) return 2;
  return 0;
}

/** The length of a currency marker at the end of `text`, or 0 (SPEC §8.2 step 2). */
function markerAtEnd(text: string): number {
  if (CURRENCY_SYMBOLS.has(text.charAt(text.length - 1))) return 1;
  if (/rs\.$/i.test(text)) return 3;
  if (/(?<![a-z])[a-z]{3}$/i.test(text) && ISO_4217.has(text.slice(-3).toUpperCase())) return 3;
  if (/(?<![a-z])rs$/i.test(text)) return 2;
  return 0;
}

/**
 * Removes one currency marker that sits outside the digits: at the start or end, or next to a sign or bracket, as
 * in `-$500`, `($500)` or `500 USD` (SPEC §8.2 step 2). Spaces have already been removed.
 */
function removeCurrencyMarker(text: string): string {
  const [, lead = '', rest = ''] = /^([+\-(]*)(.*)$/s.exec(text)!;
  const start = markerAtStart(rest);
  if (start > 0) return lead + rest.slice(start);
  const [, core = '', trail = ''] = /^(.*?)([+\-)%]*)$/s.exec(text)!;
  const end = markerAtEnd(core);
  if (end > 0) return core.slice(0, core.length - end) + trail;
  return text;
}

/**
 * A possible decimal comma (SPEC §8.2 step 3): the value is made up only of digits, commas, dots, a sign, brackets
 * and `%`, and either has both `.` and `,` with the last `,` after the last `.` (`1.234,56`), or its last `,` is
 * followed by only one or two digits (`1,5`, `12,50`, `(12,50)`).
 */
function isPossibleDecimalComma(text: string): boolean {
  if (!text.includes(',') || !/^[\d,.+\-()%]*$/.test(text) || !/\d/.test(text)) return false;
  const lastComma = text.lastIndexOf(',');
  if (text.includes('.') && lastComma > text.lastIndexOf('.')) return true;
  return /^\d{1,2}[)%+\-]*$/.test(text.slice(lastComma + 1));
}

const PLAIN_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

/** The result of reading a value as a number under SPEC §8.2. */
export type NumberReading =
  | { kind: 'number'; number: number }
  /** Blank, or a placeholder. */
  | { kind: 'blank' }
  /** Text that may use a decimal comma; it is non-numeric text and a `Possible decimal comma` data issue. */
  | { kind: 'decimal-comma' }
  /** Anything else that is not a number: other text, a date, a boolean or an Excel error value. */
  | { kind: 'not-number' };

/** Reads text as a number (SPEC §8.2), after the cleaning steps in their spec order. */
export function readNumberText(text: string): NumberReading {
  if (isBlankText(text) || isPlaceholder(text)) return { kind: 'blank' };
  // Step 1: non-breaking spaces and tabs become spaces, zero-width characters go, then every space is removed.
  let s = cleanText(text).replace(/ /g, '');
  if (s === '-') return { kind: 'number', number: 0 }; // a lone dash is 0
  s = removeCurrencyMarker(s); // step 2
  if (isPossibleDecimalComma(s)) return { kind: 'decimal-comma' }; // step 3
  s = s.replace(/,/g, '');
  let negative = false;
  const bracketed = /^\((.*)\)$/s.exec(s); // step 4: accounting brackets
  if (bracketed) {
    s = bracketed[1]!;
    negative = true;
  } else if (s.length > 1 && s.endsWith('-')) {
    s = s.slice(0, -1); // step 5: trailing minus
    negative = true;
  }
  let percent = false;
  if (s.endsWith('%')) {
    s = s.slice(0, -1); // step 6: trailing percent
    percent = true;
  }
  if (negative && /^[+-]/.test(s)) return { kind: 'not-number' };
  if (!PLAIN_NUMBER.test(s)) return { kind: 'not-number' }; // step 7: plain or scientific notation
  let n = Number(s);
  if (!Number.isFinite(n)) return { kind: 'not-number' };
  if (percent) n /= 100;
  if (negative) n = -n;
  return { kind: 'number', number: n === 0 ? 0 : n };
}

/**
 * Reads a value as a number (SPEC §8.2): number cells are numbers (a percentage cell uses its stored value), text is
 * read by `readNumberText`. Date cells, booleans and Excel error values (cells or error text) are not numbers.
 */
export function readNumber(value: Value): NumberReading {
  switch (value.type) {
    case 'blank':
      return { kind: 'blank' };
    case 'number':
      return { kind: 'number', number: value.number };
    case 'text':
      if (excelErrorOf(value)) return { kind: 'not-number' };
      return readNumberText(value.text);
    default:
      return { kind: 'not-number' };
  }
}

/** The number a value reads as, or null. */
export function numberOf(value: Value): number | null {
  const reading = readNumber(value);
  return reading.kind === 'number' ? reading.number : null;
}

/**
 * Rounds to 10 decimal places (SPEC §8.2), half away from zero. `toFixed` works on the exact stored double, so
 * large values such as 1,000,000 keep every digit (unlike multiplying by 10^10).
 */
export function round10(n: number): number {
  const rounded = Number(Math.abs(n).toFixed(10));
  return n < 0 && rounded !== 0 ? -rounded : rounded;
}
