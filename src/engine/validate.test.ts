import { describe, expect, it } from 'vitest';
import { startRun } from './run';
import { validateSetup } from './validate';
import { sheet, type CellInput } from '../../tests/engine/sheets';
import type { ComparePair, KeyPair, Setup, ValidationFailure } from './types';
import type { Sheet } from './workbook';

const COMPARISON = sheet('Trades', [
  ['Trade ID', 'Book', 'Notional', 'Counterparty', 'Trade Date'],
  ['T1', 'FX', 100, 'Barclays', { type: 'date', date: '2027-03-15', display: '15/03/2027', serial: 46461, format: 'dd/mm/yyyy' }],
]);
const REFERENCE = sheet('Ledger', [
  ['Trade Ref', 'Book', 'Notional Amt', 'Counterparty', 'Trade Date'],
  ['T1', 'FX', 100, 'Barclays', '15/03/2027'],
]);

function setup(overrides: Partial<Setup> = {}): Setup {
  return {
    comparison: { file: 'Comparison.xlsx', sheet: 'Trades', aggregation: 'None', duplicateHandling: 'Exclude', filters: [] },
    reference: { file: 'Reference.xlsx', sheet: 'Ledger', aggregation: 'None', duplicateHandling: 'Exclude', filters: [] },
    keyPairs: [{ comparison: 'Trade ID', reference: 'Trade Ref' }],
    comparePairs: [
      { comparison: 'Notional', reference: 'Notional Amt', function: null },
      { comparison: 'Counterparty', reference: 'Counterparty', function: null },
    ],
    threshold: 0,
    ignoreSign: false,
    ...overrides,
  };
}

function validate(s: Setup, sheets: { comparison: Sheet | null; reference: Sheet | null } = { comparison: COMPARISON, reference: REFERENCE }) {
  return validateSetup(s, sheets);
}

/** Expects exactly one failure and checks that its message names the table, the row and what is wrong. */
function only(failures: ValidationFailure[], expected: Omit<ValidationFailure, 'message'>, mentions: string[]) {
  const withoutMessage = (failure: ValidationFailure) => Object.fromEntries(Object.entries(failure).filter(([field]) => field !== 'message'));
  expect(failures.map(withoutMessage)).toEqual([expected]);
  const message = failures[0]!.message;
  for (const text of [expected.table, ...(expected.row ? [`row ${expected.row}`] : []), ...mentions]) {
    expect(message, `"${message}" mentions "${text}"`).toContain(text);
  }
}

const key = (comparison: string | null, reference: string | null): KeyPair => ({ comparison, reference });
const compare = (comparison: string | null, reference: string | null, fn: ComparePair['function'] = null): ComparePair => ({
  comparison,
  reference,
  function: fn,
});

describe('a valid Setup', () => {
  it('has no failures; headers are matched with the header matching rule (SPEC §4.2)', () => {
    expect(validate(setup())).toEqual([]);
    expect(validate(setup({ keyPairs: [key(' trade id ', 'TRADE REF')] }))).toEqual([]);
  });
});

describe('pairing tables (SPEC §4.8)', () => {
  it('pair-missing-header: a Key Pair without a Comparison header (UI-08)', () => {
    only(validate(setup({ keyPairs: [key('Trade ID', 'Trade Ref'), key(null, 'Book')] })), { problem: 'pair-missing-header', table: 'Key Pairs', row: 2 }, [
      'Comparison header',
    ]);
  });

  it('pair-missing-header: a Compare Pair without a Reference header, or with a blank one', () => {
    only(
      validate(setup({ comparePairs: [compare('Notional', 'Notional Amt'), compare('Counterparty', null)] })),
      { problem: 'pair-missing-header', table: 'Compare Pairs', row: 2 },
      ['Reference header'],
    );
    only(validate(setup({ comparePairs: [compare('Notional', '  ')] })), { problem: 'pair-missing-header', table: 'Compare Pairs', row: 1 }, [
      'Reference header',
    ]);
  });

  it('pair-missing-header: a pair with neither header gives one failure per side', () => {
    const failures = validate(setup({ comparePairs: [compare('Notional', 'Notional Amt'), compare(null, null)] }));
    expect(failures.map((f) => [f.problem, f.table, f.row])).toEqual([
      ['pair-missing-header', 'Compare Pairs', 2],
      ['pair-missing-header', 'Compare Pairs', 2],
    ]);
    expect(failures.map((f) => f.message).join(' ')).toMatch(/Comparison header.*Reference header/);
  });

  it('header-not-found: a header that is not in row 1 of its sheet, on either side and in either table (UI-18)', () => {
    only(
      validate(setup({ comparePairs: [compare('Notional', 'Notional Amount')] })),
      { problem: 'header-not-found', table: 'Compare Pairs', row: 1, header: 'Notional Amount' },
      ['Notional Amount', 'Reference sheet Ledger', 'not in row 1'],
    );
    only(
      validate(setup({ keyPairs: [key('Trade Number', 'Trade Ref')] })),
      { problem: 'header-not-found', table: 'Key Pairs', row: 1, header: 'Trade Number' },
      ['Trade Number', 'Comparison sheet Trades', 'not in row 1'],
    );
  });

  it('header-ambiguous: a selected header that appears more than once in row 1 (IN-21)', () => {
    const repeated = sheet('Ledger', [['Trade Ref', 'Notional Amt', 'Counterparty', 'notional amt '], ['T1', 1, 'A', 2]]);
    only(
      validate(setup(), { comparison: COMPARISON, reference: repeated }),
      { problem: 'header-ambiguous', table: 'Compare Pairs', row: 1, header: 'Notional Amt' },
      ['Notional Amt', 'Reference sheet Ledger', 'more than once', 'ambiguous'],
    );
    const keyRepeated = sheet('Trades', [['Trade ID', 'Trade ID', 'Notional', 'Counterparty'], ['T1', 'T1', 1, 'A']]);
    only(
      validate(setup(), { comparison: keyRepeated, reference: REFERENCE }),
      { problem: 'header-ambiguous', table: 'Key Pairs', row: 1, header: 'Trade ID' },
      ['Trade ID', 'Comparison sheet Trades', 'more than once'],
    );
  });

  it('no-key-pair and no-compare-pair: each table needs at least one pair; no row is named (UI-08, R3)', () => {
    only(validate(setup({ keyPairs: [] })), { problem: 'no-key-pair', table: 'Key Pairs' }, ['at least one Key Pair']);
    only(validate(setup({ comparePairs: [] })), { problem: 'no-compare-pair', table: 'Compare Pairs' }, ['at least one Compare Pair']);
  });

  it('header-repeated-in-table: reported once per header and side, on the row that uses it again (UI-08, R18)', () => {
    only(
      validate(setup({ keyPairs: [key('Trade ID', 'Trade Ref'), key('Book', 'Book'), key('trade id', 'Trade Date')] })),
      { problem: 'header-repeated-in-table', table: 'Key Pairs', row: 3, header: 'trade id' },
      ['Comparison header trade id', 'already used in Key Pairs row 1'],
    );
    only(
      validate(
        setup({
          comparePairs: [compare('Notional', 'Notional Amt'), compare('Counterparty', 'Notional Amt'), compare('Trade Date', 'Notional Amt')],
        }),
      ),
      { problem: 'header-repeated-in-table', table: 'Compare Pairs', row: 2, header: 'Notional Amt' },
      ['Reference header Notional Amt', 'already used in Compare Pairs row 1'],
    );
  });

  it('header-in-both-tables: reported once, on the Compare Pairs row, naming Key Pairs (UI-08, R18)', () => {
    only(
      validate(setup({ keyPairs: [key('Trade ID', 'Trade Ref'), key('Book', 'Book')], comparePairs: [compare('Notional', 'Notional Amt'), compare('Counterparty', 'Book')] })),
      { problem: 'header-in-both-tables', table: 'Compare Pairs', row: 2, header: 'Book' },
      ['Reference header Book', 'Key Pairs row 2', 'both a key column and a compare column'],
    );
    only(
      validate(setup({ comparePairs: [compare('Notional', 'Notional Amt'), compare('Trade ID', 'Counterparty')] })),
      { problem: 'header-in-both-tables', table: 'Compare Pairs', row: 2, header: 'Trade ID' },
      ['Comparison header Trade ID', 'Key Pairs row 1'],
    );
  });

  it('reports every failure at once (UI-08)', () => {
    const failures = validate(
      setup({
        keyPairs: [key('Trade ID', 'Trade Ref'), key('Book', 'Book'), key(null, 'Counterparty'), key('Trade ID', 'Trade Date')],
        comparePairs: [compare('Notional', 'Notional Amt'), compare('Counterparty', 'Book')],
        threshold: -1,
      }),
    );
    expect(failures.map((f) => [f.problem, f.table, f.row])).toEqual([
      ['pair-missing-header', 'Key Pairs', 3],
      ['header-repeated-in-table', 'Key Pairs', 4],
      ['header-in-both-tables', 'Compare Pairs', 2],
      ['threshold-invalid', 'Settings', undefined],
    ]);
  });
});

describe('settings (SPEC §4.8)', () => {
  it('threshold-invalid: Threshold must be a number of 0 or more (UI-08, R20)', () => {
    for (const threshold of [-1, -0.0001, Number.NaN, Number.POSITIVE_INFINITY]) {
      only(validate(setup({ threshold })), { problem: 'threshold-invalid', table: 'Settings' }, ['Threshold', 'a number of 0 or more']);
    }
    expect(validate(setup({ threshold: 0 }))).toEqual([]);
    expect(validate(setup({ threshold: 0.5 }))).toEqual([]);
  });
});

describe('aggregation (SPEC §4.8)', () => {
  const aggregated = (side: 'comparison' | 'reference', comparePairs: ComparePair[]) => {
    const base = setup({ comparePairs });
    return { ...base, [side]: { ...base[side], aggregation: 'Aggregate by key' as const } };
  };

  it('aggregation-function-missing: every Compare Pair needs a function once a side is aggregated (UI-08)', () => {
    only(
      validate(aggregated('reference', [compare('Notional', 'Notional Amt', 'Sum'), compare('Counterparty', 'Counterparty')])),
      { problem: 'aggregation-function-missing', table: 'Compare Pairs', row: 2, header: 'Counterparty' },
      ['Counterparty', 'aggregation function'],
    );
  });

  it('is not checked when no side is aggregated', () => {
    expect(validate(setup({ comparePairs: [compare('Counterparty', 'Counterparty', 'Sum')] }))).toEqual([]);
  });

  it('aggregation-needs-numbers: Sum, Min, Max and Avg on a column with no numbers, naming the column and the function (AG-12)', () => {
    for (const fn of ['Sum', 'Min', 'Max', 'Avg'] as const) {
      only(
        validate(aggregated('comparison', [compare('Notional', 'Notional Amt', 'Sum'), compare('Counterparty', 'Counterparty', fn)])),
        { problem: 'aggregation-needs-numbers', table: 'Compare Pairs', row: 2, header: 'Counterparty' },
        [fn, 'Comparison column Counterparty', 'needs numbers'],
      );
    }
  });

  it('aggregation-needs-numbers: a date column has no numbers, on either aggregated side', () => {
    only(
      validate(aggregated('comparison', [compare('Trade Date', 'Trade Date', 'Max')])),
      { problem: 'aggregation-needs-numbers', table: 'Compare Pairs', row: 1, header: 'Trade Date' },
      ['Max', 'Trade Date'],
    );
    only(
      validate(aggregated('reference', [compare('Trade Date', 'Trade Date', 'Min')])),
      { problem: 'aggregation-needs-numbers', table: 'Compare Pairs', row: 1, header: 'Trade Date' },
      ['Min', 'Reference column Trade Date'],
    );
  });

  it('checks only aggregated sides, and Count needs no numbers (AG-02)', () => {
    expect(validate(aggregated('comparison', [compare('Counterparty', 'Notional Amt', 'Count'), compare('Notional', 'Counterparty', 'Count')]))).toEqual([]);
    // The Reference column Counterparty has no numbers, but the Reference side is not aggregated.
    expect(validate(aggregated('comparison', [compare('Notional', 'Counterparty', 'Sum')]))).toEqual([]);
  });

  it('one numeric value is enough: numbers stored as text, a lone dash, alongside text, placeholders and errors (AG-10, AG-11)', () => {
    const rows = (values: CellInput[]) => sheet('Trades', [['Trade ID', 'Notional', 'Counterparty'], ...values.map((v, i) => [`T${i}`, v, 'A'])]);
    const s = aggregated('comparison', [compare('Notional', 'Notional Amt', 'Sum')]);
    s.keyPairs = [key('Trade ID', 'Trade Ref')];
    for (const values of [['TBC', '(1,250.00)'], ['N/A', '-'], ['#N/A', '5%'], ['TBC', { type: 'number', number: 3, display: '3', format: 'General' } as CellInput]]) {
      expect(validate(s, { comparison: rows(values), reference: REFERENCE }), JSON.stringify(values)).toEqual([]);
    }
    for (const values of [['TBC', '500 CR'], ['N/A', '#N/A'], ['1,5', ''], []]) {
      expect(validate(s, { comparison: rows(values), reference: REFERENCE }).map((f) => f.problem), JSON.stringify(values)).toEqual([
        'aggregation-needs-numbers',
      ]);
    }
  });
});

describe('files and sheets (SPEC §4.8)', () => {
  const book = (s: Sheet) => {
    // A minimal CSV holding the sheet's text, so startRun reads real bytes.
    const csv = s.rows.map((row) => row.map((cell) => (cell.type === 'text' ? cell.text : cell.type === 'number' ? cell.display : '')).join(',')).join('\n');
    return new TextEncoder().encode(csv);
  };
  const files = {
    comparison: { name: 'Trades.csv', bytes: book(COMPARISON) },
    reference: { name: 'Ledger.csv', bytes: book(REFERENCE) },
  };
  const csvSetup = (overrides: Partial<Setup> = {}) =>
    setup({
      comparison: { file: 'Trades.csv', sheet: 'Trades', aggregation: 'None', duplicateHandling: 'Exclude', filters: [] },
      reference: { file: 'Ledger.csv', sheet: 'Ledger', aggregation: 'None', duplicateHandling: 'Exclude', filters: [] },
      ...overrides,
    });

  it('runs when the files and the Setup are valid', () => {
    const result = startRun(csvSetup(), files);
    expect(result.ok).toBe(true);
  });

  it('file-unreadable and sheet-missing name the side and the file or sheet, and hide that side’s header failures (UI-08, R2)', () => {
    const result = startRun(csvSetup({ comparePairs: [compare('Notional', 'Nope'), compare('Nope', 'Counterparty')] }), {
      comparison: { name: 'Trades.csv', bytes: null },
      reference: { name: 'Ledger.csv', bytes: files.reference.bytes },
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.failures.map((f) => [f.problem, f.table, f.row])).toEqual([
      ['file-unreadable', 'Comparison sheet', undefined],
      ['header-not-found', 'Compare Pairs', 1], // the Reference side is still checked
    ]);
    expect(result.failures[0]!.message).toContain('Comparison file Trades.csv');

    const missing = startRun(csvSetup({ reference: { file: 'Ledger.csv', sheet: 'Gone', aggregation: 'None', duplicateHandling: 'Exclude', filters: [] } }), files);
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.failures.map((f) => [f.problem, f.table])).toEqual([['sheet-missing', 'Reference sheet']]);
      expect(missing.failures[0]!.message).toContain('Reference sheet Gone');
    }
  });

  it('sheet-missing when the setup screen has no file or sheet chosen for a side (UI-18, UI-22)', () => {
    const result = startRun(csvSetup({ reference: { file: '', sheet: '', aggregation: 'None', duplicateHandling: 'Exclude', filters: [] } }), {
      ...files,
      reference: { name: '', bytes: null },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failures.map((f) => [f.problem, f.table, f.row])).toEqual([['sheet-missing', 'Reference sheet', undefined]]);
      expect(result.failures[0]!.message).toBe('Reference sheet: choose a Reference file and sheet.');
    }
    const noSheet = startRun(csvSetup({ comparison: { file: 'Trades.csv', sheet: '', aggregation: 'None', duplicateHandling: 'Exclude', filters: [] } }), files);
    expect(noSheet.ok).toBe(false);
    if (!noSheet.ok) expect(noSheet.failures.map((f) => f.message)).toEqual(['Comparison sheet: choose a Comparison sheet.']);
  });

  it('row1-empty: a header row failure is reported for its sheet, with no row number (IN-19, R3)', () => {
    const result = startRun(csvSetup(), { ...files, reference: { name: 'Ledger.csv', bytes: new TextEncoder().encode('\nT1,FX,100,Barclays') } });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failures.map((f) => [f.problem, f.table, f.row])).toEqual([['row1-empty', 'Reference sheet', undefined]]);
      expect(result.failures[0]!.message).toBe('Row 1 of Ledger is empty. Row 1 must hold the column headers.');
    }
  });

  it('reports file, pairing and settings failures together, files first', () => {
    const result = startRun(csvSetup({ keyPairs: [], threshold: -1 }), { ...files, comparison: { name: 'Trades.csv', bytes: null } });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failures.map((f) => f.problem)).toEqual(['file-unreadable', 'no-key-pair', 'threshold-invalid']);
  });
});

describe('row filters (F31, SPEC §4.8)', () => {
  // RF-13: Comparison has Desk twice; the pairs use Trade ID and Notional.
  const rf13Comparison = sheet('RF-13', [['Trade ID', 'Desk', 'Desk', 'Notional'], ['T1301', 'FX-LDN', 'FX-LDN', 1]]);
  const rf13Reference = sheet('RF-13', [['Trade ID', 'Desk', 'Notional'], ['T1301', 'FX-LDN', 1]]);
  const rf13: Setup = {
    comparison: {
      file: 'Comparison.xlsx',
      sheet: 'RF-13',
      aggregation: 'None',
      duplicateHandling: 'Exclude',
      filters: [
        { column: null, condition: 'Equal to', values: ['x'] },
        { column: 'Region', condition: 'Equal to', values: ['x'] },
        { column: 'Desk', condition: 'Equal to', values: ['FX-LDN'] },
      ],
    },
    reference: {
      file: 'Reference.xlsx',
      sheet: 'RF-13',
      aggregation: 'None',
      duplicateHandling: 'Exclude',
      filters: [
        { column: 'Desk', condition: 'Equal to', values: [] },
        { column: 'Desk', condition: 'Not equal to', values: [' ; ;'] },
      ],
    },
    keyPairs: [key('Trade ID', 'Trade ID')],
    comparePairs: [compare('Notional', 'Notional')],
    threshold: 0,
    ignoreSign: false,
  };

  it('reports one failure per filter, naming the side, the filter and the problem (RF-13)', () => {
    expect(validateSetup(rf13, { comparison: rf13Comparison, reference: rf13Reference })).toEqual([
      { problem: 'filter-missing-column', table: 'Row filters', row: 1, side: 'Comparison', message: 'Row filters, Comparison filter 1: choose a column.' },
      {
        problem: 'header-not-found',
        table: 'Row filters',
        row: 2,
        side: 'Comparison',
        header: 'Region',
        message: 'Row filters, Comparison filter 2: the column Region is not in row 1 of RF-13.',
      },
      {
        problem: 'header-ambiguous',
        table: 'Row filters',
        row: 3,
        side: 'Comparison',
        header: 'Desk',
        message: 'Row filters, Comparison filter 3: the column Desk appears more than once in row 1 of RF-13.',
      },
      { problem: 'filter-missing-value', table: 'Row filters', row: 1, side: 'Reference', message: 'Row filters, Reference filter 1: enter a value for Equal to.' },
      { problem: 'filter-missing-value', table: 'Row filters', row: 2, side: 'Reference', message: 'Row filters, Reference filter 2: enter a value for Not equal to.' },
    ]);
  });

  it('reports the column before the value, once per filter', () => {
    const s = setup({
      comparison: { ...setup().comparison, filters: [{ column: '  ', condition: 'Equal to', values: [] }, { column: 'Gone', condition: 'Not equal to', values: ['  '] }] },
    });
    expect(validate(s).map((f) => [f.problem, f.row])).toEqual([
      ['filter-missing-column', 1],
      ['header-not-found', 2],
    ]);
  });

  it('accepts a filter on a Key Pair or Compare Pair column, and the null conditions without values', () => {
    const s = setup({
      comparison: {
        ...setup().comparison,
        filters: [
          { column: 'trade id', condition: 'Not equal to', values: ['T0001'] },
          { column: 'Notional', condition: 'Is not null', values: [] },
        ],
      },
      reference: { ...setup().reference, filters: [{ column: 'Trade Ref', condition: 'Equal to', values: ['  ; T1'] }] },
    });
    expect(validate(s)).toEqual([]);
  });

  it('skips a side whose sheet could not be read', () => {
    expect(validateSetup(rf13, { comparison: null, reference: rf13Reference }).map((f) => [f.side, f.row])).toEqual([
      ['Reference', 1],
      ['Reference', 2],
    ]);
  });
});
