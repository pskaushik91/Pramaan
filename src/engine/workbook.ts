/**
 * Reading input files (SPEC §3 "Input file types" and "Reading files", §11). SheetJS reads every format. Each
 * worksheet becomes a Sheet of original values; CSV files are one sheet named after the file.
 */
import * as XLSX from 'xlsx';
import { decodeCsv, detectDelimiter, parseCsv } from './csv';
import { formatDate, isoDate, serialTime, serialToDate } from './dates';
import { isExcelErrorCode } from './errors';
import { sameName } from './text';
import { BLANK, type ExcelErrorCode, type Value } from './types';

/** The folder list's mark for a file that can't be read (SPEC §3). */
export const UNREADABLE_MESSAGE = "Can't read this file";

export type FileFormat = 'excel' | 'csv';

/** A cell range, 0-based and inclusive: `s` is the top-left cell, `e` the bottom-right. */
export interface CellRange {
  s: { r: number; c: number };
  e: { r: number; c: number };
}

/** One worksheet, as read. Merged ranges are not yet unmerged (SPEC §5 happens at preparation). */
export interface Sheet {
  name: string;
  /** rows[0] is row 1 (the header row). Every row has `columnCount` cells. */
  rows: Value[][];
  columnCount: number;
  merges: CellRange[];
  /** 1-based numbers of hidden rows, including rows hidden by a filter. They are read like any other row. */
  hiddenRows: number[];
  date1904: boolean;
}

export type SheetListResult = { ok: true; sheetNames: string[] } | { ok: false };
export type SheetReadResult = { ok: true; sheet: Sheet } | { ok: false; reason: 'unreadable' | 'sheet-missing' };

/** The format of a supported input file, from its extension (any case), or null. */
export function fileFormat(fileName: string): FileFormat | null {
  const extension = /\.([^.]+)$/.exec(fileName)?.[1]?.toLowerCase();
  if (extension === 'xlsx' || extension === 'xlsm' || extension === 'xls') return 'excel';
  if (extension === 'csv') return 'csv';
  return null;
}

/** A CSV file's single sheet is named after the file, without its extension (SPEC §3). */
export function csvSheetName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '');
}

const ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04];
const CFB_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

function startsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
  return signature.every((byte, i) => bytes[i] === byte);
}

/**
 * Excel files must be a ZIP package (.xlsx, .xlsm) or a compound file (.xls, and encrypted workbooks). Anything
 * else is unreadable: SheetJS would otherwise read arbitrary bytes as text and invent a sheet.
 */
function looksLikeWorkbook(bytes: Uint8Array): boolean {
  return startsWith(bytes, ZIP_SIGNATURE) || startsWith(bytes, CFB_SIGNATURE);
}

const EXCEL_READ_OPTIONS: XLSX.ParsingOptions = {
  type: 'array',
  dense: true,
  cellFormula: true, // a formula without a cached value is told apart from an empty cell by its formula
  cellNF: true, // number formats
  cellText: true, // displayed cell text
  cellDates: false, // dates stay serial numbers; they are converted by integer arithmetic (SPEC §11)
  cellStyles: true, // hidden rows
  cellHTML: false,
  sheetStubs: true, // formula cells without a cached value
  WTF: false,
};

function readExcel(bytes: Uint8Array, options: XLSX.ParsingOptions): XLSX.WorkBook | null {
  if (!looksLikeWorkbook(bytes)) return null;
  try {
    const workbook = XLSX.read(bytes, { ...EXCEL_READ_OPTIONS, ...options });
    return workbook.SheetNames.length > 0 ? workbook : null;
  } catch {
    return null; // password-protected or corrupt
  }
}

/** The sheet names of a file, in workbook order, for the folder scan. Unreadable files give `{ ok: false }`. */
export function listSheets(fileName: string, bytes: Uint8Array): SheetListResult {
  const format = fileFormat(fileName);
  if (format === 'csv') return { ok: true, sheetNames: [csvSheetName(fileName)] };
  if (format !== 'excel') return { ok: false };
  const workbook = readExcel(bytes, { bookSheets: true });
  return workbook ? { ok: true, sheetNames: workbook.SheetNames.slice() } : { ok: false };
}

/** Reads one sheet of a file. The sheet name is matched after Unicode NFC normalisation (SPEC §4.9). */
export function readSheet(fileName: string, bytes: Uint8Array, sheetName: string): SheetReadResult {
  const format = fileFormat(fileName);
  if (format === 'csv') {
    const name = csvSheetName(fileName);
    if (!sameName(name, sheetName)) return { ok: false, reason: 'sheet-missing' };
    const { text } = decodeCsv(bytes);
    return { ok: true, sheet: makeSheet(name, parseCsv(text, detectDelimiter(text)), [], [], false) };
  }
  if (format !== 'excel') return { ok: false, reason: 'unreadable' };

  const book = readExcel(bytes, { bookSheets: true });
  if (!book) return { ok: false, reason: 'unreadable' };
  const actualName = book.SheetNames.find((name) => sameName(name, sheetName));
  if (actualName === undefined) return { ok: false, reason: 'sheet-missing' };

  const workbook = readExcel(bytes, { sheets: [actualName] });
  const worksheet = workbook?.Sheets[actualName];
  if (!workbook || !worksheet) return { ok: false, reason: 'unreadable' };
  const date1904 = Boolean(workbook.Workbook?.WBProps?.date1904);
  return { ok: true, sheet: excelSheet(actualName, worksheet, date1904) };
}

function excelSheet(name: string, worksheet: XLSX.WorkSheet, date1904: boolean): Sheet {
  const data = (worksheet['!data'] as (XLSX.CellObject | undefined)[][] | undefined) ?? [];
  const rows: Value[][] = [];
  for (let r = 0; r < data.length; r++) {
    const row = data[r] ?? [];
    rows.push(Array.from(row, (cell) => excelValue(cell, date1904)));
  }
  const merges: CellRange[] = (worksheet['!merges'] ?? []).map((range) => ({
    s: { r: range.s.r, c: range.s.c },
    e: { r: range.e.r, c: range.e.c },
  }));
  const hiddenRows: number[] = [];
  (worksheet['!rows'] ?? []).forEach((info, r) => {
    if (info?.hidden) hiddenRows.push(r + 1);
  });
  return makeSheet(name, rows, merges, hiddenRows, date1904);
}

/** Squares the rows off: every row gets `columnCount` cells, and the rows cover every merged range. */
function makeSheet(name: string, rows: Value[][], merges: CellRange[], hiddenRows: number[], date1904: boolean): Sheet {
  let columnCount = 0;
  let rowCount = rows.length;
  for (const row of rows) columnCount = Math.max(columnCount, row.length);
  for (const range of merges) {
    columnCount = Math.max(columnCount, range.e.c + 1);
    rowCount = Math.max(rowCount, range.e.r + 1);
  }
  const squared: Value[][] = [];
  for (let r = 0; r < rowCount; r++) {
    const row = rows[r] ?? [];
    squared.push(Array.from({ length: columnCount }, (_, c) => row[c] ?? BLANK));
  }
  return { name, rows: squared, columnCount, merges, hiddenRows, date1904 };
}

/** SheetJS's numeric error codes (BIFF); xlsx files also give the code's text in `w`. */
const ERROR_BY_NUMBER: Record<number, ExcelErrorCode> = {
  0x00: '#NULL!',
  0x07: '#DIV/0!',
  0x0f: '#VALUE!',
  0x17: '#REF!',
  0x1d: '#NAME?',
  0x24: '#NUM!',
  0x2a: '#N/A',
  0x2b: '#GETTING_DATA',
};

function excelErrorCode(cell: XLSX.CellObject): ExcelErrorCode {
  if (typeof cell.w === 'string' && isExcelErrorCode(cell.w)) return cell.w;
  if (typeof cell.v === 'string' && isExcelErrorCode(cell.v)) return cell.v;
  if (typeof cell.v === 'number' && ERROR_BY_NUMBER[cell.v]) return ERROR_BY_NUMBER[cell.v]!;
  return '#VALUE!';
}

/** One Excel cell as an original value. A formula cell is its cached (last calculated) value (SPEC §3). */
function excelValue(cell: XLSX.CellObject | undefined, date1904: boolean): Value {
  if (!cell) return BLANK;
  switch (cell.t) {
    case 'z':
      return cell.f ? { type: 'blank', uncachedFormula: true } : BLANK;
    case 's': {
      const text = typeof cell.v === 'string' ? cell.v : String(cell.v ?? '');
      return text === '' ? BLANK : { type: 'text', text };
    }
    case 'b':
      return { type: 'boolean', boolean: Boolean(cell.v) };
    case 'e':
      return { type: 'error', error: excelErrorCode(cell) };
    case 'n': {
      const number = Number(cell.v);
      const format = typeof cell.z === 'string' ? cell.z : 'General';
      if (number >= 0 && XLSX.SSF.is_date(format)) return dateValue(number, date1904, format);
      const display = typeof cell.w === 'string' ? cell.w : String(XLSX.SSF.format(format, number));
      return { type: 'number', number, display, format };
    }
    default:
      return BLANK;
  }
}

/** A date cell: its calendar date from the serial and the workbook's 1904 flag, shown as `dd/mm/yyyy` (C9). */
function dateValue(serial: number, date1904: boolean, format: string): Value {
  const date = serialToDate(serial, date1904);
  const time = serialTime(serial);
  const display = time ? `${formatDate(date)} ${time}` : formatDate(date);
  return time
    ? { type: 'date', date: isoDate(date), time, display, serial, format }
    : { type: 'date', date: isoDate(date), display, serial, format };
}
