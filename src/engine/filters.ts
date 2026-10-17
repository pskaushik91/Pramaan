/** Row filters (F31, SPEC §4.2a): which rows of a side are compared. Every rule reuses the existing engine rules. */
import { interpret, valuesMatch, type Interpreted } from './compare';
import { isoDate, serialToDate } from './dates';
import { numberToKeyText } from './numbers';
import { isBlankValue, isPlaceholder, round10 } from './numeric';
import { dataRows, headerTexts } from './sheet';
import { cleanText, findHeaderColumns, isBlankText } from './text';
import { BLANK, type FilterCondition, type RowFilter, type Setup, type Value } from './types';
import { datePartText, displayText, isEmptyCell } from './values';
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

/** `Equal to`, `Not equal to`, `In list` and `Not in list`: the conditions that use equality (SPEC §4.2a). */
const EQUALITY_CONDITIONS: ReadonlySet<FilterCondition> = new Set(['Equal to', 'Not equal to', 'In list', 'Not in list']);

/**
 * The stored values that count, as typed: blank values are dropped, a one-value condition uses only the first, a
 * none-condition none. The Run settings show these (owner ruling F31d).
 */
export function storedFilterValues(filter: RowFilter): string[] {
  const kind = conditionValues(filter.condition);
  if (kind === 'none') return [];
  const given = kind === 'one' ? filter.values.slice(0, 1) : filter.values;
  return given.filter((v) => !isBlankText(v));
}

/**
 * The values a filter uses (SPEC §4.2a): the stored values that count; in `Equal to`, `Not equal to`, `In list` and
 * `Not in list`, each split at every semicolon, each part cleaned (SPEC §8.1) and empty parts dropped (owner ruling
 * F31d). A comma never splits, so `1,250.00` and `Smith, John` stay one value. A part equal to an earlier one, ignoring
 * case, is left out (ruling M11), so `Lloyds; Lloyds` is one value. `Contains` and `Does not contain` take a semicolon
 * as it is.
 */
export function filterValues(filter: RowFilter): string[] {
  const stored = storedFilterValues(filter);
  if (!EQUALITY_CONDITIONS.has(filter.condition)) return stored;
  const seen = new Set<string>();
  return stored
    .flatMap((value) => value.split(';').map(cleanText))
    .filter((part) => {
      const folded = part.toLowerCase();
      if (part === '' || seen.has(folded)) return false;
      seen.add(folded);
      return true;
    });
}

/**
 * The conditions that keep the rows they name (owner ruling F31c). The others (`Not equal to`, `Not in list`, `Does
 * not contain`, `Is not null`, `Is not null or empty`) exclude the rows they name.
 */
const KEEP_CONDITIONS: ReadonlySet<FilterCondition> = new Set(['Equal to', 'In list', 'Contains', 'Is null', 'Is null or empty']);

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

/** More digits than a number keeps significant digits (doubles keep about 15). */
const LONG_DIGITS = /^[0-9]{16,}$/;

/**
 * The cleaned text when it is more than 15 digits and nothing else, or null. Such text is compared as text in a filter
 * (owner ruling 2026-10-16): read as numbers, `123456789012345678` and `123456789012345679` would be equal.
 */
function longDigits(text: string): string | null {
  const cleaned = cleanText(text);
  return LONG_DIGITS.test(cleaned) ? cleaned : null;
}

/**
 * Equality of a cell with a typed value (SPEC §4.2a): the comparison rules of SPEC §8 with Threshold 0 and Ignore
 * sign off. A typed placeholder (`N/A`, `NULL`, `nil`) is compared as text, so it equals only a text cell holding the
 * same placeholder (ignoring case), never an empty cell or another placeholder spelling. When the typed value, or a
 * text cell, is more than 15 digits and nothing else, the two are compared as text: the cell equals the value only when
 * its cleaned displayed text is the cleaned typed text (owner ruling 2026-10-16).
 */
export function valueEquals(cell: Value, text: string, date1904: boolean): boolean {
  if (isPlaceholder(text)) return cell.type === 'text' && cleanText(cell.text).toLowerCase() === cleanText(text).toLowerCase();
  if (longDigits(text) !== null || (cell.type === 'text' && longDigits(cell.text) !== null)) {
    return cleanText(displayText(cell)) === cleanText(text);
  }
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

/** A filter that applies (complete, with its single column). */
interface ActiveFilter {
  filter: RowFilter;
  column: number;
}

function activeFilters(headers: readonly string[], filters: readonly RowFilter[]): ActiveFilter[] {
  return filters.flatMap((filter) => {
    const column = isComplete(headers, filter) ? filterColumn(headers, filter) : null;
    return column === null ? [] : [{ filter, column }];
  });
}

/** Builds each column's equality index once, on first use. */
function indexCache(rows: readonly { cells: Value[] }[], date1904: boolean): (column: number) => ColumnIndex {
  const indexes = new Map<number, ColumnIndex>();
  return (column) => {
    let index = indexes.get(column);
    if (!index) {
      index = new ColumnIndex(
        rows.map((row) => row.cells[column] ?? BLANK),
        date1904,
      );
      indexes.set(column, index);
    }
    return index;
  };
}

/**
 * Whether each row passes one filter. An equality condition is decided once per equality class of the column, through
 * the column's index, so a long `In list` costs one lookup per value rather than one comparison per row and value.
 */
function rowPasses(rows: readonly { cells: Value[] }[], { filter, column }: ActiveFilter, indexOf: (column: number) => ColumnIndex, date1904: boolean): boolean[] {
  if (EQUALITY_CONDITIONS.has(filter.condition)) {
    const index = indexOf(column);
    const passes = index.classPasses(filter);
    return index.classOf.map((c) => passes[c]!);
  }
  return rows.map((row) => cellPasses(row.cells[column] ?? BLANK, filter, date1904));
}

/**
 * Splits rows into kept and removed (owner ruling F31c): the complete filters are grouped by their column, and a row is
 * kept when it passes the group of every column. A row passes a column's group when it passes at least one of the
 * group's keep filters (or the group has none) and every one of its exclude filters, as the ticked items of a pivot
 * table's field do.
 */
function splitRows<R extends { cells: Value[] }>(
  rows: readonly R[],
  active: readonly ActiveFilter[],
  indexOf: (column: number) => ColumnIndex,
  date1904: boolean,
): { kept: R[]; removed: R[] } {
  const groups = new Map<number, { keeps: boolean[][]; excludes: boolean[][] }>();
  for (const entry of active) {
    let group = groups.get(entry.column);
    if (!group) {
      group = { keeps: [], excludes: [] };
      groups.set(entry.column, group);
    }
    (KEEP_CONDITIONS.has(entry.filter.condition) ? group.keeps : group.excludes).push(rowPasses(rows, entry, indexOf, date1904));
  }
  const passes = rows.map(() => true);
  for (const { keeps, excludes } of groups.values()) {
    for (let i = 0; i < rows.length; i++) {
      if (!passes[i]) continue;
      let kept = keeps.length === 0;
      for (const keep of keeps) {
        if (keep[i]) {
          kept = true;
          break;
        }
      }
      if (kept) for (const exclude of excludes) if (!exclude[i]) kept = false;
      passes[i] = kept;
    }
  }
  const kept: R[] = [];
  const removed: R[] = [];
  rows.forEach((row, i) => (passes[i] ? kept : removed).push(row));
  return { kept, removed };
}

/**
 * Splits rows into those the complete filters keep and those they remove (SPEC §4.2a, owner ruling F31c). Incomplete
 * filters are ignored.
 */
export function applyFilters<R extends { cells: Value[] }>(
  rows: readonly R[],
  headers: readonly string[],
  filters: readonly RowFilter[],
  date1904: boolean,
): { kept: R[]; removed: R[] } {
  return splitRows(rows, activeFilters(headers, filters), indexCache(rows, date1904), date1904);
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
  /** The values (after splitting at semicolons) of an `Equal to`, `Not equal to`, `In list` or `Not in list` filter that equal no cell of the column. */
  missingValues: string[];
  /** A `Contains` or `Does not contain` filter that keeps no row and whose value starts or ends with `%`, `*`, `_` or `?`. */
  wildcardHint: boolean;
}

/** One side's filters checked against its sheet as read (design §7.1, §7.2). */
export interface FilterCheck {
  /** Rows after empty rows are skipped. */
  rows: number;
  /** Rows that the complete filters keep together (owner ruling F31c). */
  kept: number;
  filters: FilterEffect[];
}

const WILDCARD_EDGE = /^[%*_?]|[%*_?]$/;

/**
 * How a cell meets a typed value of more than 15 digits and nothing else: `long` is its cleaned displayed text when
 * that is such a value (it then equals exactly that typed text), and `textOnly` says the cell is a text cell holding
 * one, which is compared as text with every typed value and so equals nothing else (owner ruling 2026-10-16).
 */
interface LongForm {
  long: string | null;
  textOnly: boolean;
}

function longFormOf(cell: Value): LongForm {
  const long = longDigits(displayText(cell));
  return { long, textOnly: long !== null && cell.type === 'text' };
}

/**
 * The key of a cell's equality class: two cells with the same key equal exactly the same typed values (`valueEquals`).
 * Matching depends only on `interpret()` and the sheet's 1904 flag, except that a typed placeholder equals only a text
 * cell holding that placeholder, so a placeholder text cell also carries its cleaned, lower-cased text; and a typed
 * value of more than 15 digits equals only cells displaying exactly it, so such a display is part of the key (a text
 * cell holding one is keyed by it alone).
 */
function equalityKey(cell: Value, form: Interpreted, { long, textOnly }: LongForm): string {
  if (textOnly) return `l:${long}`;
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
  if (long !== null) key = `${key}|l:${long}`;
  return cell.type === 'text' && isPlaceholder(cell.text) ? `${key}${cleanText(cell.text).toLowerCase()}` : key;
}

const NONE: readonly number[] = [];

function addTo(map: Map<string, number[]>, key: string, id: number): void {
  const found = map.get(key);
  if (found) found.push(id);
  else map.set(key, [id]);
}

/**
 * One column's cells grouped into equality classes, with an index from each typed value's interpreted form to the
 * classes it equals. `matches(text)` gives exactly the classes whose cells `valueEquals(cell, text)` holds for, under
 * the order of rules of SPEC §8 with Threshold 0 and Ignore sign off:
 * - a typed placeholder: the text cells holding that placeholder (ruling R3);
 * - an error: the cells with the same error (rule 1); a blank: the blank cells (rule 2);
 * - a date: the date cells with that date and the numbers whose serial is that date (rule 3);
 * - a number: the numbers equal after rounding to 10 decimal places (rule 4) and the date cells on its serial (rule 3);
 * - text: the text cells (and booleans) with the same cleaned, lower-cased text (rule 5);
 * - more than 15 digits and nothing else: the cells whose cleaned displayed text is that text, and no other cell
 *   (owner ruling 2026-10-16). A text cell holding such digits equals only that.
 * At Threshold 0 two numbers match exactly when they are equal after rounding to 10 decimal places, so a number is
 * looked up by that rounded value.
 */
class ColumnIndex {
  /** One representative cell per class, with the number of rows in it. */
  readonly classes: { cell: Value; form: Interpreted; long: LongForm; rows: number }[] = [];
  /** The class of each row, in row order. */
  readonly classOf: number[];
  private readonly byKey = new Map<string, number[]>();
  /** Number classes by the date their serial gives, built on the first typed date. */
  private bySerialDate: Map<string, number[]> | null = null;

  constructor(
    cells: readonly Value[],
    private readonly date1904: boolean,
  ) {
    const ids = new Map<string, number>();
    this.classOf = cells.map((cell) => {
      const form = interpret(cell);
      const long = longFormOf(cell);
      const key = equalityKey(cell, form, long);
      let id = ids.get(key);
      if (id === undefined) {
        id = this.classes.length;
        ids.set(key, id);
        this.classes.push({ cell, form, long, rows: 0 });
        this.indexClass(id, cell, form, long);
      }
      this.classes[id]!.rows += 1;
      return id;
    });
  }

  private indexClass(id: number, cell: Value, form: Interpreted, { long, textOnly }: LongForm): void {
    if (long !== null) addTo(this.byKey, `l:${long}`, id);
    if (textOnly) return;
    if (cell.type === 'text' && isPlaceholder(cell.text)) addTo(this.byKey, `p:${cleanText(cell.text).toLowerCase()}`, id);
    switch (form.kind) {
      case 'error':
        return addTo(this.byKey, `e:${form.error}`, id);
      case 'blank':
        return addTo(this.byKey, 'b:', id);
      case 'date':
        return addTo(this.byKey, `d:${form.date}`, id);
      case 'number':
        return addTo(this.byKey, `n:${round10(form.number)}`, id);
      case 'text':
        return addTo(this.byKey, `t:${form.text}`, id);
    }
  }

  private serialDates(): Map<string, number[]> {
    if (!this.bySerialDate) {
      this.bySerialDate = new Map();
      this.classes.forEach(({ form, long }, id) => {
        if (form.kind === 'number' && !long.textOnly) addTo(this.bySerialDate!, isoDate(serialToDate(form.number, this.date1904)), id);
      });
    }
    return this.bySerialDate;
  }

  /** The classes whose cells equal the typed value (`valueEquals`). */
  matches(text: string): readonly number[] {
    if (isPlaceholder(text)) return this.byKey.get(`p:${cleanText(text).toLowerCase()}`) ?? NONE;
    const long = longDigits(text);
    if (long !== null) return this.byKey.get(`l:${long}`) ?? NONE;
    const form = interpret({ type: 'text', text });
    switch (form.kind) {
      case 'error':
        return this.byKey.get(`e:${form.error}`) ?? NONE;
      case 'blank':
        return this.byKey.get('b:') ?? NONE;
      case 'date':
        return [...(this.byKey.get(`d:${form.date}`) ?? NONE), ...(this.serialDates().get(form.date) ?? NONE)];
      case 'number':
        return [
          ...(this.byKey.get(`n:${round10(form.number)}`) ?? NONE),
          ...(this.byKey.get(`d:${isoDate(serialToDate(form.number, this.date1904))}`) ?? NONE),
        ];
      case 'text':
        return this.byKey.get(`t:${form.text}`) ?? NONE;
    }
  }

  /** Whether each class passes an `Equal to`, `Not equal to`, `In list` or `Not in list` filter. */
  classPasses(filter: RowFilter): boolean[] {
    return this.passesFor(filter, filterValues(filter).map((value) => this.matches(value)));
  }

  /** Whether each class passes the filter, given the classes each of its values matches. */
  passesFor(filter: RowFilter, matched: readonly (readonly number[])[]): boolean[] {
    const negated = filter.condition === 'Not equal to' || filter.condition === 'Not in list';
    const passes = this.classes.map(() => negated);
    for (const ids of matched) for (const id of ids) passes[id] = !negated;
    return passes;
  }
}

/**
 * Checks one side's row filters against its sheet as read (unmerged, empty rows skipped), with no keys needed: what
 * each filter does on its own, and how many rows all the complete filters keep together (design §7.1, §7.2).
 */
export function filterCheck(sheet: Sheet, filters: readonly RowFilter[]): FilterCheck {
  const headers = headerTexts(sheet);
  const { rows } = dataRows(sheet);
  const date1904 = sheet.date1904;
  const indexOf = indexCache(rows, date1904);

  const effects = filters.map((filter): FilterEffect => {
    const effect: FilterEffect = { incomplete: null, kept: 0, missingValues: [], wildcardHint: false };
    const column = filterColumn(headers, filter);
    if (column === null) return { ...effect, incomplete: 'column' };
    if (!isComplete(headers, filter)) return { ...effect, incomplete: 'value' };
    const values = filterValues(filter);

    if (EQUALITY_CONDITIONS.has(filter.condition)) {
      const columnIndex = indexOf(column);
      const matched = values.map((value) => columnIndex.matches(value));
      const passes = columnIndex.passesFor(filter, matched);
      columnIndex.classes.forEach(({ rows: count }, id) => {
        if (passes[id]) effect.kept += count;
      });
      effect.missingValues = values.filter((_, i) => matched[i]!.length === 0);
    } else {
      for (const row of rows) if (cellPasses(row.cells[column] ?? BLANK, filter, date1904)) effect.kept += 1;
    }

    if ((filter.condition === 'Contains' || filter.condition === 'Does not contain') && effect.kept === 0) {
      effect.wildcardHint = WILDCARD_EDGE.test(cleanText(values[0]!));
    }
    return effect;
  });

  return { rows: rows.length, kept: splitRows(rows, activeFilters(headers, filters), indexOf, date1904).kept.length, filters: effects };
}

/** The most suggestions a Value control lists (design §8.3). */
const MAX_SUGGESTIONS = 200;

/**
 * A number's exact value as filter text: its shortest exact form, as in keys, or, when that would be more than 15
 * digits and nothing else (which a filter compares as text), scientific notation such as `1.2345678901234568E+17`.
 * Either reads back as exactly that number (SPEC §8.2).
 */
function exactNumberText(n: number): string {
  const exact = numberToKeyText(n);
  return longDigits(exact) === null ? exact : n.toExponential().toUpperCase();
}

/**
 * The text a filter value control offers for a class of cells (ruling R16): the displayed text when it equals the
 * cell under the filter equality; otherwise the exact value, so that choosing it keeps the cell's rows. A number is
 * written in its shortest exact form (as in keys), or, when that would be more than 15 digits and nothing else (which a
 * filter compares as text), in scientific notation, such as `1.2345678901234568E+17`; a date cell whose displayed
 * text is not date-like is written as `dd/mm/yyyy` (or, for Excel's 29/02/1900, as its serial).
 */
function suggestionText(cell: Value, form: Interpreted, date1904: boolean): string {
  const shown = cleanText(displayText(cell));
  if (valueEquals(cell, shown, date1904)) return shown;
  if (form.kind === 'number') return exactNumberText(form.number);
  if (form.kind === 'date' && cell.type === 'date') {
    const day = datePartText(cell);
    // Excel's 29/02/1900 (serial 60) is no date of §8.3, so only its serial equals it.
    return valueEquals(cell, day, date1904) ? day : numberToKeyText(cell.serial);
  }
  return shown;
}

/**
 * The values a filter on this column can suggest (design §8.3): the distinct displayed texts of the column as read
 * (unmerged, empty rows skipped), with how many rows hold each. Values equal under the comparison rules are listed
 * once, under the text of their first row, grouped like `filterCheck`'s equality classes (their `interpret()` form,
 * with a placeholder kept apart by its text, ruling R3, and a text cell of more than 15 digits and nothing else kept
 * apart by that text). A number whose displayed text would not equal it (a rounded display, for example) is offered as
 * its exact value (ruling R16). Numbers equal under the comparison rules (the same value after rounding to 10 decimal
 * places) are listed once, whatever their display, with their rows added up (owner ruling 2026-10-16): under the text
 * of their first row when every one of them equals it, else under the first of their texts that they all equal, else
 * under their exact value. They are never merged with dates. Classes offered under the same text are listed once with
 * their rows added up. Empty cells and cells holding only spaces are left out; `N/A`, `NULL` and `nil`
 * are offered as written (ruling R4). Ordered by count, then by text ignoring case; at most 200.
 */
export function columnSuggestions(sheet: Sheet, header: string): { value: string; rows: number }[] {
  const columns = findHeaderColumns(headerTexts(sheet), header);
  if (columns.length !== 1) return [];
  const column = columns[0]!;
  const cells = dataRows(sheet)
    .rows.map((row) => row.cells[column] ?? BLANK)
    .filter((cell) => !isEmptyCell(cell));
  const date1904 = sheet.date1904;
  type Class = ColumnIndex['classes'][number];
  // Classes in order of their first row; number classes equal under the comparison rules (the same value after
  // rounding to 10 decimal places) form one group, whatever their display. A text cell of more than 15 digits and
  // nothing else is compared as text, so it stays apart.
  const groups: { members: Class[]; number: number | null }[] = [];
  const byNumber = new Map<number, Class[]>();
  for (const entry of new ColumnIndex(cells, date1904).classes) {
    if (entry.form.kind !== 'number' || entry.long.textOnly) {
      groups.push({ members: [entry], number: null });
      continue;
    }
    const value = round10(entry.form.number);
    const members = byNumber.get(value);
    if (members) members.push(entry);
    else {
      byNumber.set(value, [entry]);
      groups.push({ members: byNumber.get(value)!, number: entry.form.number });
    }
  }
  const byText = new Map<string, { value: string; rows: number }>();
  for (const { members, number } of groups) {
    // The first row's text, else the first member's text that every member equals, else the exact value of the first
    // row, which every member equals (a display of more than 15 digits equals only itself, so the first row's text may
    // not do).
    const equalsAll = (text: string) => members.every(({ cell }) => valueEquals(cell, text, date1904));
    const texts = members.map(({ cell, form }) => suggestionText(cell, form, date1904));
    const value = members.length === 1 || number === null ? texts[0]! : (texts.find(equalsAll) ?? exactNumberText(number));
    const rows = members.reduce((sum, entry) => sum + entry.rows, 0);
    const found = byText.get(value);
    if (found) found.rows += rows;
    else byText.set(value, { value, rows });
  }
  const textOrder = (a: string, b: string) => {
    const x = a.toLowerCase();
    const y = b.toLowerCase();
    return x < y ? -1 : x > y ? 1 : 0;
  };
  return [...byText.values()].sort((a, b) => b.rows - a.rows || textOrder(a.value, b.value)).slice(0, MAX_SUGGESTIONS);
}
