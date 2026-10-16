import { describe, expect, it } from 'vitest';
import { applyFilters, cellPasses, conditionValues, filterColumn, filterValues, isComplete } from './filters';
import { FILTER_CONDITIONS, type FilterCondition, type RowFilter, type Value } from './types';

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
