import { describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import * as XLSX from 'xlsx';
import type { FileSpec, SheetData } from '../../scripts/test-data/model';
import { excelSerial } from '../../scripts/test-data/excel-serial';
import { writeXlsx } from '../../scripts/test-data/write-xlsx';
import { writeXls } from '../../scripts/test-data/write-xls';

const probe: SheetData = {
  name: 'Probe',
  rows: [
    ['Text', 'Number', 'Percent', 'Date', 'DateTime', 'Bool', 'Error', 'FormulaR', 'FormulaN'],
    [
      'hello',
      { number: 1250, format: '#,##0.00' },
      { number: 0.05, format: '0%' },
      { date: '2027-03-15' },
      { date: '2027-03-15T14:30' },
      { boolean: true },
      { error: '#N/A' },
      { formula: '1+2', result: 3 },
      { formula: 'A2&"x"' },
    ],
    ['merged', { number: 100 }, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null, null],
    ['tail', { number: 7 }, null, null, null, null, null, { formula: 'A2', result: 'hello' }, { formula: 'TRUE', result: true }],
  ],
  merges: ['B3:B5'],
  hiddenRows: [4],
  autoFilter: 'A1:I6',
};

const xlsxSpec: Extract<FileSpec, { kind: 'xlsx' }> = { kind: 'xlsx', path: 'p.xlsx', sheets: [probe] };
// formulas are not required in .xls: use the probe without its formula cells
const probeNoFormulas: SheetData = {
  ...probe,
  rows: probe.rows.map((row) => row.map((cell) => (cell !== null && typeof cell === 'object' && 'formula' in cell ? null : cell))),
};
// .xls output keeps neither hidden rows nor an auto-filter (writeXls refuses them), so drop them too
const { hiddenRows: _hiddenRows, autoFilter: _autoFilter, ...probeXlsBase } = probeNoFormulas;
void _hiddenRows;
void _autoFilter;
const xlsSpec: Extract<FileSpec, { kind: 'xls' }> = { kind: 'xls', path: 'p.xls', sheets: [probeXlsBase] };

const readOpts = { cellFormula: true, cellNF: true, cellStyles: true, cellDates: false } as const;

describe('writeXlsx', () => {
  it('round-trips every cell type and sheet feature through SheetJS', async () => {
    const bytes = await writeXlsx(xlsxSpec);
    const wb = XLSX.read(bytes, { type: 'array', ...readOpts });
    expect(wb.SheetNames).toEqual(['Probe']);
    const ws = wb.Sheets['Probe']!;

    expect(ws['A2']).toMatchObject({ t: 's', v: 'hello' });
    expect(ws['B2']).toMatchObject({ t: 'n', v: 1250, w: '1,250.00' });
    expect(ws['C2']).toMatchObject({ t: 'n', v: 0.05, w: '5%' });
    expect(ws['D2']).toMatchObject({ t: 'n', v: excelSerial('2027-03-15', false), w: '15/03/2027' });
    expect(ws['E2']).toMatchObject({ t: 'n', w: '15/03/2027 14:30' });
    expect(ws['E2']!.v as number).toBeCloseTo(excelSerial('2027-03-15T14:30', false), 9);
    expect(ws['F2']).toMatchObject({ t: 'b', v: true });
    expect(ws['G2']).toMatchObject({ t: 'e', w: '#N/A' });
    expect(ws['H2']).toMatchObject({ v: 3, f: '1+2' });
    // a formula without a cached value: f present, SheetJS reports a stub (t 'z'), and no <v> is stored
    expect(ws['I2']).toMatchObject({ t: 'z', f: 'A2&"x"' });
    const sheetXml = strFromU8(unzipSync(bytes)['xl/worksheets/sheet1.xml']!);
    expect(sheetXml).toMatch(/<c r="I2"[^>]*><f>[^<]*<\/f><\/c>/);
    expect(ws['H6']).toMatchObject({ t: 's', v: 'hello', f: 'A2' });
    expect(ws['I6']).toMatchObject({ t: 'b', v: true, f: 'TRUE' });

    expect(ws['!merges']!.map((r) => XLSX.utils.encode_range(r))).toEqual(['B3:B5']);
    expect(ws['B3']).toMatchObject({ t: 'n', v: 100 }); // the merge master keeps its value
    expect(ws['!rows']![3]!.hidden).toBe(true);
    expect(ws['!rows']![2]?.hidden).toBeFalsy();
    expect(ws['!autofilter']!.ref).toBe('A1:I6');
    expect(wb.Props!.CreatedDate!.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(wb.Props!.ModifiedDate!.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(wb.Props!.Author).toBe('Pramaan test-data generator');
  });

  it('honours the 1904 flag', async () => {
    const spec: typeof xlsxSpec = { ...xlsxSpec, date1904: true };
    const wb = XLSX.read(await writeXlsx(spec), { type: 'array', ...readOpts });
    expect(wb.Workbook?.WBProps?.date1904).toBe(true);
    const ws = wb.Sheets['Probe']!;
    expect(ws['D2']!.v).toBe(excelSerial('2027-03-15', true));
    expect(ws['D2']!.w).toBe('15/03/2027');
  });

  it('defaults to the 1900 system', async () => {
    const wb = XLSX.read(await writeXlsx(xlsxSpec), { type: 'array', ...readOpts });
    expect(wb.Workbook?.WBProps?.date1904).toBeFalsy();
  });

  it('is byte-identical across runs', async () => {
    const a = await writeXlsx(xlsxSpec);
    const b = await writeXlsx(xlsxSpec);
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
  });
});

describe('writeXls', () => {
  it('round-trips text, number, date, boolean, error and merge', () => {
    const wb = XLSX.read(writeXls(xlsSpec), { type: 'array', ...readOpts });
    expect(wb.SheetNames).toEqual(['Probe']);
    const ws = wb.Sheets['Probe']!;
    expect(ws['A2']).toMatchObject({ t: 's', v: 'hello' });
    expect(ws['B2']).toMatchObject({ t: 'n', v: 1250, w: '1,250.00' });
    expect(ws['C2']).toMatchObject({ t: 'n', v: 0.05, w: '5%' });
    expect(ws['D2']).toMatchObject({ t: 'n', v: excelSerial('2027-03-15', false), w: '15/03/2027' });
    expect(ws['E2']).toMatchObject({ t: 'n', w: '15/03/2027 14:30' });
    expect(ws['F2']).toMatchObject({ t: 'b', v: true });
    expect(ws['G2']).toMatchObject({ t: 'e', w: '#N/A' });
    expect(ws['!merges']!.map((r) => XLSX.utils.encode_range(r))).toEqual(['B3:B5']);
    expect(ws['B3']).toMatchObject({ t: 'n', v: 100 }); // the merge master keeps its value
  });

  it('refuses hiddenRows and autoFilter, which BIFF8 output would silently drop', () => {
    expect(() => writeXls({ kind: 'xls', path: 'h.xls', sheets: [{ ...probeXlsBase, hiddenRows: [2] }] })).toThrow(/hiddenRows/);
    expect(() => writeXls({ kind: 'xls', path: 'a.xls', sheets: [{ ...probeXlsBase, autoFilter: 'A1:I6' }] })).toThrow(/autoFilter/);
  });

  it('is byte-identical across runs', () => {
    const a = writeXls(xlsSpec);
    const b = writeXls(xlsSpec);
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
  });
});
