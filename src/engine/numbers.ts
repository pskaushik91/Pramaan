/** Numbers as text, for keys (SPEC §6.1 step 1) and the Long numeric ID check (SPEC §6.8). */

/**
 * A number cell as key text: whole numbers have no decimal part (123, never 123.0) and other numbers use their
 * shortest exact form (1.5), always written out in plain decimal digits, never in scientific notation.
 */
export function numberToKeyText(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  if (Number.isInteger(n)) return BigInt(n).toString(); // exact digits of the stored double; -0 becomes "0"
  const shortest = String(n);
  const exponent = /^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(shortest);
  if (!exponent) return shortest;
  // Only small non-integers reach here (|n| < 1e-6): numbers of 1e21 and more are whole.
  const [, sign, lead, rest = '', power] = exponent;
  const digits = lead! + rest;
  const shift = Number(power);
  return `${sign}0.${'0'.repeat(-shift - 1)}${digits}`;
}

/** The number of digits in the integer part of a number, as stored. */
export function integerDigitCount(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return BigInt(Math.trunc(Math.abs(n))).toString().length;
}

/** True when a displayed number is in scientific notation, such as `1.23E+10`. */
export function isScientificDisplay(display: string): boolean {
  return /\d[Ee][+-]?\d/.test(display);
}
