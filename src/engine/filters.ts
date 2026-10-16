/** Row filters (F31, SPEC §4.2a): which rows of a side are compared. Every rule reuses the existing engine rules. */
import { interpret, valuesMatch } from './compare';
import { isBlankValue, isPlaceholder } from './numeric';
import { dataRows, headerTexts } from './sheet';
import { cleanText, findHeaderColumns, headersMatch, isBlankText } from './text';
import { BLANK, type FilterCondition, type RowFilter, type Setup, type Value } from './types';
import { displayText, isEmptyCell } from './values';
import type { Sheet } from './workbook';

/** How many values a condition takes: none, exactly one, or a list of one or more. */
export function conditionValues(condition: FilterCondition): 'none' | 'one' | 'list' {
  switch (condition) {
    case 'Equal to':
    case 'Not equal to':
    case 'Contains':
    case 'Does not contain':
      return 'one';
    case 'In list':
    case 'Not in list':
      return 'list';
    case 'Is null':
    case 'Is not null':
    case 'Is null or empty':
    case 'Is not null or empty':
      return 'none';
  }
}

/** The values that count: blank values are dropped, a one-value condition uses only the first, a none-condition none. */
export function filterValues(filter: RowFilter): string[] {
  const kind = conditionValues(filter.condition);
  if (kind === 'none') return [];
  const given = kind === 'one' ? filter.values.slice(0, 1) : filter.values;
  return given.filter((v) => !isBlankText(v));
}

/** The one column the filter names, or null when it names none, none matches, or the header is ambiguous. */
export function filterColumn(headers: readonly string[], filter: RowFilter): number | null {
  if (filter.column === null) return null;
  const found = findHeaderColumns(headers, filter.column);
  return found.length === 1 ? found[0]! : null;
}

/** A filter is complete when its column resolves and it has the values its condition needs (SPEC §4.2a). */
export function isComplete(headers: readonly string[], filter: RowFilter): boolean {
  if (filterColumn(headers, filter) === null) return false;
  return conditionValues(filter.condition) === 'none' || filterValues(filter).length > 0;
}

/**
 * Equality of a cell with a typed value (SPEC §4.2a): the comparison rules of SPEC §8 with Threshold 0 and Ignore
 * sign off. A typed placeholder (`N/A`, `NULL`, `nil`) is compared as text, so it equals only a text cell holding the
 * same placeholder (ignoring case), never an empty cell or another placeholder spelling.
 */
export function valueEquals(cell: Value, text: string, date1904: boolean): boolean {
  if (isPlaceholder(text)) return cell.type === 'text' && cleanText(cell.text).toLowerCase() === cleanText(text).toLowerCase();
  return valuesMatch(
    { value: { type: 'text', text }, date1904 },
    { value: cell, date1904 },
    { threshold: 0, ignoreSign: false },
  );
}

function contains(cell: Value, text: string): boolean {
  return cleanText(displayText(cell)).toLowerCase().includes(cleanText(text).toLowerCase());
}

/** True when the cell passes the filter. The filter is assumed complete. */
export function cellPasses(cell: Value, filter: RowFilter, date1904: boolean): boolean {
  const values = filterValues(filter);
  switch (filter.condition) {
    case 'Equal to':
      return values.some((v) => valueEquals(cell, v, date1904));
    case 'Not equal to':
      return !values.some((v) => valueEquals(cell, v, date1904));
    case 'Contains':
      return values.some((v) => contains(cell, v));
    case 'Does not contain':
      return !values.some((v) => contains(cell, v));
    case 'In list':
      return values.some((v) => valueEquals(cell, v, date1904));
    case 'Not in list':
      return !values.some((v) => valueEquals(cell, v, date1904));
    case 'Is null':
      return cell.type === 'blank';
    case 'Is not null':
      return cell.type !== 'blank';
    case 'Is null or empty':
      return isBlankValue(cell);
    case 'Is not null or empty':
      return !isBlankValue(cell);
  }
}

/** Splits rows into those that pass every complete filter and those that do not. Incomplete filters are ignored. */
export function applyFilters<R extends { cells: Value[] }>(
  rows: readonly R[],
  headers: readonly string[],
  filters: readonly RowFilter[],
  date1904: boolean,
): { kept: R[]; removed: R[] } {
  const active = filters.flatMap((filter) => {
    const column = isComplete(headers, filter) ? filterColumn(headers, filter) : null;
    return column === null ? [] : [{ filter, column }];
  });
  const kept: R[] = [];
  const removed: R[] = [];
  for (const row of rows) {
    const passes = active.every(({ filter, column }) => cellPasses(row.cells[column] ?? { type: 'blank' }, filter, date1904));
    (passes ? kept : removed).push(row);
  }
  return { kept, removed };
}

/** True when either side of the Setup has a row filter, complete or not. */
export function hasFilters(setup: Setup): boolean {
  return setup.comparison.filters.length > 0 || setup.reference.filters.length > 0;
}

/** What one filter does on its own (design §7.1). */
export interface FilterEffect {
  /** Why the filter is not complete, or null when it is: no single column, or no value its condition needs. */
  incomplete: 'column' | 'value' | null;
  /** Rows that pass this filter alone (0 when it is not complete). */
  kept: number;
  /** The values of an `Equal to`, `Not equal to`, `In list` or `Not in list` filter that equal no cell of the column. */
  missingValues: string[];
  /** The earliest earlier complete `Equal to` filter on the same column whose value this one's does not equal (1-based). */
  conflictsWith: { filter: number; value: string } | null;
  /** A `Contains` or `Does not contain` filter that keeps no row and whose value starts or ends with `%`, `*`, `_` or `?`. */
  wildcardHint: boolean;
}

/** One side's filters checked against its sheet as read (design §7.1, §7.2). */
export interface FilterCheck {
  /** Rows after empty rows are skipped. */
  rows: number;
  /** Rows that pass every complete filter together. */
  kept: number;
  filters: FilterEffect[];
}

const EQUALITY_CONDITIONS: ReadonlySet<FilterCondition> = new Set(['Equal to', 'Not equal to', 'In list', 'Not in list']);
const WILDCARD_EDGE = /^[%*_?]|[%*_?]$/;

/**
 * The key of a cell's equality class: two cells with the same key equal exactly the same typed values (`valueEquals`).
 * Matching depends only on `interpret()` and the sheet's 1904 flag, except that a typed placeholder equals only a text
 * cell holding that placeholder, so a placeholder text cell also carries its cleaned, lower-cased text.
 */
function equalityKey(cell: Value): string {
  const form = interpret(cell);
  let key: string;
  switch (form.kind) {
    case 'error':
      key = `e:${form.error}`;
      break;
    case 'blank':
      key = 'b:';
      break;
    case 'date':
      key = `d:${form.date}`;
      break;
    case 'number':
      key = `n:${form.number}`;
      break;
    case 'text':
      key = `t:${form.text}`;
      break;
  }
  return cell.type === 'text' && isPlaceholder(cell.text) ? `${key}${cleanText(cell.text).toLowerCase()}` : key;
}

/** The equality classes of a column: one representative cell per class, with the number of rows in it. */
function equalityClasses(cells: readonly Value[]): { cell: Value; rows: number }[] {
  const classes = new Map<string, { cell: Value; rows: number }>();
  for (const cell of cells) {
    const key = equalityKey(cell);
    const found = classes.get(key);
    if (found) found.rows += 1;
    else classes.set(key, { cell, rows: 1 });
  }
  return [...classes.values()];
}

/**
 * Checks one side's row filters against its sheet as read (unmerged, empty rows skipped), with no keys needed: what
 * each filter does on its own, and how many rows all the complete filters keep together (design §7.1, §7.2).
 */
export function filterCheck(sheet: Sheet, filters: readonly RowFilter[]): FilterCheck {
  const headers = headerTexts(sheet);
  const { rows } = dataRows(sheet);
  const date1904 = sheet.date1904;
  const classesByColumn = new Map<number, { cell: Value; rows: number }[]>();
  const classesOf = (column: number) => {
    let classes = classesByColumn.get(column);
    if (!classes) {
      classes = equalityClasses(rows.map((row) => row.cells[column] ?? { type: 'blank' }));
      classesByColumn.set(column, classes);
    }
    return classes;
  };

  const effects = filters.map((filter, index): FilterEffect => {
    const effect: FilterEffect = { incomplete: null, kept: 0, missingValues: [], conflictsWith: null, wildcardHint: false };
    const column = filterColumn(headers, filter);
    if (column === null) return { ...effect, incomplete: 'column' };
    if (!isComplete(headers, filter)) return { ...effect, incomplete: 'value' };
    const values = filterValues(filter);

    if (EQUALITY_CONDITIONS.has(filter.condition)) {
      const classes = classesOf(column);
      for (const { cell, rows: count } of classes) if (cellPasses(cell, filter, date1904)) effect.kept += count;
      effect.missingValues = values.filter((value) => !classes.some(({ cell }) => valueEquals(cell, value, date1904)));
    } else {
      for (const row of rows) if (cellPasses(row.cells[column] ?? { type: 'blank' }, filter, date1904)) effect.kept += 1;
    }

    if (filter.condition === 'Equal to') {
      const value = values[0]!;
      for (let earlier = 0; earlier < index; earlier++) {
        const other = filters[earlier]!;
        if (other.condition !== 'Equal to' || other.column === null || !headersMatch(other.column, filter.column!)) continue;
        if (!isComplete(headers, other)) continue;
        const otherValue = filterValues(other)[0]!;
        if (!valueEquals({ type: 'text', text: otherValue }, value, date1904)) {
          effect.conflictsWith = { filter: earlier + 1, value: otherValue };
          break;
        }
      }
    }

    if ((filter.condition === 'Contains' || filter.condition === 'Does not contain') && effect.kept === 0) {
      effect.wildcardHint = WILDCARD_EDGE.test(cleanText(values[0]!));
    }
    return effect;
  });

  return { rows: rows.length, kept: applyFilters(rows, headers, filters, date1904).kept.length, filters: effects };
}

/** The most suggestions a Value control lists (design §8.3). */
const MAX_SUGGESTIONS = 200;

/**
 * The values a filter on this column can suggest (design §8.3): the distinct displayed texts of the column as read
 * (unmerged, empty rows skipped), with how many rows hold each. Values equal under the comparison rules are listed
 * once, under the text of their first row, grouped like `filterCheck`'s equality classes (their `interpret()` form,
 * with a placeholder kept apart by its text, ruling R3). Empty cells and cells holding only spaces are left out;
 * `N/A`, `NULL` and `nil` are offered as written (ruling R4). Ordered by count, then by text ignoring case; at most 200.
 */
export function columnSuggestions(sheet: Sheet, header: string): { value: string; rows: number }[] {
  const columns = findHeaderColumns(headerTexts(sheet), header);
  if (columns.length !== 1) return [];
  const column = columns[0]!;
  const cells = dataRows(sheet)
    .rows.map((row) => row.cells[column] ?? BLANK)
    .filter((cell) => !isEmptyCell(cell));
  const groups = equalityClasses(cells).map(({ cell, rows }) => ({ value: cleanText(displayText(cell)), rows }));
  const byText = (a: string, b: string) => {
    const x = a.toLowerCase();
    const y = b.toLowerCase();
    return x < y ? -1 : x > y ? 1 : 0;
  };
  return groups.sort((a, b) => b.rows - a.rows || byText(a.value, b.value)).slice(0, MAX_SUGGESTIONS);
}
