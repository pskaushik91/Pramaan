/**
 * Reading an export workbook back with ExcelJS (SPEC §12 Phase 5), for the Node tests and the end-to-end tests: each
 * cell's type, value and number format, its display text, and its fill.
 */
import ExcelJS from 'exceljs';
import * as XLSX from 'xlsx';

export async function openWorkbook(bytes: Uint8Array): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(bytes.slice().buffer);
  return workbook;
}

/** A cell as written: its type, value and number format (`General` when it has none). */
export type CellShape =
  | { type: 'empty' }
  | { type: 'text'; text: string }
  | { type: 'number'; number: number; numFmt: string }
  | { type: 'date'; date: string; time?: string; numFmt: string }
  | { type: 'boolean'; boolean: boolean }
  | { type: 'other'; value: unknown };

const pad2 = (n: number) => String(n).padStart(2, '0');

export function cellShape(cell: ExcelJS.Cell): CellShape {
  const value = cell.value;
  const numFmt = cell.numFmt && cell.numFmt !== '' ? cell.numFmt : 'General';
  if (value === null || value === undefined) return { type: 'empty' };
  if (typeof value === 'string') return { type: 'text', text: value };
  if (typeof value === 'number') return { type: 'number', number: value, numFmt };
  if (typeof value === 'boolean') return { type: 'boolean', boolean: value };
  if (value instanceof Date) {
    // ExcelJS turns a serial with a date format into a Date at that serial's UTC time.
    const date = value.toISOString().slice(0, 10);
    const time = `${pad2(value.getUTCHours())}:${pad2(value.getUTCMinutes())}`;
    return time === '00:00' ? { type: 'date', date, numFmt } : { type: 'date', date, time, numFmt };
  }
  return { type: 'other', value };
}

/** A cell's display text as the results screen shows it (convention C18). */
export function cellDisplay(cell: ExcelJS.Cell): string {
  const shape = cellShape(cell);
  switch (shape.type) {
    case 'empty':
      return '';
    case 'text':
      return shape.text;
    case 'number':
      return XLSX.SSF.format(shape.numFmt, shape.number);
    case 'date': {
      const [year, month, day] = shape.date.split('-');
      return `${day}/${month}/${year}${shape.time ? ` ${shape.time}` : ''}`;
    }
    case 'boolean':
      return shape.boolean ? 'TRUE' : 'FALSE';
    case 'other':
      return JSON.stringify(shape.value);
  }
}

/** The ARGB colour of a cell's solid fill, or null. */
export function fillOf(cell: ExcelJS.Cell): string | null {
  const fill = cell.fill as ExcelJS.FillPattern | undefined;
  if (!fill || fill.type !== 'pattern' || fill.pattern !== 'solid') return null;
  return fill.fgColor?.argb ?? null;
}

export interface SheetTable {
  headers: string[];
  /** Data rows (sheet rows 2 to the last row), each with one cell per header column. */
  rows: ExcelJS.Cell[][];
}

export function sheetTable(sheet: ExcelJS.Worksheet): SheetTable {
  const headerRow = sheet.getRow(1);
  const headers: string[] = [];
  for (let c = 1; c <= headerRow.cellCount; c++) headers.push(String(headerRow.getCell(c).value ?? ''));
  const rows: ExcelJS.Cell[][] = [];
  for (let r = 2; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    rows.push(headers.map((_, c) => row.getCell(c + 1)));
  }
  return { headers, rows };
}

/** A sheet's data rows as display text, keyed by header (the first column of a repeated header wins). */
export function sheetRecords(sheet: ExcelJS.Worksheet): Record<string, string>[] {
  const { headers, rows } = sheetTable(sheet);
  return rows.map((row) => {
    const record: Record<string, string> = {};
    headers.forEach((header, c) => {
      if (!(header in record)) record[header] = cellDisplay(row[c]!);
    });
    return record;
  });
}

/**
 * Everything about a workbook that EX-11 compares between the two folder modes: sheet names, and per sheet its
 * views, filter, and every cell's shape, number format, fill and boldness.
 */
export function workbookSnapshot(workbook: ExcelJS.Workbook): unknown {
  return workbook.worksheets.map((sheet) => {
    const cells: unknown[] = [];
    sheet.eachRow({ includeEmpty: true }, (row, r) => {
      row.eachCell({ includeEmpty: true }, (cell, c) => {
        cells.push({
          at: [r, c],
          shape: cellShape(cell),
          fill: fillOf(cell),
          bold: Boolean(cell.font?.bold),
          border: [cell.border?.left?.style ?? null, cell.border?.right?.style ?? null],
        });
      });
    });
    const view = sheet.views[0];
    return { name: sheet.name, frozen: view?.state === 'frozen' ? (view as ExcelJS.WorksheetViewFrozen).ySplit : null, filter: sheet.autoFilter, cells };
  });
}
