import { describe, expect, it } from 'vitest';
import { applyFilters, cellPasses, columnSuggestions, conditionValues, filterCheck, filterColumn, filterValues, hasFilters, isComplete, valueEquals } from './filters';
import { dataRows } from './sheet';
import { displayText } from './values';
import { sheet, type CellInput } from '../../tests/engine/sheets';
import { FILTER_CONDITIONS, type FilterCondition, type RowFilter, type Setup, type Value } from './types';

const text = (t: string): Value => ({ type: 'text', text: t });
const cells: Record<string, Value> = {
  blank: { type: 'blank' },
  uncached: { type: 'blank', uncachedFormula: true },
  spaces: text('   '),
  na: text('N/A'),
  nil: text('nil'),
  dash: text('-'),
  code: text('FX-LDN'),
  thousand: { type: 'number', number: 1000, display: '1,000.00', format: '#,##0.00' },
  percent: { type: 'number', number: 0.05, display: '5%', format: '0%' },
  date: { type: 'date', date: '2027-03-15', display: '15/03/2027', serial: 46461, format: 'dd/mm/yyyy' },
  dateText: text('15/03/2027'),
  yes: { type: 'boolean', boolean: true },
  error: { type: 'error', error: '#N/A' },
};
const names = Object.keys(cells);

function filter(condition: FilterCondition, ...values: string[]): RowFilter {
  return { column: 'Desk', condition, values };
}
/** The names of the cells that pass. */
function passing(f: RowFilter): string[] {
  return names.filter((n) => cellPasses(cells[n]!, f, false));
}

describe('conditions', () => {
  it('lists the ten names in order', () => {
    expect(FILTER_CONDITIONS).toEqual([
      'Equal to',
      'Not equal to',
      'Contains',
      'Does not contain',
      'In list',
      'Not in list',
      'Is null',
      'Is not null',
      'Is null or empty',
      'Is not null or empty',
    ]);
  });

  it('says how many values each takes', () => {
    expect(conditionValues('Equal to')).toBe('one');
    expect(conditionValues('Contains')).toBe('one');
    expect(conditionValues('In list')).toBe('list');
    expect(conditionValues('Not in list')).toBe('list');
    expect(conditionValues('Is null')).toBe('none');
    expect(conditionValues('Is not null or empty')).toBe('none');
  });
});

describe('Equal to', () => {
  it('equals under the comparison rules', () => {
    expect(passing(filter('Equal to', '1,000'))).toEqual(['thousand']);
    expect(passing(filter('Equal to', 'fx-ldn'))).toEqual(['code']);
    expect(passing(filter('Equal to', '2027-03-15'))).toEqual(['date', 'dateText']);
    expect(passing(filter('Equal to', '5%'))).toEqual(['percent']);
    expect(passing(filter('Equal to', 'TRUE'))).toEqual(['yes']);
    expect(passing(filter('Equal to', '#N/A'))).toEqual(['error']);
  });

  it('never passes a blank cell', () => {
    for (const v of ['x', '0', '-', 'N/A', 'NULL', 'nil']) {
      expect(cellPasses(cells.blank!, filter('Equal to', v), false)).toBe(false);
      expect(cellPasses(cells.uncached!, filter('Equal to', v), false)).toBe(false);
    }
  });
});

describe('Equal to a placeholder', () => {
  it('compares the typed placeholder as text', () => {
    expect(passing(filter('Equal to', 'N/A'))).toEqual(['na']);
    expect(cellPasses(text('n/a'), filter('Equal to', 'N/A'), false)).toBe(true);
    expect(cellPasses(text('nil'), filter('Equal to', 'N/A'), false)).toBe(false);
    expect(cellPasses(text('  NIL '), filter('Equal to', 'nil'), false)).toBe(true);
    expect(cellPasses(cells.spaces!, filter('Equal to', 'N/A'), false)).toBe(false);
  });

  it('Not equal to a placeholder keeps blank cells', () => {
    expect(cellPasses(cells.blank!, filter('Not equal to', 'N/A'), false)).toBe(true);
    expect(cellPasses(cells.na!, filter('Not equal to', 'N/A'), false)).toBe(false);
  });
});

describe('Equal to a long all-digit value (owner ruling 2026-10-16)', () => {
  const num = (number: number, display: string, format = 'General'): Value => ({ type: 'number', number, display, format });

  it('compares more than 15 digits and nothing else as text, typed or in a text cell', () => {
    expect(valueEquals(text('123456789012345678'), '123456789012345678', false)).toBe(true);
    expect(valueEquals(text(' 123456789012345678 '), '123456789012345678 ', false)).toBe(true);
    expect(valueEquals(text('123456789012345679'), '123456789012345678', false)).toBe(false);
    expect(valueEquals(text('000000000000001234'), '1234', false)).toBe(false);
    expect(valueEquals(text('1234'), '000000000000001234', false)).toBe(false);
    expect(valueEquals(num(123456789012345678, '1.23457E+17'), '123456789012345678', false)).toBe(false);
    expect(valueEquals(num(123456789012345678, '123456789012345678', '0'), '123456789012345678', false)).toBe(true);
  });

  it('keeps the rules of §8 at 15 digits or fewer', () => {
    expect(valueEquals(num(123456789012345, '123456789012345'), '123456789012345', false)).toBe(true);
    expect(valueEquals(num(123456789012345, '1.23457E+14'), '123456789012345', false)).toBe(true);
    expect(valueEquals(text('000000000001234'), '1234', false)).toBe(true);
    expect(valueEquals(num(123456789012345678, '1.23457E+17'), '1.23457E+17', false)).toBe(false);
  });

  it('In list keeps only the listed IDs, not their neighbours', () => {
    const ids = ['123456789012345677', '123456789012345678', '123456789012345679'];
    const rows = ids.map((id) => ({ cells: [text(id)], id }));
    const { kept } = applyFilters(rows, ['Trade ID'], [{ column: 'Trade ID', condition: 'In list', values: ['123456789012345678'] }], false);
    expect(kept.map((r) => r.id)).toEqual(['123456789012345678']);
  });
});

describe('Not equal to', () => {
  it('passes blank cells and everything else that is not equal', () => {
    const p = passing(filter('Not equal to', 'FX-LDN'));
    expect(p).toContain('blank');
    expect(p).toContain('spaces');
    expect(p).toContain('na');
    expect(p).not.toContain('code');
    expect(p).toHaveLength(names.length - 1);
  });
});

describe('Contains', () => {
  it('looks in the displayed text, ignoring case', () => {
    expect(passing(filter('Contains', 'ldn'))).toEqual(['code']);
    expect(passing(filter('Contains', '1,000'))).toEqual(['thousand']);
    expect(passing(filter('Contains', '1000'))).toEqual([]);
    expect(passing(filter('Contains', '5%'))).toEqual(['percent']);
    expect(passing(filter('Contains', '%LDN'))).toEqual([]);
  });

  it('Does not contain passes blank and is the negation', () => {
    const p = passing(filter('Does not contain', 'ldn'));
    expect(p).toContain('blank');
    expect(p).not.toContain('code');
    expect(p).toHaveLength(names.length - 1);
  });
});

describe('In list and Not in list', () => {
  it('In list equals any value', () => {
    expect(passing(filter('In list', 'EQ', 'fx-ldn'))).toEqual(['code']);
  });

  it('Not in list negates it on every cell', () => {
    const inList = passing(filter('In list', 'EQ', 'fx-ldn', '1000', '2027-03-15'));
    const notIn = passing(filter('Not in list', 'EQ', 'fx-ldn', '1000', '2027-03-15'));
    expect(inList).toEqual(['thousand', 'date', 'dateText', 'code'].sort((a, b) => names.indexOf(a) - names.indexOf(b)));
    expect([...inList, ...notIn].sort()).toEqual([...names].sort());
  });

  it('ignores blank list values', () => {
    expect(cellPasses(cells.blank!, filter('In list', ' ', 'x'), false)).toBe(false);
  });
});

describe('Is null and Is null or empty', () => {
  it('Is null passes only empty cells', () => {
    expect(passing(filter('Is null'))).toEqual(['blank', 'uncached']);
    expect(passing(filter('Is not null'))).toEqual(names.filter((n) => n !== 'blank' && n !== 'uncached'));
  });

  it('Is null or empty passes blanks, spaces and placeholders', () => {
    expect(passing(filter('Is null or empty'))).toEqual(['blank', 'uncached', 'spaces', 'na', 'nil']);
    expect(passing(filter('Is not null or empty'))).toEqual(
      names.filter((n) => !['blank', 'uncached', 'spaces', 'na', 'nil'].includes(n)),
    );
    expect(cellPasses(cells.dash!, filter('Is null or empty'), false)).toBe(false);
    expect(cellPasses(cells.error!, filter('Is null or empty'), false)).toBe(false);
  });
});

describe('filterValues, filterColumn and isComplete', () => {
  const headers = ['Desk', 'Notional', 'desk '];

  it('keeps the values that count', () => {
    expect(filterValues(filter('Equal to', ' a ', 'b'))).toEqual(['a']);
    expect(filterValues(filter('Equal to', '  ', 'b'))).toEqual([]);
    expect(filterValues(filter('In list', 'a', '  ', 'b'))).toEqual(['a', 'b']);
    expect(filterValues(filter('Is null', 'a'))).toEqual([]);
    expect(filterValues(filter('Contains', ' a ', 'b'))).toEqual([' a ']);
  });

  it('splits Equal to, Not equal to, In list and Not in list values on semicolons only (owner ruling F31d)', () => {
    expect(filterValues(filter('Equal to', 'Barclays; Deutsche Bank'))).toEqual(['Barclays', 'Deutsche Bank']);
    expect(filterValues(filter('Not equal to', 'Barclays;Citi ;'))).toEqual(['Barclays', 'Citi']);
    expect(filterValues(filter('In list', 'HSBC; Citi', 'x', ' ; '))).toEqual(['HSBC', 'Citi', 'x']);
    expect(filterValues(filter('Not in list', 'HSBC;;Citi'))).toEqual(['HSBC', 'Citi']);
    // Commas never split.
    expect(filterValues(filter('Equal to', '1,250.00'))).toEqual(['1,250.00']);
    expect(filterValues(filter('Equal to', 'Smith, John; 1,250.00'))).toEqual(['Smith, John', '1,250.00']);
    expect(filterValues(filter('In list', 'Smith, John'))).toEqual(['Smith, John']);
    // Only the first stored value of a one-value condition counts, before splitting.
    expect(filterValues(filter('Equal to', 'a; b', 'c'))).toEqual(['a', 'b']);
    // Contains and Does not contain take the semicolon as it is.
    expect(filterValues(filter('Contains', 'a; b'))).toEqual(['a; b']);
    expect(filterValues(filter('Does not contain', ';'))).toEqual([';']);
  });

  it('counts a value once, ignoring case after cleaning (ruling M11)', () => {
    expect(filterValues(filter('Equal to', 'Lloyds; Lloyds'))).toEqual(['Lloyds']);
    expect(filterValues(filter('In list', 'FX-LDN', ' fx-ldn ', 'IR-LDN; FX-LDN'))).toEqual(['FX-LDN', 'IR-LDN']);
    expect(filterValues(filter('Not in list', 'N/A', 'n/a', 'nil'))).toEqual(['N/A', 'nil']);
    expect(filterValues(filter('Contains', 'a; a'))).toEqual(['a; a']);
  });

  it('finds a single matching column only', () => {
    expect(filterColumn(headers, { column: 'Notional', condition: 'Is null', values: [] })).toBe(1);
    expect(filterColumn(headers, { column: 'Desk', condition: 'Is null', values: [] })).toBeNull();
    expect(filterColumn(headers, { column: 'Missing', condition: 'Is null', values: [] })).toBeNull();
    expect(filterColumn(headers, { column: null, condition: 'Is null', values: [] })).toBeNull();
    expect(filterColumn(headers, { column: '  ', condition: 'Is null', values: [] })).toBeNull();
  });

  it('is complete with a column and the values it needs', () => {
    expect(isComplete(headers, { column: 'Notional', condition: 'Is null', values: [] })).toBe(true);
    expect(isComplete(headers, { column: 'Notional', condition: 'Equal to', values: ['  '] })).toBe(false);
    expect(isComplete(headers, { column: 'Notional', condition: 'In list', values: ['x'] })).toBe(true);
    expect(isComplete(headers, { column: null, condition: 'Is null', values: [] })).toBe(false);
    expect(isComplete(headers, { column: 'Notional', condition: 'Equal to', values: [' ; ;'] })).toBe(false);
    expect(isComplete(headers, { column: 'Notional', condition: 'Not in list', values: [';', ' '] })).toBe(false);
    expect(isComplete(headers, { column: 'Notional', condition: 'Contains', values: [';'] })).toBe(true);
  });
});

describe('several values separated by semicolons (owner ruling F31d)', () => {
  it('Equal to keeps a cell equal to any part, Not equal to one equal to none', () => {
    expect(passing(filter('Equal to', 'fx-ldn; 1,000'))).toEqual(['code', 'thousand']);
    expect(passing(filter('Not equal to', 'fx-ldn; 1,000'))).toEqual(names.filter((n) => n !== 'code' && n !== 'thousand'));
    expect(passing(filter('In list', 'fx-ldn; 1,000', '5%'))).toEqual(['code', 'thousand', 'percent']);
    expect(passing(filter('Not in list', 'fx-ldn; 1,000', '5%'))).toEqual(names.filter((n) => !['code', 'thousand', 'percent'].includes(n)));
  });

  it('a comma stays inside a value', () => {
    expect(cellPasses(text('Smith, John'), filter('Equal to', 'Smith, John'), false)).toBe(true);
    expect(cellPasses(text('Smith'), filter('Equal to', 'Smith, John'), false)).toBe(false);
    expect(passing(filter('Equal to', '1,000.00'))).toEqual(['thousand']);
  });

  it('Contains and Does not contain look for the semicolon itself', () => {
    expect(cellPasses(text('a;b'), filter('Contains', 'a;b'), false)).toBe(true);
    expect(cellPasses(text('a'), filter('Contains', 'a;b'), false)).toBe(false);
    expect(cellPasses(text('b'), filter('Contains', 'a;b'), false)).toBe(false);
    expect(cellPasses(text('a;b'), filter('Does not contain', ';'), false)).toBe(false);
    expect(cellPasses(text('a'), filter('Does not contain', ';'), false)).toBe(true);
  });
});

describe('applyFilters', () => {
  const headers = ['Desk', 'Notional', 'Desk2', 'Dup', 'dup'];
  const row = (desk: string, notional: number | null) => ({
    cells: [
      text(desk),
      notional === null ? ({ type: 'blank' } as Value) : ({ type: 'number', number: notional, display: String(notional), format: 'General' } as Value),
      text('x'),
      text('d'),
      text('d'),
    ],
    id: `${desk}-${notional}`,
  });
  const rows = [row('FX', 1), row('EQ', 2), row('FX', null), row('FX', 3)];

  it('ands complete filters', () => {
    const { kept, removed } = applyFilters(
      rows,
      headers,
      [
        { column: 'Desk', condition: 'Equal to', values: ['fx'] },
        { column: 'Notional', condition: 'Is not null', values: [] },
      ],
      false,
    );
    expect(kept.map((r) => r.id)).toEqual(['FX-1', 'FX-3']);
    expect(removed.map((r) => r.id)).toEqual(['EQ-2', 'FX-null']);
  });

  // Owner ruling F31c: filters on one column combine like a pivot field's ticked items.
  const ids = (filters: RowFilter[]) => applyFilters(rows, headers, filters, false).kept.map((r) => r.id);

  it('keeps a row that passes any keep filter of a column', () => {
    expect(
      ids([
        { column: 'Desk', condition: 'Equal to', values: ['FX'] },
        { column: 'Desk', condition: 'Equal to', values: ['EQ'] },
      ]),
    ).toEqual(['FX-1', 'EQ-2', 'FX-null', 'FX-3']);
    expect(
      ids([
        { column: 'Notional', condition: 'Equal to', values: ['1'] },
        { column: 'Notional', condition: 'In list', values: ['3'] },
      ]),
    ).toEqual(['FX-1', 'FX-3']);
  });

  it('removes a row that fails any exclude filter of a column, also when it passes a keep filter', () => {
    expect(
      ids([
        { column: 'Notional', condition: 'In list', values: ['1', '2', '3'] },
        { column: 'Notional', condition: 'Not equal to', values: ['2'] },
      ]),
    ).toEqual(['FX-1', 'FX-3']);
    expect(
      ids([
        { column: 'Notional', condition: 'Not equal to', values: ['1'] },
        { column: 'Notional', condition: 'Not in list', values: ['3'] },
        { column: 'Notional', condition: 'Is not null', values: [] },
      ]),
    ).toEqual(['EQ-2']);
    // Contains is a keep filter, Does not contain an exclude filter.
    expect(
      ids([
        { column: 'Desk', condition: 'Contains', values: ['f'] },
        { column: 'Desk', condition: 'Contains', values: ['q'] },
        { column: 'Desk', condition: 'Does not contain', values: ['e'] },
      ]),
    ).toEqual(['FX-1', 'FX-null', 'FX-3']);
  });

  it('takes Is null and Is null or empty as keep filters, their NOT forms as exclude filters', () => {
    expect(
      ids([
        { column: 'Notional', condition: 'Is null', values: [] },
        { column: 'Notional', condition: 'Equal to', values: ['2'] },
      ]),
    ).toEqual(['EQ-2', 'FX-null']);
    expect(
      ids([
        { column: 'Notional', condition: 'Is null or empty', values: [] },
        { column: 'Notional', condition: 'Equal to', values: ['3'] },
        { column: 'Notional', condition: 'Is not null or empty', values: [] },
      ]),
    ).toEqual(['FX-3']);
  });

  it('ands the columns, matched by the header matching rule', () => {
    expect(
      ids([
        { column: 'Desk', condition: 'Equal to', values: ['EQ'] },
        { column: 'Notional', condition: 'Equal to', values: ['3'] },
        { column: ' desk ', condition: 'Equal to', values: ['FX'] },
        { column: 'NOTIONAL', condition: 'Equal to', values: ['2'] },
      ]),
    ).toEqual(['EQ-2', 'FX-3']);
    // A keep filter on another column still has to pass.
    expect(
      ids([
        { column: 'Desk', condition: 'Not equal to', values: ['EQ'] },
        { column: 'Notional', condition: 'Is not null', values: [] },
      ]),
    ).toEqual(['FX-1', 'FX-3']);
  });

  it('ignores incomplete filters and filters on an ambiguous column', () => {
    const { kept, removed } = applyFilters(
      rows,
      headers,
      [
        { column: null, condition: 'Is null', values: [] },
        { column: 'Desk', condition: 'Equal to', values: ['  '] },
        { column: 'Dup', condition: 'Equal to', values: ['zzz'] },
        { column: 'Missing', condition: 'Is null', values: [] },
      ],
      false,
    );
    expect(kept).toHaveLength(4);
    expect(removed).toEqual([]);
  });
});

describe('the indexed equality agrees with valueEquals cell by cell (SPEC §4.2a)', () => {
  const num = (number: number, display = String(number), format = 'General'): Value => ({ type: 'number', number, display, format });
  const date = (iso: string, serial: number, display: string): Value => ({ type: 'date', date: iso, display, serial, format: 'dd/mm/yyyy' });
  const column: Value[] = [
    // Numbers, rounded displays and numbers that equal only after rounding to 10 decimal places.
    num(1000, '1,000.00', '#,##0.00'),
    num(1),
    num(1.00000000001),
    num(1.0000000001),
    num(0.1 + 0.2),
    num(0.3),
    num(1e-11),
    num(0),
    num(-0),
    num(-5),
    num(45000.99999999999),
    num(45001),
    num(46461), // 15/03/2027 in the 1900 system
    num(44999), // 15/03/2027 in the 1904 system
    num(46461.75, '46461.75'),
    num(1234.5678, '1,234.57', '#,##0.00'),
    num(1.25, '1 1/4', '# ?/?'),
    num(0.5208333333333334, '12:30', 'hh:mm'),
    num(0.05, '5%', '0%'),
    num(123456789012345680),
    // Long all-digit values: more than 15 digits compare as text (owner ruling 2026-10-16).
    num(123456789012345678, '1.23457E+17'),
    num(123456789012345678, '123456789012345678', '0'),
    num(1234567890123456, '1.23457E+15'),
    num(123456789012345),
    text('123456789012345678'),
    text(' 123456789012345678 '),
    text('123456789012345679'),
    text('000000000000001234'),
    text('123456789012345'),
    text('000000000001234'),
    // Numeric text.
    text('1000'),
    text('$1,000'),
    text('(500)'),
    text('500-'),
    text('5%'),
    text('1,5'),
    text('1e3'),
    text(' 12 '),
    text('-'),
    // Dates and date-like text.
    date('2027-03-15', 46461, '15/03/2027'),
    date('2027-03-15', 46461.5, '15/03/2027 12:00'),
    date('2027-03-16', 46462, '16-Mar-27'),
    text('15/03/2027'),
    text('2027-03-15'),
    text('15-Mar-2027'),
    text('15/03/2027 25:00'),
    text('31/02/2027'),
    // Text: case, spaces and line breaks.
    text('FX-LDN'),
    text('fx-ldn '),
    text('Fx-Ldn'),
    text('a  b'),
    text('\nline'),
    text('NA'),
    text('TRUE'),
    text('false'),
    // Booleans and errors.
    { type: 'boolean', boolean: true },
    { type: 'boolean', boolean: false },
    { type: 'error', error: '#N/A' },
    { type: 'error', error: '#DIV/0!' },
    text('#N/A'),
    text(' #REF! '),
    // Placeholders and blanks.
    text('N/A'),
    text('n/a '),
    text('NULL'),
    text('nil'),
    text('NIL'),
    { type: 'blank' },
    { type: 'blank', uncachedFormula: true },
    text('   '),
  ];
  const typed = [
    ...new Set([
      ...column.map((cell) => displayText(cell)).filter((v) => v.trim() !== ''),
      ...['1', '1.0', '1.00000000001', '0.30000000000000004', '0.3', '0', '-0', '1e-11', '45001', '45000.99999999999'],
      ...['46461', '44999', '46461.9', '16/03/2027', '1,000', '$1,000.00', '0.05', '1234.5678', '-5', '(5)'],
      ...['true', 'TRUE', 'False', '#n/a', 'n/a', 'Nil ', 'null', 'x', '  FX-LDN ', 'line', 'a b', '123456789012345680'],
      ...['1234', '123456789012345', '123456789012345678', '123456789012345679', '000000000000001234', '1.23457E+17'],
      ...['1.2345678901234568E+17', '1234567890123456', '1.234567890123456E+15', '1e17'],
    ]),
  ];
  const headers = ['V'];
  const rows = column.map((cell, i) => ({ cells: [cell], i }));
  const kept = (condition: FilterCondition, values: string[], date1904: boolean) =>
    applyFilters(rows, headers, [{ column: 'V', condition, values }], date1904).kept.map((row) => row.i);
  const oracle = (pass: (cell: Value) => boolean) => rows.filter((row) => pass(row.cells[0]!)).map((row) => row.i);

  it.each([false, true])('for each typed value alone, Equal to and Not equal to (1904 system: %s)', (date1904) => {
    for (const value of typed) {
      const equal = oracle((cell) => valueEquals(cell, value, date1904));
      expect(kept('Equal to', [value], date1904), `Equal to ${value}`).toEqual(equal);
      expect(kept('Not equal to', [value], date1904), `Not equal to ${value}`).toEqual(rows.map((r) => r.i).filter((i) => !equal.includes(i)));
    }
  });

  it.each([false, true])('for In list and Not in list over lists of typed values (1904 system: %s)', (date1904) => {
    const lists = [typed, typed.slice(0, 20), typed.slice(20, 45), typed.filter((_, i) => i % 3 === 0)];
    for (const list of lists) {
      const any = oracle((cell) => list.some((v) => valueEquals(cell, v, date1904)));
      expect(kept('In list', list, date1904)).toEqual(any);
      expect(kept('Not in list', list, date1904)).toEqual(rows.map((r) => r.i).filter((i) => !any.includes(i)));
    }
  });

  it.each([false, true])('for values separated by semicolons, as for the same values in a list (1904 system: %s)', (date1904) => {
    const lists = [typed.slice(0, 7), typed.slice(30, 41), typed.filter((v, i) => i % 5 === 0 && !v.includes(';'))];
    for (const list of lists) {
      const any = oracle((cell) => list.some((v) => valueEquals(cell, v, date1904)));
      const joined = list.join('; ');
      expect(kept('Equal to', [joined], date1904), joined).toEqual(any);
      expect(kept('Not equal to', [joined], date1904), joined).toEqual(rows.map((r) => r.i).filter((i) => !any.includes(i)));
      expect(kept('In list', [joined, list[0]!], date1904), joined).toEqual(any);
    }
  });

  it.each([false, true])("gives filterCheck's counts and missing values (1904 system: %s)", (date1904) => {
    const data = sheet('S', [['V'], ...column.map((cell) => [cell])], { date1904 });
    const { rows: dataRowList } = dataRows(data);
    for (const value of typed) {
      const effect = filterCheck(data, [{ column: 'V', condition: 'In list', values: [value, 'zz-none'] }]).filters[0]!;
      const equal = dataRowList.filter((row) => valueEquals(row.cells[0]!, value, date1904)).length;
      expect(effect.kept, value).toBe(equal);
      expect(effect.missingValues, value).toEqual(equal === 0 ? [value, 'zz-none'] : ['zz-none']);
    }
  });
});

describe('filterCheck (design §7.1, §7.2)', () => {
  // RF-17's Comparison sheet.
  const rf17 = sheet('RF-17', [
    ['Trade ID', 'Desk', 'Type', 'Notional'],
    ['T1701', 'FX-LDN', 'Spot', 1],
    ['T1702', 'IR-LDN', 'Spot', 2],
    [null, null, null, null],
    ['T1703', 'FX-LDN', 'Fwd', 3],
    ['T1704', 'IR-NYC', 'Spot', 4],
  ]);
  const rf17Filters: RowFilter[] = [
    { column: 'Desk', condition: 'Equal to', values: ['FX-LDN'] },
    { column: 'Desk', condition: 'Equal to', values: ['IR-LDN'] },
    { column: 'Desk', condition: 'Is not null', values: [] },
    { column: 'Desk', condition: 'Contains', values: ['%LDN'] },
    { column: 'Type', condition: 'Equal to', values: ['Swap'] },
    { column: null, condition: 'Equal to', values: [] },
    { column: 'Type', condition: 'Equal to', values: [] },
  ];

  it("gives each filter's own effect and the side's total (RF-17)", () => {
    const check = filterCheck(rf17, rf17Filters);
    expect(check.rows).toBe(4);
    expect(check.kept).toBe(0);
    const none = { missingValues: [], wildcardHint: false };
    expect(check.filters).toEqual([
      { incomplete: null, kept: 2, ...none },
      { incomplete: null, kept: 1, ...none },
      { incomplete: null, kept: 4, ...none },
      { incomplete: null, kept: 0, ...none, wildcardHint: true },
      { incomplete: null, kept: 0, ...none, missingValues: ['Swap'] },
      { incomplete: 'column', kept: 0, ...none },
      { incomplete: 'value', kept: 0, ...none },
    ]);
  });

  it('counts all complete filters together for the total', () => {
    expect(filterCheck(rf17, [rf17Filters[0]!, rf17Filters[2]!, rf17Filters[5]!])).toMatchObject({ rows: 4, kept: 2 });
    expect(filterCheck(rf17, [])).toEqual({ rows: 4, kept: 4, filters: [] });
  });

  it('names the list values that equal no cell, using equality (§4.3)', () => {
    const check = filterCheck(rf17, [
      { column: 'Desk', condition: 'In list', values: ['fx-ldn', 'EQ-TKY', ' ', 'CR-HKG'] },
      { column: 'desk ', condition: 'Not in list', values: ['IR-NYC', 'CR-HKG'] },
      { column: 'Desk', condition: 'Not equal to', values: ['FX-LDNN'] },
      { column: 'Desk', condition: 'Contains', values: ['ZZ'] },
    ]);
    expect(check.filters.map((f) => [f.kept, f.missingValues])).toEqual([
      [2, ['EQ-TKY', 'CR-HKG']],
      [3, ['CR-HKG']],
      [4, ['FX-LDNN']],
      [0, []],
    ]);
  });

  it('finds numbers, dates and placeholders as equal cells', () => {
    // The empty cell comes before the N/A cell, so equality must not rest on one cell for every blank-like value.
    const data = sheet('S', [
      ['Ref', 'Other'],
      [{ type: 'number', number: 1000, display: '1,000', format: '#,##0' }, 1],
      [{ type: 'date', date: '2027-03-15', display: '15/03/2027', serial: 46461, format: 'dd/mm/yyyy' }, 1],
      [null, 1],
      ['N/A', 1],
      ['x', 1],
    ]);
    const check = filterCheck(data, [
      { column: 'Ref', condition: 'In list', values: ['1000', '2027-03-15', 'n/a', 'NULL', 'X'] },
      { column: 'Ref', condition: 'Equal to', values: ['N/A'] },
      { column: 'Ref', condition: 'Not equal to', values: ['nil'] },
    ]);
    expect(check.filters.map((f) => [f.kept, f.missingValues])).toEqual([
      [4, ['NULL']],
      [1, []],
      [5, ['nil']],
    ]);
  });

  it('combines the filters of one column pivot-style for the total, and counts each filter on its own (F31c)', () => {
    const check = filterCheck(rf17, [
      { column: 'Desk', condition: 'Equal to', values: ['FX-LDN'] },
      { column: ' desk', condition: 'Equal to', values: ['IR-LDN'] },
      { column: 'Type', condition: 'Equal to', values: ['Spot'] },
    ]);
    expect(check.filters.map((f) => f.kept)).toEqual([2, 1, 3]);
    // Desk FX-LDN or IR-LDN (T1701, T1702, T1703), and Type Spot (T1701, T1702, T1704).
    expect(check.kept).toBe(2);
    // RF-17's complete filters together: the Desk group keeps T1701 to T1703, but Type Equal to Swap keeps no row.
    expect(filterCheck(rf17, rf17Filters.slice(0, 4)).kept).toBe(3);
  });

  it('names the parts of a semicolon-separated value that equal no cell (F31d)', () => {
    const check = filterCheck(rf17, [
      { column: 'Desk', condition: 'Equal to', values: ['FX-LDN; Lloyds'] },
      { column: 'Desk', condition: 'Not equal to', values: ['ir-ldn;IR-NYC'] },
      { column: 'Desk', condition: 'Not in list', values: ['ZZ; YY', 'IR-NYC'] },
      { column: 'Desk', condition: 'Contains', values: ['FX;'] },
    ]);
    expect(check.filters.map((f) => [f.kept, f.missingValues])).toEqual([
      [2, ['Lloyds']],
      [2, []],
      [3, ['ZZ', 'YY']],
      [0, []],
    ]);
  });

  it('gives the wildcard hint only to Contains and Does not contain that keep no row', () => {
    const hints = filterCheck(rf17, [
      { column: 'Desk', condition: 'Contains', values: ['LDN*'] },
      { column: 'Desk', condition: 'Contains', values: ['_LDN'] },
      { column: 'Desk', condition: 'Contains', values: ['-LDN?'] },
      { column: 'Desk', condition: 'Contains', values: ['%'] },
      { column: 'Desk', condition: 'Contains', values: ['-'] },
      { column: 'Desk', condition: 'Does not contain', values: ['-%'] },
      { column: 'Desk', condition: 'Equal to', values: ['%X'] },
    ]).filters.map((f) => f.wildcardHint);
    expect(hints).toEqual([true, true, true, true, false, false, false]);
  });

  it('marks a filter on an ambiguous or unknown column as missing its column', () => {
    const dup = sheet('S', [['Desk', 'desk'], ['a', 'b']]);
    expect(filterCheck(dup, [{ column: 'Desk', condition: 'Is null', values: [] }, { column: 'Gone', condition: 'Is null', values: [] }]).filters.map((f) => f.incomplete)).toEqual([
      'column',
      'column',
    ]);
  });
});

describe('columnSuggestions (design §8.3)', () => {
  const num0 = (number: number, display: string, format = 'General'): Value => ({ type: 'number', number, display, format });

  it('lists distinct values by count, then text, under the text of their first row, without empty cells', () => {
    const data = sheet('S', [
      ['Desk', 'Other'],
      ['fx-ldn', 1],
      ['IR-LDN', 1],
      ['FX-LDN', 1],
      [null, 1],
      ['   ', 1],
      ['N/A', 1],
      ['b', 1],
      ['A', 1],
      ['ir-ldn ', 1],
      ['FX-LDN', 1],
      ['n/a ', 1],
      ['NIL', 1],
    ]);
    // Placeholders are offered as written (R4), each spelling of N/A once, apart from nil (R3).
    expect(columnSuggestions(data, ' desk')).toEqual([
      { value: 'fx-ldn', rows: 3 },
      { value: 'IR-LDN', rows: 2 },
      { value: 'N/A', rows: 2 },
      { value: 'A', rows: 1 },
      { value: 'b', rows: 1 },
      { value: 'NIL', rows: 1 },
    ]);
    expect(columnSuggestions(data, 'Gone')).toEqual([]);
  });

  it('groups values equal under the comparison rules, shown as the file shows them', () => {
    const data = sheet('S', [
      ['Amount'],
      [{ type: 'number', number: 1000, display: '1,000.00', format: '#,##0.00' }],
      ['1000'],
      [{ type: 'number', number: 5, display: '5', format: 'General' }],
    ]);
    expect(columnSuggestions(data, 'Amount')).toEqual([
      { value: '1,000.00', rows: 2 },
      { value: '5', rows: 1 },
    ]);
  });

  it('offers a number whose displayed text would not equal it as its exact value, and merges equal texts (ruling R16)', () => {
    const num = (number: number, display: string, format = 'General'): Value => ({ type: 'number', number, display, format });
    const data = sheet('S', [
      ['Amount'],
      [num(1234.5678, '1,234.57', '#,##0.00')],
      [num(1234.5711, '1,234.57', '#,##0.00')],
      [num(1.25, '1 1/4', '# ?/?')],
      [num(0.5208333333333334, '12:30', 'hh:mm')],
      [num(1, '1')],
      [num(1.00000000001, '1')],
      [num(1.5, '1.50', '0.00')],
      [{ type: 'date', date: '2027-03-16', display: '16-Mar-27', serial: 46462, format: 'dd-mmm-yy' }],
      [{ type: 'date', date: '2027-03-15', display: '15/03/2027', serial: 46461, format: 'dd/mm/yyyy' }],
      [{ type: 'date', date: '1900-02-29', display: '29/02/1900', serial: 60, format: 'dd/mm/yyyy' }],
    ]);
    const list = columnSuggestions(data, 'Amount');
    expect(list).toEqual([
      { value: '1', rows: 2 },
      { value: '0.5208333333333334', rows: 1 },
      { value: '1.25', rows: 1 },
      { value: '1.50', rows: 1 },
      { value: '1234.5678', rows: 1 },
      { value: '1234.5711', rows: 1 },
      { value: '15/03/2027', rows: 1 },
      { value: '16/03/2027', rows: 1 },
      { value: '60', rows: 1 },
    ]);
    for (const { value, rows } of list) {
      expect(filterCheck(data, [{ column: 'Amount', condition: 'Equal to', values: [value] }]).filters[0]!.kept, value).toBe(rows);
    }
  });

  it('lists numbers equal under the comparison rules once, under the first row, with their rows added (owner ruling 2026-10-16)', () => {
    const num = (number: number, display: string, format = 'General'): Value => ({ type: 'number', number, display, format });
    const data = sheet('S', [
      ['Amount'],
      [num(1, '1.00', '0.00')],
      [num(1.00000000001, '1.00000000001')],
      ['1'],
      [num(1.00000000002, '1.0', '0.0')],
      [num(2, '2')],
    ]);
    const list = columnSuggestions(data, 'Amount');
    expect(list).toEqual([
      { value: '1.00', rows: 4 },
      { value: '2', rows: 1 },
    ]);
    for (const { value, rows } of list) {
      expect(filterCheck(data, [{ column: 'Amount', condition: 'Equal to', values: [value] }]).filters[0]!.kept, value).toBe(rows);
    }
  });

  it.each([
    ['a long number shown in scientific notation, then as its digits', [num0(1234567890123456, '1.23457E+15'), num0(1234567890123456, '1234567890123456', '0')], '1.234567890123456E+15'],
    ['a long number shown as its digits, then in scientific notation', [num0(1234567890123456, '1234567890123456', '0'), num0(1234567890123456, '1.23457E+15')], '1.234567890123456E+15'],
    ['numeric text, then the number shown with long zero padding', ['1234', num0(1234, '0000000000000001234', '0000000000000000000')], '1234'],
    ['an 18-digit number shown in scientific notation, then as digits', [num0(123456789012345678, '1.23457E+17'), num0(123456789012345678, '123456789012345680', '0')], '1.2345678901234568E+17'],
    ['numeric text with a decimal point, then the number shown as digits', ['1234567890123456.0', num0(1234567890123456, '1234567890123456', '0')], '1234567890123456.0'],
  ] as const)('lists equal numbers once whatever their display: %s', (_, column, value) => {
    const data = sheet('S', [['ID'], ...column.map((cell) => [cell])]);
    const list = columnSuggestions(data, 'ID');
    expect(list).toEqual([{ value, rows: 2 }]);
    for (const { value: v, rows } of list) {
      expect(filterCheck(data, [{ column: 'ID', condition: 'Equal to', values: [v] }]).filters[0]!.kept, v).toBe(rows);
    }
  });

  it('does not merge numbers with dates', () => {
    const data = sheet('S', [
      ['Amount'],
      [{ type: 'number', number: 1, display: '1.00', format: '0.00' }],
      [{ type: 'date', date: '1900-01-01', display: '01/01/1900', serial: 1, format: 'dd/mm/yyyy' }],
      [{ type: 'number', number: 1.00000000001, display: '1.00000000001', format: 'General' }],
    ]);
    expect(columnSuggestions(data, 'Amount')).toEqual([
      { value: '1.00', rows: 2 },
      { value: '01/01/1900', rows: 1 },
    ]);
  });

  it('offers a long all-digit text as itself, in its own class, and a long number shown otherwise in an exact form that keeps it', () => {
    const num = (number: number, display: string, format = 'General'): Value => ({ type: 'number', number, display, format });
    const data = sheet('S', [
      ['ID'],
      ['123456789012345678'],
      ['123456789012345679'],
      [' 123456789012345678'],
      ['000000000000001234'],
      ['1234'],
      [num(123456789012345678, '1.23457E+17')],
      [num(1234567890123456, '1.23457E+15')],
    ]);
    const list = columnSuggestions(data, 'ID');
    expect(list).toEqual([
      { value: '123456789012345678', rows: 2 },
      { value: '000000000000001234', rows: 1 },
      { value: '1.2345678901234568E+17', rows: 1 },
      { value: '1.234567890123456E+15', rows: 1 },
      { value: '1234', rows: 1 },
      { value: '123456789012345679', rows: 1 },
    ]);
    for (const { value, rows } of list) {
      expect(filterCheck(data, [{ column: 'ID', condition: 'Equal to', values: [value] }]).filters[0]!.kept, value).toBe(rows);
    }
  });

  it('lists at most 200', () => {
    const rows: CellInput[][] = Array.from({ length: 250 }, (_, i) => [`V${String(i).padStart(3, '0')}`]);
    const list = columnSuggestions(sheet('S', [['Code'], ...rows]), 'Code');
    expect(list).toHaveLength(200);
    expect(list[0]).toEqual({ value: 'V000', rows: 1 });
  });
});

describe('hasFilters', () => {
  const side = { file: 'F', sheet: 'S', aggregation: 'None', duplicateHandling: 'Exclude' } as const;
  const setupWith = (comparison: RowFilter[], reference: RowFilter[]): Setup => ({
    comparison: { ...side, filters: comparison },
    reference: { ...side, filters: reference },
    keyPairs: [],
    comparePairs: [],
    threshold: 0,
    ignoreSign: false,
  });

  it('is true when either side has a filter, complete or not', () => {
    expect(hasFilters(setupWith([], []))).toBe(false);
    expect(hasFilters(setupWith([], [{ column: null, condition: 'Equal to', values: [] }]))).toBe(true);
    expect(hasFilters(setupWith([{ column: 'A', condition: 'Is null', values: [] }], []))).toBe(true);
  });
});
