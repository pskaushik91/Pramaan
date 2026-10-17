/** The header row (SPEC §4.2) and merged cells (SPEC §5). */
import { displayText, isEmptyCell } from './values';
import type { CellRange, Sheet } from './workbook';
import type { Side, ValidationFailure, Value } from './types';

/** The texts of row 1, one per column; a blank header is `''`. Columns are identified by these names. */
export function headerTexts(sheet: Sheet): string[] {
  const row = sheet.rows[0];
  return Array.from({ length: sheet.columnCount }, (_, c) => (row?.[c] ? displayText(row[c]!) : ''));
}

/** The A1 reference of a 0-based column and row, such as `B1`. */
export function cellReference(row: number, column: number): string {
  let letters = '';
  for (let n = column + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
  }
  return `${letters}${row + 1}`;
}

/** The A1 reference of a range, such as `B1:D1`. */
export function rangeReference(range: CellRange): string {
  return `${cellReference(range.s.r, range.s.c)}:${cellReference(range.e.r, range.e.c)}`;
}

/**
 * The header row checks (SPEC §4.2): row 1 must be a single row of column headers. Returns the failure that blocks
 * the run, with the message shown under that sheet's dropdown, or null when row 1 is fine.
 */
export function checkHeaderRow(sheet: Sheet, side: Side): ValidationFailure | null {
  const table = side === 'Comparison' ? 'Comparison sheet' : 'Reference sheet';
  const row = sheet.rows[0] ?? [];
  if (row.every(isEmptyCell)) {
    return {
      problem: 'row1-empty',
      table,
      message: `Row 1 of ${sheet.name} is empty. Row 1 must hold the column headers.`,
    };
  }
  const merged = sheet.merges.filter((range) => range.s.r === 0);
  if (merged.length > 0) {
    return {
      problem: 'row1-merged',
      table,
      message: `Row 1 of ${sheet.name} has merged cells (${merged.map(rangeReference).join(', ')}). Row 1 must be a single row of column headers.`,
    };
  }
  return null;
}

/**
 * Unmerges every merged range of a copy of the sheet's rows and fills every cell of the former range with the
 * value of the merged (top-left) cell (SPEC §5). The sheet itself is not changed.
 */
export function unmergeAndFill(sheet: Sheet): Value[][] {
  const rows = sheet.rows.map((row) => row.slice());
  for (const range of sheet.merges) {
    const value = rows[range.s.r]![range.s.c]!;
    for (let r = range.s.r; r <= range.e.r; r++) {
      for (let c = range.s.c; c <= range.e.c; c++) rows[r]![c] = value;
    }
  }
  return rows;
}

/**
 * The data rows of a sheet (SPEC §3 "Empty rows", §5): merged cells unmerged and filled, then every row below the
 * header with at least one non-empty cell, with its physical row number. Empty rows before the last data row are
 * listed in `skippedEmptyRows`; empty rows after it are ignored.
 */
export function dataRows(sheet: Sheet): { rows: { row: number; cells: Value[] }[]; skippedEmptyRows: number[] } {
  const filled = unmergeAndFill(sheet);
  let lastDataRow = 0;
  for (let r = 1; r < filled.length; r++) if (!filled[r]!.every(isEmptyCell)) lastDataRow = r;

  const rows: { row: number; cells: Value[] }[] = [];
  const skippedEmptyRows: number[] = [];
  for (let r = 1; r <= lastDataRow; r++) {
    const cells = filled[r]!;
    if (cells.every(isEmptyCell)) {
      skippedEmptyRows.push(r + 1);
      continue;
    }
    rows.push({ row: r + 1, cells });
  }
  return { rows, skippedEmptyRows };
}
