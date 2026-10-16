import { describe, expect, it } from 'vitest';
import { applyFilters, cellPasses, columnSuggestions, conditionValues, filterCheck, filterColumn, filterValues, hasFilters, isComplete } from './filters';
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
    expect(filterValues(filter('Equal to', ' a ', 'b'))).toEqual([' a ']);
    expect(filterValues(filter('Equal to', '  ', 'b'))).toEqual([]);
    expect(filterValues(filter('In list', 'a', '  ', 'b'))).toEqual(['a', 'b']);
    expect(filterValues(filter('Is null', 'a'))).toEqual([]);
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
    const none = { missingValues: [], conflictsWith: null, wildcardHint: false };
    expect(check.filters).toEqual([
      { incomplete: null, kept: 2, ...none },
      { incomplete: null, kept: 1, ...none, conflictsWith: { filter: 1, value: 'FX-LDN' } },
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

  it('reports a conflict only between complete Equal to filters on the same column whose values differ', () => {
    const effects = filterCheck(rf17, [
      { column: 'Desk', condition: 'Equal to', values: ['FX-LDN'] },
      { column: 'DESK', condition: 'Equal to', values: [' fx-ldn '] },
      { column: 'Type', condition: 'Equal to', values: ['Spot'] },
      { column: 'Desk', condition: 'Equal to', values: [] },
      { column: 'Desk', condition: 'In list', values: ['IR-LDN'] },
      { column: ' desk', condition: 'Equal to', values: ['IR-NYC'] },
    ]).filters.map((f) => f.conflictsWith);
    expect(effects).toEqual([null, null, null, null, null, { filter: 1, value: 'FX-LDN' }]);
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
