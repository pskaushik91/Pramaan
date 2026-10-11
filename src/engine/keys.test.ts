import { describe, expect, it } from 'vitest';
import {
  BLANK_DISPLAYED_KEY,
  compositeKey,
  displayedKey,
  escapeKeyPart,
  keyText,
  padKeyText,
  padLength,
} from './keys';
import { BLANK, type Value } from './types';

const text = (t: string): Value => ({ type: 'text', text: t });
const num = (number: number, display = String(number), format = 'General'): Value => ({ type: 'number', number, display, format });
const date = (iso: string, serial: number, time?: string): Value => {
  const [y, m, day] = iso.split('-');
  const display = `${day}/${m}/${y}${time ? ` ${time}` : ''}`;
  return time ? { type: 'date', date: iso, time, display, serial, format: 'dd/mm/yyyy hh:mm' } : { type: 'date', date: iso, display, serial, format: 'dd/mm/yyyy' };
};

describe('keyText: step 1, convert to text (SPEC §6.1)', () => {
  it('writes number cells in their shortest exact form, whole numbers without decimals', () => {
    expect(keyText(num(123, '123.00', '0.00'))).toBe('123');
    expect(keyText(num(1.5))).toBe('1.5');
    expect(keyText(num(12300000000, '1.23E+10', '0.00E+00'))).toBe('12300000000');
  });

  it('writes date cells and date-like text as dd/mm/yyyy, ignoring any time (KY-04)', () => {
    expect(keyText(date('2027-03-15', 46461))).toBe('15/03/2027');
    expect(keyText(date('2027-03-15', 46461.75, '18:00'))).toBe('15/03/2027');
    for (const t of ['15/03/2027', '15/3/2027', '2027-03-15', '15-Mar-2027', '15/03/2027 14:30', ' 2027-03-15T14:30:00 ']) {
      expect(keyText(text(t)), t).toBe('15/03/2027');
    }
  });

  it('keeps text that names a date that does not exist', () => {
    expect(keyText(text('31/02/2027'))).toBe('31/02/2027');
  });

  it('writes boolean cells as TRUE or FALSE', () => {
    expect(keyText({ type: 'boolean', boolean: true })).toBe('TRUE');
    expect(keyText({ type: 'boolean', boolean: false })).toBe('FALSE');
  });

  it('writes Excel errors as their code, whether error cells or text', () => {
    expect(keyText({ type: 'error', error: '#N/A' })).toBe('#N/A');
    expect(keyText(text(' #REF! '))).toBe('#REF!');
  });

  it('keeps other text as it is: numbers stored as text are not reformatted', () => {
    expect(keyText(text('123.00'))).toBe('123.00');
    expect(keyText(text('00123'))).toBe('00123');
    expect(keyText(text('T123'))).toBe('T123');
    expect(keyText(text('N/A'))).toBe('N/A');
  });

  it('gives blank values as empty text', () => {
    expect(keyText(BLANK)).toBe('');
    expect(keyText({ type: 'blank', uncachedFormula: true })).toBe('');
    expect(keyText(text('   '))).toBe('');
  });
});

describe('keyText: step 2, clean whitespace (SPEC §6.1, KY-05, KY-12)', () => {
  it('treats non-breaking spaces and tabs as spaces, removes zero-width characters and trims', () => {
    expect(keyText(text('T9801\u00A0'))).toBe('T9801');
    expect(keyText(text('T98\u200B02'))).toBe('T9802');
    expect(keyText(text('\u00A0T9803\u200B'))).toBe('T9803');
    expect(keyText(text('\tFX-LDN '))).toBe('FX-LDN');
    expect(keyText(text('T123\r\n'))).toBe('T123');
  });

  it('keeps placeholders in key columns as ordinary text (owner ruling, Phase 1 Q2)', () => {
    for (const placeholder of ['N/A', 'NULL', 'nil']) expect(keyText(text(placeholder))).toBe(placeholder);
  });

  it('keeps case: matching is case-insensitive later', () => {
    expect(keyText(text('t9204 '))).toBe('t9204');
  });
});

describe('padding: step 3 (SPEC §6.1)', () => {
  it('pads the example table to the longest value across both columns of the pair', () => {
    const comparison = ['24', '003', 'A7'];
    const reference = ['0A7', '12345'];
    const length = padLength(comparison, reference);
    expect(length).toBe(5);
    expect(['24', '003', 'A7', '0A7'].map((t) => padKeyText(t, length))).toEqual(['00024', '00003', '000A7', '000A7']);
  });

  it('pads when the longest value is on one side only (KY-01)', () => {
    const length = padLength(['24'], ['00024']);
    expect(padKeyText('24', length)).toBe(padKeyText('00024', length));
  });

  it('never pads blank values', () => {
    expect(padKeyText('', 5)).toBe('');
    expect(padLength(['', 'AB'], [''])).toBe(2);
  });

  it('counts a | as one character (KY-07)', () => {
    expect(padLength(['A|B'], ['C'])).toBe(3);
    expect(padKeyText('C', 3)).toBe('00C');
  });

  it('leaves values of the common length unchanged', () => {
    expect(padKeyText('12345', 5)).toBe('12345');
  });
});

describe('composite key (SPEC §6.2)', () => {
  it('joins parts with | in Key Pairs order', () => {
    expect(compositeKey(['00123', 'BOOKA'])).toBe('00123|booka');
    expect(compositeKey(['B', 'A'])).not.toBe(compositeKey(['A', 'B']));
  });

  it('matches case-insensitively', () => {
    expect(compositeKey(['T9202', 'FX-LDN'])).toBe(compositeKey(['t9202', 'fx-ldn']));
  });

  it('escapes | inside values so keys cannot collide (KY-07, Phase 0 Q4)', () => {
    expect(escapeKeyPart('A|B')).toBe('A\\|B');
    expect(compositeKey(['A|B', 'C'])).not.toBe(compositeKey(['A', 'B|C']));
    expect(compositeKey(['', 'AB|'])).not.toBe(compositeKey(['|AB', '']));
    expect(compositeKey(['|', ''])).not.toBe(compositeKey(['', '|']));
  });

  it('escapes the escape character too', () => {
    expect(escapeKeyPart('A\\')).toBe('A\\\\');
    expect(compositeKey(['A\\', 'B'])).not.toBe(compositeKey(['A', '\\B']));
    expect(compositeKey(['A\\|', 'B'])).not.toBe(compositeKey(['A\\', '|B']));
  });

  it('keeps blank and partly blank keys as keys', () => {
    expect(compositeKey([''])).toBe('');
    expect(compositeKey(['T123', ''])).toBe('t123|');
  });
});

describe('displayed key (SPEC §6.2, KY-13)', () => {
  it('joins the original values without padding or case changes', () => {
    const originals = [num(24), text('FX-ldn')];
    expect(displayedKey(originals, ['00024', 'FX-ldn'])).toBe('24|FX-ldn');
  });

  it('shows number cells as displayed and date cells as dd/mm/yyyy', () => {
    expect(displayedKey([num(12300000000, '1.23E+10'), date('2027-03-15', 46461.75, '18:00')], ['12300000000', '15/03/2027'])).toBe(
      '1.23E+10|15/03/2027',
    );
  });

  it('keeps original text exactly, including spaces and invisible characters (KY-05, KY-12)', () => {
    expect(displayedKey([text('T9202 '), text('FX-LDN')], ['T9202', 'FX-LDN'])).toBe('T9202 |FX-LDN');
    expect(displayedKey([text('T98\u200B02')], ['T9802'])).toBe('T98\u200B02');
  });

  it('shows a | inside a value as it is (KY-07)', () => {
    expect(displayedKey([text('A|B'), text('C')], ['A|B', '00C'])).toBe('A|B|C');
  });

  it('shows a key whose parts are all blank as (blank) (KY-08)', () => {
    expect(displayedKey([BLANK], [''])).toBe(BLANK_DISPLAYED_KEY);
    expect(displayedKey([text('  '), BLANK], ['', ''])).toBe('(blank)');
  });

  it('shows a partly blank key with an empty part (KY-10)', () => {
    expect(displayedKey([text('T123'), BLANK], ['T123', ''])).toBe('T123|');
  });

  it('shows booleans and errors as text', () => {
    expect(displayedKey([{ type: 'boolean', boolean: true }, { type: 'error', error: '#N/A' }], ['TRUE', '#N/A'])).toBe('TRUE|#N/A');
  });
});
