/**
 * The results model (SPEC §9) built from prepared data (SPEC §4.7 steps 5 to 7): duplicate handling (§6.6),
 * aggregation (§7) and comparison (§8), giving row statuses, Groups, the results grid, exceptions, the duplicate keys
 * with their handling, the data issues and the summary counts.
 */
import { aggregate } from './aggregate';
import { valuesMatch } from './compare';
import { applyDuplicateHandling, type DuplicateNotePart, type HandledDuplicateKey, type RowChoice } from './duplicates';
import type { PreparedData, PreparedRow, PreparedSide } from './prepare';
import type { DataIssue, DataIssueType, Setup, Side, Value } from './types';

export type KeyStatus = 'Found' | 'Only in Comparison' | 'Only in Reference';
/** The status of a source row (SPEC §8.5). */
export type RowStatus = KeyStatus | 'Duplicate (excluded)' | 'Duplicate (not used)';

export interface ResultRow extends PreparedRow {
  status: RowStatus;
}

/** On a side set to Aggregate by key, the rows that share a composite key, reduced to one value per compare column. */
export interface Group {
  compositeKey: string;
  /** The displayed key of the Group's first row (SPEC §6.2). */
  displayedKey: string;
  /** Source rows, in source row order: the drill-down of every aggregated value (SPEC §7). */
  rows: number[];
  /** Aggregated values, in Compare Pairs order. */
  values: Value[];
}

export interface ResultsSide extends Omit<PreparedSide, 'rows'> {
  rows: ResultRow[];
  /** The Groups of an aggregated side, in source order of their first row; null on a side that is not aggregated. */
  groups: Group[] | null;
}

export interface GridColumn {
  /** The Comparison header of the Compare Pair. */
  column: string;
  /** Null when the key is `Only in Comparison`. */
  reference: Value | null;
  comparison: Value;
  /** Null when the key is `Only in Comparison`. */
  match: boolean | null;
}

/** A row of the results grid (SPEC §9.2): one per Comparison key that is `Found` or `Only in Comparison`. */
export interface GridRow {
  compositeKey: string;
  /** The displayed key of the Comparison side. */
  key: string;
  keyStatus: 'Found' | 'Only in Comparison';
  duplicateNote: string;
  /** The parts of the Duplicate Note, Comparison first, for the UI to word with side labels (decision F26). */
  duplicateNoteParts: DuplicateNotePart[];
  allMatch: boolean | 'Only in Comparison';
  columns: GridColumn[];
  /** The source rows that make up each side's values (the drill-down, SPEC §9.2). */
  sourceRows: { comparison: number[]; reference: number[] };
}

/** A key with the status `Only in Reference` (SPEC §9.3 Exceptions). */
export interface ExceptionRow {
  compositeKey: string;
  key: string;
  sourceRows: number[];
  /** The Reference compare values, labelled with the Compare Pair's Comparison header (convention C14). */
  values: { column: string; reference: Value }[];
}

export interface SideSummary {
  /** Source rows, after skipping empty rows and before row filters. */
  sourceRows: number;
  /** Rows the side's row filters removed (F31). */
  filteredOutRows: number;
  /** This side's `Only in …` keys that match only rows the row filters removed from the other side (design §7.3). */
  strandedKeys: number;
  /** Rows or Groups compared: `Found` keys plus this side's `Only in …` keys (convention C12). */
  comparedRows: number;
  /** Keys that repeat on this side, and all their rows on this side. */
  duplicateKeys: number;
  duplicateRows: number;
  /** Hidden and filtered rows, which are included like any other row (SPEC §3). */
  hiddenRows: number;
}

/** The counts of the Summary panel (SPEC §9.1). */
export interface Summary {
  comparison: SideSummary;
  reference: SideSummary;
  found: number;
  onlyInComparison: number;
  onlyInReference: number;
  duplicateExcludedKeys: number;
  duplicateNotUsedRows: number;
  /** FALSE results per compare column, keyed by the Comparison header, in Compare Pairs order. */
  mismatchesByColumn: Record<string, number>;
  /** Keys where All Match is FALSE. */
  allMatchFalse: number;
  /** Data issues per type; types with no issue are left out. */
  dataIssuesByType: Partial<Record<DataIssueType, number>>;
}

/** Everything the results screens and the export show (SPEC §9). */
export interface Results {
  setup: Setup;
  /** The Comparison headers of the Compare Pairs, in table order: the `<Column>` of the grid. */
  compareColumns: string[];
  comparison: ResultsSide;
  reference: ResultsSide;
  grid: GridRow[];
  exceptions: ExceptionRow[];
  duplicates: HandledDuplicateKey[];
  dataIssues: DataIssue[];
  summary: Summary;
}

/** What one side brings to the comparison for a composite key: one row, or one Group. */
interface Unit {
  displayedKey: string;
  rows: number[];
  values: Value[];
  /** The source row that orders the key: its first row on this side. */
  order: number;
  note: string | null;
  notePart: DuplicateNotePart | null;
}

/** The rows or Groups of a side that take part in the comparison, by composite key, in source order. */
function unitsOf(side: PreparedSide, setup: Setup, excluded: Set<string>, choices: Map<string, RowChoice>): Map<string, Unit> {
  const units = new Map<string, Unit>();
  for (const row of side.rows) {
    const key = row.compositeKey;
    if (excluded.has(key)) continue;
    const unit = units.get(key);
    if (side.aggregated) {
      if (unit) {
        unit.rows.push(row.row);
      } else {
        units.set(key, { displayedKey: row.displayedKey, rows: [row.row], values: [], order: row.row, note: null, notePart: null });
      }
      continue;
    }
    const choice = choices.get(key);
    if (choice) {
      if (unit) continue;
      const used = side.rows.find((candidate) => candidate.row === choice.used)!;
      units.set(key, { displayedKey: used.displayedKey, rows: [used.row], values: used.values, order: row.row, note: choice.note, notePart: choice.part });
    } else {
      units.set(key, { displayedKey: row.displayedKey, rows: [row.row], values: row.values, order: row.row, note: null, notePart: null });
    }
  }
  if (side.aggregated) {
    const byRow = new Map(side.rows.map((row) => [row.row, row]));
    for (const unit of units.values()) {
      unit.values = setup.comparePairs.map((pair, i) =>
        aggregate(
          unit.rows.map((row) => byRow.get(row)!.values[i]!),
          pair.function ?? 'Count',
        ),
      );
    }
  }
  return units;
}

function countBy<T>(items: readonly T[], keyOf: (item: T) => string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of items) counts[keyOf(item)] = (counts[keyOf(item)] ?? 0) + 1;
  return counts;
}

/**
 * Builds the results of a run from its prepared data, once the user has confirmed any duplicates (SPEC §4.7 steps 5
 * to 7): applies duplicate handling, aggregates each side set to Aggregate by key, and compares every key.
 */
export function buildResults(setup: Setup, prepared: PreparedData): Results {
  const handling = applyDuplicateHandling(setup, prepared);
  const { excludedKeys, choices } = handling;
  const comparisonUnits = unitsOf(prepared.comparison, setup, excludedKeys, choices.comparison);
  const referenceUnits = unitsOf(prepared.reference, setup, excludedKeys, choices.reference);
  const compareColumns = prepared.comparison.compareColumns.map((c) => prepared.comparison.headers[c]!);
  const settings = { threshold: setup.threshold, ignoreSign: setup.ignoreSign };

  const grid: GridRow[] = [];
  for (const [key, unit] of [...comparisonUnits].sort(([, a], [, b]) => a.order - b.order)) {
    const reference = referenceUnits.get(key);
    const notes = [unit.note, reference?.note].filter((note): note is string => note !== null && note !== undefined);
    const columns: GridColumn[] = compareColumns.map((column, i) => {
      const comparison = unit.values[i]!;
      if (!reference) return { column, reference: null, comparison, match: null };
      const match = valuesMatch(
        { value: reference.values[i]!, date1904: prepared.reference.date1904 },
        { value: comparison, date1904: prepared.comparison.date1904 },
        settings,
      );
      return { column, reference: reference.values[i]!, comparison, match };
    });
    grid.push({
      compositeKey: key,
      key: unit.displayedKey,
      keyStatus: reference ? 'Found' : 'Only in Comparison',
      duplicateNote: notes.join('; '),
      duplicateNoteParts: [unit.notePart, reference?.notePart].filter((part): part is DuplicateNotePart => part !== null && part !== undefined),
      allMatch: reference ? columns.every((column) => column.match) : 'Only in Comparison',
      columns,
      sourceRows: { comparison: unit.rows, reference: reference?.rows ?? [] },
    });
  }

  const exceptions: ExceptionRow[] = [...referenceUnits]
    .filter(([key]) => !comparisonUnits.has(key))
    .sort(([, a], [, b]) => a.order - b.order)
    .map(([key, unit]) => ({
      compositeKey: key,
      key: unit.displayedKey,
      sourceRows: unit.rows,
      values: compareColumns.map((column, i) => ({ column, reference: unit.values[i]! })),
    }));

  const keyStatus = (key: string): KeyStatus =>
    comparisonUnits.has(key) ? (referenceUnits.has(key) ? 'Found' : 'Only in Comparison') : 'Only in Reference';
  const resultsSide = (side: PreparedSide, units: Map<string, Unit>, sideChoices: Map<string, RowChoice>): ResultsSide => {
    const notUsed = new Set([...sideChoices.values()].flatMap((choice) => choice.notUsed));
    const rows = side.rows.map((row): ResultRow => {
      let status: RowStatus;
      if (excludedKeys.has(row.compositeKey)) status = 'Duplicate (excluded)';
      else if (notUsed.has(row.row)) status = 'Duplicate (not used)';
      else status = keyStatus(row.compositeKey);
      return { ...row, status };
    });
    const groups = side.aggregated
      ? [...units].map(([compositeKey, unit]) => ({ compositeKey, displayedKey: unit.displayedKey, rows: unit.rows, values: unit.values }))
      : null;
    return { ...side, rows, groups };
  };
  const comparison = resultsSide(prepared.comparison, comparisonUnits, choices.comparison);
  const reference = resultsSide(prepared.reference, referenceUnits, choices.reference);

  const found = grid.filter((row) => row.keyStatus === 'Found');
  const onlyKeys = {
    comparison: grid.filter((row) => row.keyStatus === 'Only in Comparison').map((row) => row.compositeKey),
    reference: exceptions.map((row) => row.compositeKey),
  };
  const sideSummary = (side: ResultsSide, name: Side, onlyHere: number): SideSummary => {
    const repeating = handling.duplicates.filter((key) => key.repeatsOn.includes(name));
    const pick = name === 'Comparison' ? 'comparison' : 'reference';
    const stranded = new Set(side.strandedKeys);
    return {
      sourceRows: side.sourceRows,
      filteredOutRows: side.filteredOutRows.length,
      strandedKeys: onlyKeys[pick].filter((key) => stranded.has(key)).length,
      comparedRows: found.length + onlyHere,
      duplicateKeys: repeating.length,
      duplicateRows: repeating.reduce((total, key) => total + key.rows[pick].length, 0),
      hiddenRows: side.hiddenRows.length,
    };
  };
  const onlyInComparison = grid.length - found.length;
  const summary: Summary = {
    comparison: sideSummary(comparison, 'Comparison', onlyInComparison),
    reference: sideSummary(reference, 'Reference', exceptions.length),
    found: found.length,
    onlyInComparison,
    onlyInReference: exceptions.length,
    duplicateExcludedKeys: excludedKeys.size,
    duplicateNotUsedRows: [...comparison.rows, ...reference.rows].filter((row) => row.status === 'Duplicate (not used)').length,
    mismatchesByColumn: Object.fromEntries(
      compareColumns.map((column, i) => [column, found.filter((row) => row.columns[i]!.match === false).length]),
    ),
    allMatchFalse: found.filter((row) => row.allMatch === false).length,
    dataIssuesByType: countBy(prepared.dataIssues, (issue) => issue.type),
  };

  return {
    setup,
    compareColumns,
    comparison,
    reference,
    grid,
    exceptions,
    duplicates: handling.duplicates,
    dataIssues: prepared.dataIssues,
    summary,
  };
}
