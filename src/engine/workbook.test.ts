import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import type { SheetData } from '../../scripts/test-data/model';
import { writeXls } from '../../scripts/test-data/write-xls';
import { writeXlsx } from '../../scripts/test-data/write-xlsx';
import { EXCEL_ERROR_CODES, type Value } from './types';
import { csvSheetName, fileFormat, listSheets, readSheet, type Sheet } from './workbook';

const TEST_DATA = path.resolve(import.meta.dirname, '../../test-data');
const testFile = (name: string) => new Uint8Array(readFileSync(path.join(TEST_DATA, name)));

function read(name: string, bytes: Uint8Array, sheet: string): Sheet {
  const result = readSheet(name, bytes, sheet);
  if (!result.ok) throw new Error(`could not read ${name} ${sheet}: ${result.reason}`);
  return result.sheet;
}

const CELLS: SheetData = {
  name: 'Cells',
  rows: [
    ['Text', 'Number', 'Formatted', 'Percent', 'Scientific', 'Date', 'Date time', 'Boolean', 'Cached', 'Uncached', 'Spaces'],
    [
      'Barclays',
      { number: 1250000 },
      { number: 1250000, format: '#,##0.00' },
      { number: 0.05, format: '0%' },
      { number: 12300000000, format: '0.00E+00' },
      { date: '2027-03-15' },
      { date: '2027-03-15T14:30' },
      { boolean: true },
      { formula: 'B2*2', result: 2500000 },
      { formula: 'B2*0.5' },
      '   ',
    ],
  ],
};

describe('reading Excel cells (SPEC §3, §11)', () => {
  let sheet: Sheet;
  beforeAll(async () => {
    sheet = read('Cells.xlsx', await writeXlsx({ kind: 'xlsx', path: 'Cells.xlsx', sheets: [CELLS] }), 'Cells');
  });

  it('reads text exactly, including a cell holding only spaces', () => {
    expect(sheet.rows[1]![0]).toEqual({ type: 'text', text: 'Barclays' });
    expect(sheet.rows[1]![10]).toEqual({ type: 'text', text: '   ' });
  });

  it('reads numbers with their number format and displayed text', () => {
    expect(sheet.rows[1]![1]).toEqual({ type: 'number', number: 1250000, display: '1250000', format: 'General' });
    expect(sheet.rows[1]![2]).toEqual({ type: 'number', number: 1250000, display: '1,250,000.00', format: '#,##0.00' });
    expect(sheet.rows[1]![3]).toEqual({ type: 'number', number: 0.05, display: '5%', format: '0%' });
    expect(sheet.rows[1]![4]).toMatchObject({ type: 'number', number: 12300000000, display: '1.23E+10' });
  });

  it('reads date cells from their serial numbers, shown as dd/mm/yyyy', () => {
    expect(sheet.rows[1]![5]).toEqual({
      type: 'date',
      date: '2027-03-15',
      display: '15/03/2027',
      serial: 46461,
      format: 'dd/mm/yyyy',
    });
    expect(sheet.rows[1]![6]).toMatchObject({ type: 'date', date: '2027-03-15', time: '14:30', display: '15/03/2027 14:30' });
  });

  it('reads booleans', () => {
    expect(sheet.rows[1]![7]).toEqual({ type: 'boolean', boolean: true });
  });

  it('uses the cached value of a formula cell (IN-11)', () => {
    expect(sheet.rows[1]![8]).toMatchObject({ type: 'number', number: 2500000 });
  });

  it('reads a formula without a cached value as blank, marked, never as 0 (IN-12)', () => {
    expect(sheet.rows[1]![9]).toEqual({ type: 'blank', uncachedFormula: true });
  });

  it('squares the rows off to the sheet width', () => {
    expect(sheet.columnCount).toBe(11);
    for (const row of sheet.rows) expect(row).toHaveLength(11);
  });
});

describe('Excel error values (SPEC §8.4)', () => {
  it('reads every error code from an .xlsx file', async () => {
    const data: SheetData = { name: 'Errors', rows: [['Error'], ...EXCEL_ERROR_CODES.map((error) => [{ error }])] };
    const sheet = read('Errors.xlsx', await writeXlsx({ kind: 'xlsx', path: 'Errors.xlsx', sheets: [data] }), 'Errors');
    expect(sheet.rows.slice(1).map((row) => row[0])).toEqual(EXCEL_ERROR_CODES.map((error) => ({ type: 'error', error })));
  });

  it('reads the BIFF8 error codes from an .xls file', () => {
    const codes = ['#NULL!', '#DIV/0!', '#VALUE!', '#REF!', '#NAME?', '#NUM!', '#N/A'] as const;
    const data: SheetData = { name: 'Errors', rows: [['Error'], ...codes.map((error) => [{ error }])] };
    const sheet = read('Errors.xls', writeXls({ kind: 'xls', path: 'Errors.xls', sheets: [data] }), 'Errors');
    expect(sheet.rows.slice(1).map((row) => row[0])).toEqual(codes.map((error) => ({ type: 'error', error })));
  });
});

describe('merged ranges, hidden rows and the 1904 date system', () => {
  it('reads merged ranges without unmerging them yet (SPEC §5 is applied at preparation)', async () => {
    const data: SheetData = {
      name: 'Merged',
      rows: [['A', 'B'], ['x', 'Barclays'], ['y', null], ['z', null]],
      merges: ['B2:B4'],
    };
    const sheet = read('Merged.xlsx', await writeXlsx({ kind: 'xlsx', path: 'Merged.xlsx', sheets: [data] }), 'Merged');
    expect(sheet.merges).toEqual([{ s: { r: 1, c: 1 }, e: { r: 3, c: 1 } }]);
    expect(sheet.rows[2]![1]).toEqual({ type: 'blank' });
  });

  it('reads hidden and filtered rows (IN-13)', () => {
    const sheet = read('Comparison.xlsx', testFile('Comparison.xlsx'), 'IN-13');
    expect(sheet.hiddenRows).toEqual([3, 5]);
  });

  it('reads the 1904 flag and converts dates with it (IN-15)', () => {
    const sheet1904 = read('Dates 1904.xlsx', testFile('Dates 1904.xlsx'), 'IN-15');
    const sheet1900 = read('Comparison.xlsx', testFile('Comparison.xlsx'), 'IN-15');
    expect(sheet1904.date1904).toBe(true);
    expect(sheet1900.date1904).toBe(false);
    expect(sheet1904.rows[1]![1]).toMatchObject({ type: 'date', date: '2027-03-15', display: '15/03/2027', serial: 44999 });
    const dates = (sheet: Sheet) => sheet.rows.slice(1).map((row) => row.filter((v): v is Extract<Value, { type: 'date' }> => v.type === 'date').map((v) => v.date));
    expect(dates(sheet1904)).toEqual(dates(sheet1900));
  });

  it('keeps row 1 as row 1 when the used range starts lower down (IN-19)', () => {
    const sheet = read('Comparison.xlsx', testFile('Comparison.xlsx'), 'IN-19');
    expect(sheet.rows[0]!.every((v) => v.type === 'blank')).toBe(true);
    expect(sheet.rows[1]![0]).toEqual({ type: 'text', text: 'Trade ID' });
  });
});

describe('.xls files', () => {
  it('read the same original values as the .xlsx copy (IN-02)', () => {
    const xlsx = read('Comparison.xlsx', testFile('Comparison.xlsx'), 'Main');
    const xls = read('Comparison.xls', testFile('Comparison.xls'), 'Main');
    expect(xls.rows).toEqual(xlsx.rows);
  });
});

describe('listing sheets and unreadable files (SPEC §3)', () => {
  it('lists every sheet of a workbook, in order (IN-01)', async () => {
    const bytes = await writeXlsx({
      kind: 'xlsx',
      path: 'Book.xlsx',
      sheets: [
        { name: 'First', rows: [['A']] },
        { name: 'Second', rows: [['B']] },
        { name: 'Third', rows: [['C']] },
      ],
    });
    expect(listSheets('Book.xlsx', bytes)).toEqual({ ok: true, sheetNames: ['First', 'Second', 'Third'] });
    expect(read('Book.xlsx', bytes, 'Second').rows[0]![0]).toEqual({ type: 'text', text: 'B' });
  });

  it('lists a CSV file as one sheet named after the file', () => {
    expect(listSheets('Comparison.csv', testFile('Comparison.csv'))).toEqual({ ok: true, sheetNames: ['Comparison'] });
    expect(csvSheetName('UI-17 Comparison edited.csv')).toBe('UI-17 Comparison edited');
  });

  it('cannot read a password-protected workbook (IN-08)', () => {
    expect(listSheets('Protected.xlsx', testFile('Protected.xlsx'))).toEqual({ ok: false });
    expect(readSheet('Protected.xlsx', testFile('Protected.xlsx'), 'Main')).toEqual({ ok: false, reason: 'unreadable' });
  });

  it('cannot read a corrupt workbook (IN-09)', () => {
    expect(listSheets('Corrupt.xlsx', testFile('Corrupt.xlsx'))).toEqual({ ok: false });
    expect(readSheet('Corrupt.xlsx', testFile('Corrupt.xlsx'), 'Main')).toEqual({ ok: false, reason: 'unreadable' });
  });

  it('cannot read bytes that are not a workbook, even ones SheetJS would read as text', () => {
    expect(listSheets('._Comparison.xlsx', testFile('._Comparison.xlsx'))).toEqual({ ok: false });
    expect(listSheets('Text.xlsx', new TextEncoder().encode('Trade ID,Notional\nT1,5\n'))).toEqual({ ok: false });
    expect(listSheets('Empty.xls', new Uint8Array())).toEqual({ ok: false });
  });

  it('reports a sheet that no longer exists', () => {
    expect(readSheet('Reference.xlsx', testFile('Reference.xlsx'), 'Deleted')).toEqual({ ok: false, reason: 'sheet-missing' });
  });

  it('matches sheet names after Unicode NFC normalisation (SPEC §4.9)', async () => {
    const bytes = await writeXlsx({ kind: 'xlsx', path: 'Names.xlsx', sheets: [{ name: 'Société', rows: [['A']] }] });
    expect(read('Names.xlsx', bytes, 'Société').name).toBe('Société');
  });

  it('recognises supported file types by extension, in any case', () => {
    expect(['a.xlsx', 'a.XLSM', 'a.xls', 'a.Csv', 'a.txt', 'a.json', 'xlsx'].map(fileFormat)).toEqual([
      'excel',
      'excel',
      'excel',
      'csv',
      null,
      null,
      null,
    ]);
  });
});
