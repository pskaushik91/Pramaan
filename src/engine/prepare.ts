/**
 * Preparing each side (SPEC §4.7 step 3): unmerge and fill merged cells, skip empty rows, build composite keys and
 * detect duplicate keys, recording the data issues these steps find (SPEC §5, §6.1–6.3, §6.8, §8.6).
 */
import { isNonNumericForAggregation, needsNumbers } from './aggregate';
import { excelErrorOf } from './errors';
import { compositeKey, displayedKey, keyText, padKeyText, padLength } from './keys';
import { integerDigitCount, isScientificDisplay } from './numbers';
import { readNumber } from './numeric';
import { checkHeaderRow, headerTexts, unmergeAndFill } from './sheet';
import { findHeaderColumns } from './text';
import { BLANK, type DataIssue, type Setup, type Side, type ValidationFailure, type Value } from './types';
import { isEmptyCell } from './values';
import { readSheet, type Sheet } from './workbook';

export interface PreparedRow {
  /** Source row number (physical sheet row; the header is row 1). */
  row: number;
  /** Every cell of the row after unmerging, left to right. */
  cells: Value[];
  /** Original values of the Key Pair columns, in Key Pairs order. */
  keyValues: Value[];
  /** Normalised key parts after padding, in Key Pairs order, with their original case. */
  keyParts: string[];
  /** The composite key used for matching (escaped, joined with `|`, case-insensitive). */
  compositeKey: string;
  displayedKey: string;
  /** Original values of the Compare Pair columns, in Compare Pairs order. */
  values: Value[];
}

export interface PreparedSide {
  side: Side;
  file: string;
  sheet: string;
  /** Row-1 header texts, one per column. */
  headers: string[];
  /** 0-based columns of the Key Pairs and Compare Pairs on this side, in table order. */
  keyColumns: number[];
  compareColumns: number[];
  aggregated: boolean;
  date1904: boolean;
  /** Rows after empty rows are skipped. */
  sourceRows: number;
  skippedEmptyRows: number[];
  /** Hidden and filtered rows. They are included like any other row. */
  hiddenRows: number[];
  rows: PreparedRow[];
  /** Key column headers that hold long numeric IDs (SPEC §6.8), for the live key check warning. */
  longNumericIdColumns: string[];
}

/** A composite key that appears on more than one row of a side that is not aggregated (SPEC §6.3). */
export interface DuplicateKey {
  compositeKey: string;
  /** The displayed key of its first Comparison row, or its first Reference row if it has none. */
  displayedKey: string;
  repeatsOn: Side[];
  /** Every row of the key on each side, in source order. */
  rows: { comparison: number[]; reference: number[] };
}

export interface PreparedData {
  comparison: PreparedSide;
  reference: PreparedSide;
  dataIssues: DataIssue[];
  duplicates: DuplicateKey[];
}

/** An input file as the folder layer read it; `bytes` is null when the file no longer exists. */
export interface SourceFile {
  name: string;
  bytes: Uint8Array | null;
}

export type LoadResult =
  | { ok: true; comparison: Sheet; reference: Sheet }
  | { ok: false; failures: ValidationFailure[] };

/** One side's sheet as read at Run: the sheet, or the failure that stops the run for that side. */
export type SideLoad = { ok: true; sheet: Sheet } | { ok: false; failure: ValidationFailure };

/**
 * Reads the selected sheet of one side and runs the checks that need only the file: a file and sheet are chosen, the
 * file can be read, the sheet exists, and row 1 passes the header row checks (SPEC §3, §4.2, §4.8).
 */
export function loadSide(side: Side, file: SourceFile, sheetName: string): SideLoad {
  const table = side === 'Comparison' ? 'Comparison sheet' : 'Reference sheet';
  if (file.name === '' || sheetName === '') {
    const what = file.name === '' ? 'file and sheet' : 'sheet';
    return { ok: false, failure: { problem: 'sheet-missing', table, message: `${table}: choose a ${side} ${what}.` } };
  }
  const result = file.bytes ? readSheet(file.name, file.bytes, sheetName) : null;
  if (!result || (!result.ok && result.reason === 'unreadable')) {
    return { ok: false, failure: { problem: 'file-unreadable', table, message: `The ${side} file ${file.name} can't be read.` } };
  }
  if (!result.ok) {
    return {
      ok: false,
      failure: { problem: 'sheet-missing', table, message: `The ${side} sheet ${sheetName} no longer exists in ${file.name}.` },
    };
  }
  const headerFailure = checkHeaderRow(result.sheet, side);
  return headerFailure ? { ok: false, failure: headerFailure } : { ok: true, sheet: result.sheet };
}

/**
 * Reads the selected sheet of each side and runs the checks that need only the files (`loadSide`). Every failure is
 * returned at once.
 */
export function loadSheets(setup: Setup, files: { comparison: SourceFile; reference: SourceFile }): LoadResult {
  const comparison = loadSide('Comparison', files.comparison, setup.comparison.sheet);
  const reference = loadSide('Reference', files.reference, setup.reference.sheet);
  if (comparison.ok && reference.ok) return { ok: true, comparison: comparison.sheet, reference: reference.sheet };
  return { ok: false, failures: [comparison, reference].flatMap((load) => (load.ok ? [] : [load.failure])) };
}

interface SideDraft {
  side: Side;
  sheet: Sheet;
  headers: string[];
  keyColumns: number[];
  compareColumns: number[];
  aggregated: boolean;
  rows: { row: number; cells: Value[]; keyValues: Value[]; keyTexts: string[]; values: Value[] }[];
  skippedEmptyRows: number[];
}

/** The single column a header names on a side. The Setup must have been validated (SPEC §4.8). */
function resolveColumn(headers: string[], header: string | null, side: Side, sheetName: string): number {
  const columns = header === null ? [] : findHeaderColumns(headers, header);
  if (columns.length !== 1) {
    throw new Error(`prepare needs a validated Setup: header "${header}" is not a single column of ${side} sheet ${sheetName}`);
  }
  return columns[0]!;
}

function draftSide(side: Side, sheet: Sheet, setup: Setup): SideDraft {
  const pick = side === 'Comparison' ? 'comparison' : 'reference';
  const headers = headerTexts(sheet);
  const keyColumns = setup.keyPairs.map((pair) => resolveColumn(headers, pair[pick], side, sheet.name));
  const compareColumns = setup.comparePairs.map((pair) => resolveColumn(headers, pair[pick], side, sheet.name));

  const filled = unmergeAndFill(sheet);
  let lastDataRow = 0;
  for (let r = 1; r < filled.length; r++) if (!filled[r]!.every(isEmptyCell)) lastDataRow = r;

  const rows: SideDraft['rows'] = [];
  const skippedEmptyRows: number[] = [];
  for (let r = 1; r <= lastDataRow; r++) {
    const cells = filled[r]!;
    if (cells.every(isEmptyCell)) {
      skippedEmptyRows.push(r + 1);
      continue;
    }
    const keyValues = keyColumns.map((c) => cells[c]!);
    rows.push({
      row: r + 1,
      cells,
      keyValues,
      keyTexts: keyValues.map(keyText),
      values: compareColumns.map((c) => cells[c]!),
    });
  }
  const aggregated = setup[pick].aggregation === 'Aggregate by key';
  return { side, sheet, headers, keyColumns, compareColumns, aggregated, rows, skippedEmptyRows };
}

/** The data issues of one side found while preparing it (SPEC §8.6, convention C8). */
function sideIssues(draft: SideDraft, prepared: PreparedRow[], setup: Setup): DataIssue[] {
  const { side, headers, keyColumns, compareColumns } = draft;
  // Sum, Min, Max and Avg columns of an aggregated side, as 0-based columns.
  const numericColumns = new Set(
    draft.aggregated ? compareColumns.filter((_, i) => needsNumbers(setup.comparePairs[i]!.function)) : [],
  );
  const issues: DataIssue[] = [];
  const issueColumns = [...new Set([...keyColumns, ...compareColumns])].sort((a, b) => a - b);

  // Merged cell in compare column: one per merged range that covers a compare column.
  for (const range of draft.sheet.merges) {
    if (range.s.r === 0) continue; // row 1 merges block the run (SPEC §4.2)
    const columns = [...new Set(compareColumns)].filter((c) => c >= range.s.c && c <= range.e.c).sort((a, b) => a - b);
    if (columns.length === 0) continue;
    const rows = Array.from({ length: range.e.r - range.s.r + 1 }, (_, i) => range.s.r + i + 1);
    issues.push({
      side,
      rows,
      column: columns.map((c) => headers[c]!).join(', '),
      value: draft.sheet.rows[range.s.r]![range.s.c]!,
      type: 'Merged cell in compare column',
    });
  }

  for (const row of prepared) {
    // Excel error values and formulas without a cached value, in key and compare columns: one per cell.
    for (const c of issueColumns) {
      const cell = row.cells[c]!;
      if (excelErrorOf(cell)) issues.push({ side, rows: [row.row], column: headers[c]!, value: cell, type: 'Excel error value' });
      if (cell.type === 'blank' && cell.uncachedFormula) {
        issues.push({ side, rows: [row.row], column: headers[c]!, value: BLANK, type: 'Formula without cached value' });
      }
    }
    // Possible decimal comma (compare columns only; key values are never read as numbers) and, in a Sum, Min, Max or
    // Avg column of an aggregated side, a non-numeric value: one per cell. A cell gets at most one of the two.
    for (const c of [...new Set(compareColumns)]) {
      const cell = row.cells[c]!;
      if (readNumber(cell).kind === 'decimal-comma') {
        issues.push({ side, rows: [row.row], column: headers[c]!, value: cell, type: 'Possible decimal comma' });
      } else if (numericColumns.has(c) && isNonNumericForAggregation(cell)) {
        issues.push({ side, rows: [row.row], column: headers[c]!, value: cell, type: 'Non-numeric value in aggregated column' });
      }
    }
    // Blank and partly blank keys: one per row, naming the blank Key Pair columns.
    const blankColumns = keyColumns.filter((_, i) => row.keyParts[i] === '');
    if (blankColumns.length > 0) {
      issues.push({
        side,
        rows: [row.row],
        column: blankColumns.map((c) => headers[c]!).join(', '),
        value: BLANK,
        type: blankColumns.length === keyColumns.length ? 'Blank key' : 'Partly blank key',
      });
    }
  }

  // Long numeric IDs: number cells with more than 15 digits, or shown in scientific notation; one per key column.
  for (const c of [...new Set(keyColumns)]) {
    const rows = prepared.filter((row) => isLongNumericId(row.cells[c]!));
    if (rows.length > 0) {
      issues.push({ side, rows: rows.map((row) => row.row), column: headers[c]!, value: rows[0]!.cells[c]!, type: 'Long numeric ID' });
    }
  }
  return issues;
}

function isLongNumericId(value: Value): boolean {
  return value.type === 'number' && (integerDigitCount(value.number) > 15 || isScientificDisplay(value.display));
}

function finishSide(draft: SideDraft, lengths: number[], setup: Setup): PreparedSide {
  const pick = draft.side === 'Comparison' ? 'comparison' : 'reference';
  const rows: PreparedRow[] = draft.rows.map((row) => {
    const keyParts = row.keyTexts.map((text, i) => padKeyText(text, lengths[i]!));
    return {
      row: row.row,
      cells: row.cells,
      keyValues: row.keyValues,
      keyParts,
      compositeKey: compositeKey(keyParts),
      displayedKey: displayedKey(row.keyValues, keyParts),
      values: row.values,
    };
  });
  const longNumericIdColumns = [...new Set(draft.keyColumns)]
    .filter((c) => rows.some((row) => isLongNumericId(row.cells[c]!)))
    .map((c) => draft.headers[c]!);
  return {
    side: draft.side,
    file: setup[pick].file,
    sheet: draft.sheet.name,
    headers: draft.headers,
    keyColumns: draft.keyColumns,
    compareColumns: draft.compareColumns,
    aggregated: draft.aggregated,
    date1904: draft.sheet.date1904,
    sourceRows: rows.length,
    skippedEmptyRows: draft.skippedEmptyRows,
    hiddenRows: draft.sheet.hiddenRows,
    rows,
    longNumericIdColumns,
  };
}

function rowsByKey(side: PreparedSide): Map<string, number[]> {
  const map = new Map<string, number[]>();
  for (const row of side.rows) {
    const rows = map.get(row.compositeKey);
    if (rows) rows.push(row.row);
    else map.set(row.compositeKey, [row.row]);
  }
  return map;
}

/**
 * Duplicate keys (SPEC §6.3): composite keys on more than one row of a side that is not aggregated, including exact
 * copies and blank keys. Keys with Comparison rows come first, in Comparison source order, then the rest in
 * Reference source order.
 */
export function findDuplicates(comparison: PreparedSide, reference: PreparedSide): DuplicateKey[] {
  const comparisonRows = rowsByKey(comparison);
  const referenceRows = rowsByKey(reference);
  const repeats = (side: PreparedSide, rows: Map<string, number[]>, key: string) =>
    !side.aggregated && (rows.get(key)?.length ?? 0) > 1;

  const duplicates: DuplicateKey[] = [];
  const seen = new Set<string>();
  for (const row of [...comparison.rows, ...reference.rows]) {
    const key = row.compositeKey;
    if (seen.has(key)) continue;
    seen.add(key);
    const repeatsOn: Side[] = [];
    if (repeats(comparison, comparisonRows, key)) repeatsOn.push('Comparison');
    if (repeats(reference, referenceRows, key)) repeatsOn.push('Reference');
    if (repeatsOn.length === 0) continue;
    duplicates.push({
      compositeKey: key,
      displayedKey: row.displayedKey,
      repeatsOn,
      rows: { comparison: comparisonRows.get(key) ?? [], reference: referenceRows.get(key) ?? [] },
    });
  }
  return duplicates;
}

/**
 * Prepares both sides of a validated Setup: unmerges and fills merged cells, skips empty rows, builds composite
 * and displayed keys (padding each Key Pair across both sides), detects duplicate keys and records data issues.
 */
export function prepare(setup: Setup, sheets: { comparison: Sheet; reference: Sheet }): PreparedData {
  const comparisonDraft = draftSide('Comparison', sheets.comparison, setup);
  const referenceDraft = draftSide('Reference', sheets.reference, setup);
  const lengths = setup.keyPairs.map((_, i) =>
    padLength(
      comparisonDraft.rows.map((row) => row.keyTexts[i]!),
      referenceDraft.rows.map((row) => row.keyTexts[i]!),
    ),
  );
  const comparison = finishSide(comparisonDraft, lengths, setup);
  const reference = finishSide(referenceDraft, lengths, setup);
  return {
    comparison,
    reference,
    dataIssues: [...sideIssues(comparisonDraft, comparison.rows, setup), ...sideIssues(referenceDraft, reference.rows, setup)],
    duplicates: findDuplicates(comparison, reference),
  };
}
