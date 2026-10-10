import ExcelJS from 'exceljs';
import { unzipSync, zipSync, type Zippable } from 'fflate';
import type { CellValue, FileSpec, SheetData } from './model';
import { excelSerial } from './excel-serial';

export const PINNED_CREATOR = 'Pramaan test-data generator';
/** Pinned workbook created/modified time: 2026-01-01T00:00:00Z. */
export const PINNED_TIME = new Date(Date.UTC(2026, 0, 1));

function toExcelJsValue(cell: Exclude<CellValue, null>, date1904: boolean): { value: ExcelJS.CellValue; numFmt?: string } {
  if (typeof cell === 'string') return { value: cell };
  if ('number' in cell) return cell.format ? { value: cell.number, numFmt: cell.format } : { value: cell.number };
  if ('date' in cell) {
    // Dates are written as serial numbers + a date format, never as a JS Date.
    const numFmt = cell.format ?? (cell.date.includes('T') ? 'dd/mm/yyyy hh:mm' : 'dd/mm/yyyy');
    return { value: excelSerial(cell.date, date1904), numFmt };
  }
  if ('boolean' in cell) return { value: cell.boolean };
  if ('error' in cell) return { value: { error: cell.error } as ExcelJS.CellErrorValue };
  // formula; a missing `result` leaves the cached value out (patched in the zip, see below)
  return {
    value: (cell.result === undefined
      ? { formula: cell.formula }
      : { formula: cell.formula, result: cell.result }) as ExcelJS.CellFormulaValue,
  };
}

function addSheet(wb: ExcelJS.Workbook, sheet: SheetData, date1904: boolean): void {
  const ws = wb.addWorksheet(sheet.name);
  sheet.rows.forEach((row, r) => {
    row.forEach((cell, c) => {
      if (cell === null) return;
      const { value, numFmt } = toExcelJsValue(cell, date1904);
      const target = ws.getCell(r + 1, c + 1);
      target.value = value;
      if (numFmt) target.numFmt = numFmt;
    });
  });
  for (const range of sheet.merges ?? []) ws.mergeCells(range);
  for (const rowNumber of sheet.hiddenRows ?? []) ws.getRow(rowNumber).hidden = true;
  if (sheet.autoFilter) ws.autoFilter = sheet.autoFilter;
}

/**
 * Re-packs the zip so entry timestamps are fixed and the output is byte-identical.
 * No XML post-processing is needed: ExcelJS writes the 1904 flag (`<workbookPr date1904="1"/>`)
 * and a formula without `result` as `<c><f>..</f></c>` with no `<v>`, i.e. no cached value
 * (SheetJS only surfaces such a cell, with `f` and no value, when read with `sheetStubs: true`).
 */
function normaliseZip(bytes: Uint8Array): Uint8Array {
  const entries = unzipSync(bytes);
  // drop the bare directory entries ExcelJS adds ('xl/', '_rels/', ...); they are not needed
  const names = Object.keys(entries).filter((n) => !n.endsWith('/'));
  // keep [Content_Types].xml first, the rest in their original order
  names.sort((a, b) => (a === '[Content_Types].xml' ? -1 : b === '[Content_Types].xml' ? 1 : 0));
  // fflate reads mtime with local-time getters, so build the local 2026-01-01 00:00:00 DOS time
  // from local components; this is zip metadata, not a calendar date, and is TZ-independent.
  const mtime = new Date(2026, 0, 1, 0, 0, 0);
  const out: Zippable = {};
  for (const name of names) out[name] = [entries[name]!, { mtime, level: 6 }];
  return zipSync(out);
}

export async function writeXlsx(spec: Extract<FileSpec, { kind: 'xlsx' }>): Promise<Uint8Array> {
  const date1904 = spec.date1904 === true;
  const wb = new ExcelJS.Workbook();
  wb.creator = PINNED_CREATOR;
  wb.lastModifiedBy = PINNED_CREATOR;
  wb.created = PINNED_TIME;
  wb.modified = PINNED_TIME;
  wb.properties.date1904 = date1904;
  for (const sheet of spec.sheets) addSheet(wb, sheet, date1904);
  const buffer = await wb.xlsx.writeBuffer();
  return normaliseZip(new Uint8Array(buffer as ArrayBuffer));
}
