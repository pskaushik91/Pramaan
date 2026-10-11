import * as XLSX from 'xlsx';
import type { CellValue, FileSpec, SheetData } from './model';
import { excelSerial } from './excel-serial';
import { PINNED_CREATOR, PINNED_TIME } from './write-xlsx';

// BIFF error codes for the cell `v` of an error cell (SheetJS `t: 'e'`).
const ERROR_BYTES: Record<string, number> = {
  '#NULL!': 0x00,
  '#DIV/0!': 0x07,
  '#VALUE!': 0x0f,
  '#REF!': 0x17,
  '#NAME?': 0x1d,
  '#NUM!': 0x24,
  '#N/A': 0x2a,
};

function toCell(cell: Exclude<CellValue, null>): XLSX.CellObject {
  if (typeof cell === 'string') return { t: 's', v: cell };
  if ('number' in cell) return cell.format ? { t: 'n', v: cell.number, z: cell.format } : { t: 'n', v: cell.number };
  if ('date' in cell) {
    const z = cell.format ?? (cell.date.includes('T') ? 'dd/mm/yyyy hh:mm' : 'dd/mm/yyyy');
    return { t: 'n', v: excelSerial(cell.date, false), z };
  }
  if ('boolean' in cell) return { t: 'b', v: cell.boolean };
  if ('error' in cell) {
    const code = ERROR_BYTES[cell.error];
    if (code === undefined) throw new Error(`writeXls: error ${cell.error} has no BIFF8 code`);
    return { t: 'e', v: code, w: cell.error };
  }
  // formulas are not required in .xls; write the cached result as a plain value
  const result = cell.result;
  if (result === undefined) throw new Error('writeXls: formulas without a result are not supported');
  return typeof result === 'number' ? { t: 'n', v: result } : typeof result === 'boolean' ? { t: 'b', v: result } : { t: 's', v: result };
}

function toWorksheet(sheet: SheetData): XLSX.WorkSheet {
  // BIFF8 output through SheetJS would silently drop these, so refuse them.
  if (sheet.hiddenRows?.length) throw new Error(`writeXls: sheet "${sheet.name}" has hiddenRows, which .xls output does not keep`);
  if (sheet.autoFilter) throw new Error(`writeXls: sheet "${sheet.name}" has an autoFilter, which .xls output does not keep`);
  const ws: XLSX.WorkSheet = {};
  let maxCol = 0;
  sheet.rows.forEach((row, r) => {
    maxCol = Math.max(maxCol, row.length - 1);
    row.forEach((cell, c) => {
      if (cell !== null) ws[XLSX.utils.encode_cell({ r, c })] = toCell(cell);
    });
  });
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(sheet.rows.length - 1, 0), c: maxCol } });
  if (sheet.merges?.length) ws['!merges'] = sheet.merges.map((m) => XLSX.utils.decode_range(m));
  return ws;
}

export function writeXls(spec: Extract<FileSpec, { kind: 'xls' }>): Uint8Array {
  const wb = XLSX.utils.book_new();
  wb.Props = { Author: PINNED_CREATOR, LastAuthor: PINNED_CREATOR, CreatedDate: PINNED_TIME, ModifiedDate: PINNED_TIME };
  for (const sheet of spec.sheets) XLSX.utils.book_append_sheet(wb, toWorksheet(sheet), sheet.name);
  const out = XLSX.write(wb, { bookType: 'biff8', type: 'array', cellDates: false }) as ArrayBuffer | number[] | Uint8Array;
  return out instanceof Uint8Array ? out : new Uint8Array(out);
}
