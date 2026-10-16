/** Row filters (F31, SPEC §4.2a): which rows of a side are compared. Every rule reuses the existing engine rules. */
import { valuesMatch } from './compare';
import { isBlankValue, isPlaceholder } from './numeric';
import { cleanText, findHeaderColumns, isBlankText } from './text';
import type { FilterCondition, RowFilter, Value } from './types';
import { displayText } from './values';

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
