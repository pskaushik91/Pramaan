/**
 * Validation (SPEC §4.8) of the pairing tables, the settings and aggregation. The file, sheet and header row checks
 * are made when the sheets are read (`loadSheets`). Every failure names the table (or sheet), the row and the
 * problem, and every failure is returned at once.
 */
import { needsNumbers } from './aggregate';
import { conditionValues, filterValues } from './filters';
import { numberOf } from './numeric';
import { headerTexts, unmergeAndFill } from './sheet';
import { findHeaderColumns, normaliseHeader } from './text';
import type { KeyPair, RowFilter, Setup, Side, ValidationFailure, ValidationTable } from './types';
import type { Sheet } from './workbook';

type Pick = 'comparison' | 'reference';
const SIDES: readonly [Side, Pick][] = [
  ['Comparison', 'comparison'],
  ['Reference', 'reference'],
];

function isMissing(header: string | null): header is null {
  return header === null || normaliseHeader(header) === '';
}

/**
 * Validates a Setup against the sheets that could be read. A side whose sheet is `null` (its file can't be read,
 * its sheet is missing or its row 1 fails the header row checks) has already failed, so its headers are not looked
 * up and no "not in row 1" failure is reported for it (phase 0 ruling R2).
 *
 * Failures come in table order: Key Pairs, Compare Pairs, Row filters (Comparison, then Reference), then the aggregation
 * checks and Settings.
 */
export function validateSetup(setup: Setup, sheets: { comparison: Sheet | null; reference: Sheet | null }): ValidationFailure[] {
  const headers = {
    comparison: sheets.comparison ? headerTexts(sheets.comparison) : null,
    reference: sheets.reference ? headerTexts(sheets.reference) : null,
  };
  const failures: ValidationFailure[] = [];
  const tables: [ValidationTable, readonly KeyPair[]][] = [
    ['Key Pairs', setup.keyPairs],
    ['Compare Pairs', setup.comparePairs],
  ];

  for (const [table, pairs] of tables) {
    if (pairs.length === 0) {
      const pairName = table === 'Key Pairs' ? 'Key Pair' : 'Compare Pair';
      failures.push({
        problem: table === 'Key Pairs' ? 'no-key-pair' : 'no-compare-pair',
        table,
        message: `${table}: add at least one ${pairName}.`,
      });
    }
    pairs.forEach((pair, i) => {
      const row = i + 1;
      for (const [side, pick] of SIDES) {
        const header = pair[pick];
        if (isMissing(header)) {
          failures.push({
            problem: 'pair-missing-header',
            table,
            row,
            message: `${table} row ${row}: choose a ${side} header. Every pair needs a Comparison header and a Reference header.`,
          });
          continue;
        }
        const sheet = sheets[pick];
        const sheetHeaders = headers[pick];
        if (!sheet || !sheetHeaders) continue;
        const columns = findHeaderColumns(sheetHeaders, header);
        if (columns.length === 0) {
          failures.push({
            problem: 'header-not-found',
            table,
            row,
            header,
            message: `${table} row ${row}: the ${side} header ${header} is not in row 1 of the ${side} sheet ${sheet.name}.`,
          });
        } else if (columns.length > 1) {
          failures.push({
            problem: 'header-ambiguous',
            table,
            row,
            header,
            message: `${table} row ${row}: the ${side} header ${header} appears more than once in row 1 of the ${side} sheet ${sheet.name}, so the column is ambiguous.`,
          });
        }
      }
    });
    // A header used again on the same side of a table: reported once per header and side, on the row that repeats it.
    for (const [side, pick] of SIDES) {
      const firstRow = new Map<string, number>();
      const reported = new Set<string>();
      pairs.forEach((pair, i) => {
        const header = pair[pick];
        if (isMissing(header)) return;
        const normalised = normaliseHeader(header);
        const first = firstRow.get(normalised);
        if (first === undefined) {
          firstRow.set(normalised, i + 1);
        } else if (!reported.has(normalised)) {
          reported.add(normalised);
          failures.push({
            problem: 'header-repeated-in-table',
            table,
            row: i + 1,
            header,
            message: `${table} row ${i + 1}: the ${side} header ${header} is already used in ${table} row ${first}. A header can be used only once on each side of a table.`,
          });
        }
      });
    }
  }

  // A header used in both tables on the same side: reported once, on the Compare Pairs row, naming the Key Pairs row.
  for (const [side, pick] of SIDES) {
    const keyRows = new Map<string, number>();
    setup.keyPairs.forEach((pair, i) => {
      const header = pair[pick];
      if (!isMissing(header) && !keyRows.has(normaliseHeader(header))) keyRows.set(normaliseHeader(header), i + 1);
    });
    const reported = new Set<string>();
    setup.comparePairs.forEach((pair, i) => {
      const header = pair[pick];
      if (isMissing(header)) return;
      const normalised = normaliseHeader(header);
      const keyRow = keyRows.get(normalised);
      if (keyRow === undefined || reported.has(normalised)) return;
      reported.add(normalised);
      failures.push({
        problem: 'header-in-both-tables',
        table: 'Compare Pairs',
        row: i + 1,
        header,
        message: `Compare Pairs row ${i + 1}: the ${side} header ${header} is also used in Key Pairs row ${keyRow}. A column can't be both a key column and a compare column.`,
      });
    });
  }

  for (const [side, pick] of SIDES) {
    const sheet = sheets[pick];
    const sheetHeaders = headers[pick];
    if (!sheet || !sheetHeaders) continue;
    setup[pick].filters.forEach((filter, i) => {
      const failure = filterFailure(filter, i + 1, side, sheet.name, sheetHeaders);
      if (failure) failures.push(failure);
    });
  }

  failures.push(...aggregationFailures(setup, sheets));

  if (!Number.isFinite(setup.threshold) || setup.threshold < 0) {
    failures.push({ problem: 'threshold-invalid', table: 'Settings', message: 'Settings: Threshold must be a number of 0 or more.' });
  }
  return failures;
}

/**
 * The Row filters check of one filter (SPEC §4.8, F31): at most one failure, the first that applies of a missing
 * column, a column that is not in row 1 or appears there more than once, and a missing value. Only the filter's own
 * column is looked up; it may also be used in a pair.
 */
function filterFailure(filter: RowFilter, row: number, side: Side, sheetName: string, headers: readonly string[]): ValidationFailure | null {
  const prefix = `Row filters, ${side} filter ${row}:`;
  const base = { table: 'Row filters' as const, row, side };
  if (isMissing(filter.column)) return { problem: 'filter-missing-column', ...base, message: `${prefix} choose a column.` };
  const header = filter.column;
  const columns = findHeaderColumns(headers, header);
  if (columns.length === 0) {
    return { problem: 'header-not-found', ...base, header, message: `${prefix} the column ${header} is not in row 1 of ${sheetName}.` };
  }
  if (columns.length > 1) {
    return {
      problem: 'header-ambiguous',
      ...base,
      header,
      message: `${prefix} the column ${header} appears more than once in row 1 of ${sheetName}.`,
    };
  }
  const kind = conditionValues(filter.condition);
  if (kind !== 'none' && filterValues(filter).length === 0) {
    const what = kind === 'list' ? 'at least one value' : 'a value';
    return { problem: 'filter-missing-value', ...base, message: `${prefix} enter ${what} for ${filter.condition}.` };
  }
  return null;
}

/**
 * The aggregation checks (SPEC §4.8), made only when at least one side is set to Aggregate by key: every Compare Pair
 * has an aggregation function, and a Sum, Min, Max or Avg column on each aggregated side holds at least one value
 * that can be read as a number (SPEC §8.2). Count needs no numbers.
 */
function aggregationFailures(setup: Setup, sheets: { comparison: Sheet | null; reference: Sheet | null }): ValidationFailure[] {
  const aggregated = SIDES.filter(([, pick]) => setup[pick].aggregation === 'Aggregate by key');
  if (aggregated.length === 0) return [];
  const failures: ValidationFailure[] = [];
  const filled = new Map<Pick, ReturnType<typeof unmergeAndFill>>();
  setup.comparePairs.forEach((pair, i) => {
    const row = i + 1;
    if (pair.function === null) {
      const header = pair.comparison ?? pair.reference ?? '';
      failures.push({
        problem: 'aggregation-function-missing',
        table: 'Compare Pairs',
        row,
        ...(header ? { header } : {}),
        message: `Compare Pairs row ${row}${header ? ` (${header})` : ''}: choose an aggregation function. A side is set to Aggregate by key, so every Compare Pair needs one.`,
      });
      return;
    }
    if (!needsNumbers(pair.function)) return;
    for (const [side, pick] of aggregated) {
      const header = pair[pick];
      const sheet = sheets[pick];
      if (isMissing(header) || !sheet) continue;
      const columns = findHeaderColumns(headerTexts(sheet), header);
      if (columns.length !== 1) continue; // reported as not found or ambiguous
      if (!filled.has(pick)) filled.set(pick, unmergeAndFill(sheet));
      const column = columns[0]!;
      const hasNumber = filled.get(pick)!.slice(1).some((cells) => numberOf(cells[column]!) !== null);
      if (!hasNumber) {
        failures.push({
          problem: 'aggregation-needs-numbers',
          table: 'Compare Pairs',
          row,
          header,
          message: `Compare Pairs row ${row}: ${pair.function} needs numbers, but the ${side} column ${header} holds none. Choose Count, or a column with numbers.`,
        });
      }
    }
  });
  return failures;
}
