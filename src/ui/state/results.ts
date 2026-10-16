/**
 * The results screens' view logic (SPEC §9.1–9.3), as pure functions over the engine's results model: the Summary
 * panel's lines, the results grid's display text, highlights and filters, the drill-down, and the rows of the
 * Duplicates, Exceptions and Data issues sections. The engine has already done every comparison; nothing here applies
 * a comparison rule. Kept free of React and the DOM so Node tests can run it.
 *
 * Text that describes one side's data names the side by its label (decision F26): every function that writes such
 * text takes the labels, short ones for the screen (`screenLabels`) and full ones for the export (`sideLabels`).
 * Column ids, filters and highlights stay keyed on the role and the status, never on a label.
 */
import {
  displayText,
  hasFilters,
  storedFilterValues,
  type AggregationFunction,
  type DataIssueType,
  type GridRow,
  type Results,
  type RowFilter,
  type RowStatus,
  type Side,
  type Value,
} from '../../engine';
import { duplicateNoteText, labelOf, onlyInText, rowStatusText, type SideLabels } from './labels';
import { formatCount } from './messages';

/** A finished run as the results screens get it: the results and when Run was clicked (ms since the epoch). */
export interface RunView {
  results: Results;
  ranAt: number;
}

const sides = ['Comparison', 'Reference'] as const;
const pickOf = (side: Side) => (side === 'Comparison' ? 'comparison' : 'reference');

// ---- Summary panel (SPEC §9.1) --------------------------------------------------------------------------------

export interface SummaryLine {
  label: string;
  value: string;
  /** A sub-line of the line before it (F31): shown indented under it, and written `<that line>, <this line>` in the export. */
  sub?: true;
}

/**
 * A row filter as the Run settings word it (F31, SPEC §7.4): `<column> <condition>`, then ` <value>` or ` <v1>; <v2>`.
 * The values are shown as stored, so `Equal to Barclays; Deutsche Bank` reads as typed (owner ruling F31d).
 */
export function filterText(filter: RowFilter): string {
  const values = storedFilterValues(filter);
  return `${filter.column ?? ''} ${filter.condition}${values.length > 0 ? ` ${values.join('; ')}` : ''}`;
}

export interface SideCounts {
  side: Side;
  /** The side's label (decision F26), heading its counts. */
  label: string;
  lines: SummaryLine[];
}

export interface PairLine {
  comparison: string;
  reference: string;
  /** The aggregation function; null when no side is aggregated (the column shows no function). */
  function: AggregationFunction | null;
}

export interface SummaryModel {
  rowCounts: SideCounts[];
  keyCounts: SummaryLine[];
  mismatches: SummaryLine[];
  allMatchFalse: string;
  /** Data issue counts by type, in SPEC §8.6 order; empty when the run has none. */
  dataIssues: SummaryLine[];
  hiddenRowsNote: string;
  settings: {
    files: SummaryLine[];
    keyPairs: PairLine[];
    comparePairs: PairLine[];
    /** The row filters of both sides, Comparison first, each numbered within its side (F31); empty without filters. */
    filters: { side: Side; number: number; text: string }[];
    sides: SummaryLine[];
    shared: SummaryLine[];
    ranAt: string;
  };
}

/** Data issue types in the order of the SPEC §8.6 table. */
export const DATA_ISSUE_TYPES: readonly DataIssueType[] = [
  'Non-numeric value in aggregated column',
  'Excel error value',
  'Formula without cached value',
  'Blank key',
  'Partly blank key',
  'Long numeric ID',
  'Merged cell in compare column',
  'Possible decimal comma',
];

const two = (n: number) => String(n).padStart(2, '0');

/** The date and time of a run as `dd/mm/yyyy hh:mm`, in the browser's local time. */
export function formatRunTime(ms: number): string {
  const at = new Date(ms);
  return `${two(at.getDate())}/${two(at.getMonth() + 1)}/${at.getFullYear()} ${two(at.getHours())}:${two(at.getMinutes())}`;
}

/** A number as the Summary shows it (Threshold): its shortest form, without a thousands separator. */
const numberText = (n: number) => String(n);

export function summaryModel(run: RunView, labels: SideLabels): SummaryModel {
  const { results, ranAt } = run;
  const { summary, setup } = results;
  const aggregating = setup.comparison.aggregation === 'Aggregate by key' || setup.reference.aggregation === 'Aggregate by key';

  const filtered = hasFilters(setup);

  const rowCounts = sides.map((side): SideCounts => {
    const counts = summary[pickOf(side)];
    const aggregated = setup[pickOf(side)].aggregation === 'Aggregate by key';
    return {
      side,
      label: labelOf(side, labels),
      lines: [
        { label: 'Source rows', value: formatCount(counts.sourceRows) },
        ...(filtered ? [{ label: 'Removed by row filters', value: formatCount(counts.filteredOutRows) }] : []),
        { label: aggregated ? 'Groups compared' : 'Rows compared', value: formatCount(counts.comparedRows) },
        { label: 'Duplicate keys', value: formatCount(counts.duplicateKeys) },
        { label: 'Duplicate rows', value: formatCount(counts.duplicateRows) },
        { label: filtered ? 'Hidden or filtered in Excel' : 'Hidden or filtered rows', value: formatCount(counts.hiddenRows) },
      ],
    };
  });

  const hidden = summary.comparison.hiddenRows + summary.reference.hiddenRows;
  const hiddenRowsNote = filtered
    ? hidden === 0
      ? 'Neither sheet has rows hidden or filtered in Excel. The row filters were then applied.'
      : `Rows hidden or filtered in Excel were included (${labels.comparison}: ${formatCount(summary.comparison.hiddenRows)}, ${labels.reference}: ${formatCount(summary.reference.hiddenRows)} hidden or filtered). The row filters were then applied.`
    : hidden === 0
      ? 'All rows were included, whether hidden or filtered. Neither sheet has hidden or filtered rows.'
      : `All rows were included, whether hidden or filtered (${labels.comparison}: ${formatCount(summary.comparison.hiddenRows)}, ${labels.reference}: ${formatCount(summary.reference.hiddenRows)} hidden or filtered).`;

  /** The line under an `Only in …` line (F31): its keys that match only rows the row filters removed from the other side. */
  const strandedLine = (side: Side, count: number): SummaryLine[] =>
    count > 0
      ? [{ label: `of which match rows the row filters removed from ${labelOf(side === 'Comparison' ? 'Reference' : 'Comparison', labels)}`, value: formatCount(count), sub: true }]
      : [];

  const pairLine = (pair: { comparison: string | null; reference: string | null }, fn: AggregationFunction | null): PairLine => ({
    comparison: pair.comparison ?? '',
    reference: pair.reference ?? '',
    function: aggregating ? fn : null,
  });

  return {
    rowCounts,
    keyCounts: [
      { label: 'Found', value: formatCount(summary.found) },
      { label: onlyInText(labels.comparison), value: formatCount(summary.onlyInComparison) },
      ...strandedLine('Comparison', summary.comparison.strandedKeys),
      { label: onlyInText(labels.reference), value: formatCount(summary.onlyInReference) },
      ...strandedLine('Reference', summary.reference.strandedKeys),
      { label: 'Keys Duplicate (excluded)', value: formatCount(summary.duplicateExcludedKeys) },
      { label: 'Rows Duplicate (not used)', value: formatCount(summary.duplicateNotUsedRows) },
    ],
    mismatches: results.compareColumns.map((column) => ({ label: column, value: formatCount(summary.mismatchesByColumn[column] ?? 0) })),
    allMatchFalse: formatCount(summary.allMatchFalse),
    dataIssues: DATA_ISSUE_TYPES.filter((type) => summary.dataIssuesByType[type]).map((type) => ({
      label: type,
      value: formatCount(summary.dataIssuesByType[type]!),
    })),
    hiddenRowsNote,
    settings: {
      files: [
        { label: 'Comparison file', value: setup.comparison.file },
        { label: 'Comparison sheet', value: setup.comparison.sheet },
        { label: 'Reference file', value: setup.reference.file },
        { label: 'Reference sheet', value: setup.reference.sheet },
      ],
      keyPairs: setup.keyPairs.map((pair) => pairLine(pair, null)),
      comparePairs: setup.comparePairs.map((pair) => pairLine(pair, pair.function)),
      filters: sides.flatMap((side) => setup[pickOf(side)].filters.map((filter, i) => ({ side, number: i + 1, text: filterText(filter) }))),
      sides: [
        { label: 'Aggregation: Comparison', value: setup.comparison.aggregation },
        { label: 'Aggregation: Reference', value: setup.reference.aggregation },
        { label: 'Duplicate handling: Comparison', value: setup.comparison.duplicateHandling },
        { label: 'Duplicate handling: Reference', value: setup.reference.duplicateHandling },
      ],
      shared: [
        { label: 'Threshold', value: numberText(setup.threshold) },
        { label: 'Ignore sign', value: setup.ignoreSign ? 'On' : 'Off' },
      ],
      ranAt: formatRunTime(ranAt),
    },
  };
}

// ---- Results grid (SPEC §9.2) -------------------------------------------------------------------------------

export type Highlight = 'false' | 'only-in-comparison' | null;

/** The text of a grid cell: an original value as displayed, or empty for a blank or a missing value. */
export const valueText = (value: Value | null): string => (value ? displayText(value) : '');

export const matchText = (match: boolean | null): string => (match === null ? '' : match ? 'TRUE' : 'FALSE');

export const allMatchText = (row: GridRow, labels: SideLabels): string =>
  row.allMatch === 'Only in Comparison' ? onlyInText(labels.comparison) : row.allMatch ? 'TRUE' : 'FALSE';

/**
 * The highlighted cells of a grid row, keyed by column id (SPEC §9.2): a FALSE All Match or Match, and a compared
 * value that is itself FALSE (Phase 5 decision F6), are light red; the Key Status and All Match of a key only on the
 * Comparison side are light amber. Amber follows the status, never the text a cell shows (decision F26), so a value
 * or a side label that reads `Only in Comparison` is never amber.
 */
export function gridRowHighlights(row: GridRow): Record<string, Exclude<Highlight, null>> {
  const highlights: Record<string, Exclude<Highlight, null>> = {};
  if (row.keyStatus === 'Only in Comparison') {
    highlights['Key Status'] = 'only-in-comparison';
    highlights['All Match'] = 'only-in-comparison';
  } else if (row.allMatch === false) {
    highlights['All Match'] = 'false';
  }
  for (const column of row.columns) {
    if (valueText(column.reference) === 'FALSE') highlights[`${column.column}_Reference`] = 'false';
    if (valueText(column.comparison) === 'FALSE') highlights[`${column.column}_Comparison`] = 'false';
    if (column.match === false) highlights[`${column.column}_Match`] = 'false';
  }
  return highlights;
}

/** The highlight of a row's Key Status in the Annotated Comparison sheet (SPEC §9.4): light amber for a key only on the Comparison side. */
export const rowStatusHighlight = (status: RowStatus): Highlight => (status === 'Only in Comparison' ? 'only-in-comparison' : null);

/**
 * The grid's columns, left to right (SPEC §9.2): a stable id, which names the side by its role, and the header shown,
 * which names it by its label (decision F26): `<Column>_<Reference side label>`, `<Column>_<Comparison side label>`,
 * `<Column>_Match`.
 */
export function gridColumns(compareColumns: readonly string[], labels: SideLabels): { id: string; header: string }[] {
  const plain = (id: string) => ({ id, header: id });
  return [
    plain('Key'),
    plain('Key Status'),
    plain('Duplicate Note'),
    plain('All Match'),
    ...compareColumns.flatMap((column) => [
      { id: `${column}_Reference`, header: `${column}_${labels.reference}` },
      { id: `${column}_Comparison`, header: `${column}_${labels.comparison}` },
      plain(`${column}_Match`),
    ]),
  ];
}

/** One grid row as display text, keyed by column id. */
export function gridRowTexts(row: GridRow, labels: SideLabels): Record<string, string> {
  const texts: Record<string, string> = {
    Key: row.key,
    'Key Status': rowStatusText(row.keyStatus, labels),
    'Duplicate Note': duplicateNoteText(row.duplicateNoteParts, labels),
    'All Match': allMatchText(row, labels),
  };
  for (const column of row.columns) {
    texts[`${column.column}_Reference`] = valueText(column.reference);
    texts[`${column.column}_Comparison`] = valueText(column.comparison);
    texts[`${column.column}_Match`] = matchText(column.match);
  }
  return texts;
}

/**
 * Which rows the grid shows (SPEC §9.2 Filters): every row, All Match = FALSE, `Only in Comparison`, or the
 * mismatches in one compare column (by its position in the Compare Pairs). The Key search applies on top.
 */
export type GridView = 'all' | 'all-match-false' | 'only-in-comparison' | `mismatches:${number}`;

export interface GridFilter {
  view: GridView;
  search: string;
}

export const NO_GRID_FILTER: GridFilter = { view: 'all', search: '' };

export function gridViewOptions(compareColumns: readonly string[], labels: SideLabels): { value: GridView; label: string }[] {
  return [
    { value: 'all', label: 'All rows' },
    { value: 'all-match-false', label: 'All Match = FALSE' },
    { value: 'only-in-comparison', label: onlyInText(labels.comparison) },
    ...compareColumns.map((column, i) => ({ value: `mismatches:${i}` as GridView, label: `Mismatches in ${column}` })),
  ];
}

export function gridFilterActive(filter: GridFilter): boolean {
  return filter.view !== 'all' || filter.search.trim() !== '';
}

/** True when a grid row passes the filter. The Key search finds the text anywhere in the displayed key, ignoring case. */
export function gridRowPasses(row: GridRow, filter: GridFilter): boolean {
  const search = filter.search.trim().toLowerCase();
  if (search !== '' && !row.key.toLowerCase().includes(search)) return false;
  if (filter.view === 'all') return true;
  if (filter.view === 'all-match-false') return row.allMatch === false;
  if (filter.view === 'only-in-comparison') return row.keyStatus === 'Only in Comparison';
  const index = Number(filter.view.slice('mismatches:'.length));
  return row.columns[index]?.match === false;
}

// ---- Drill-down (SPEC §9.2, §7) -----------------------------------------------------------------------------

export interface DrillDownSide {
  side: Side;
  /** The side's label (decision F26), heading its rows. */
  label: string;
  /** What the panel says when the side has no rows (a key only on the Comparison side); null when it has rows. */
  emptyText: string | null;
  aggregated: boolean;
  /** This side's headers of the Compare Pairs, in table order. */
  columns: string[];
  /** The aggregation function of each compare column; null on a side that is not aggregated. */
  functions: (AggregationFunction | null)[];
  /** The source rows that make up the side's values, in source row order, with their original compare values. */
  rows: { row: number; key: string; values: Value[] }[];
  /** The values compared for the key: the aggregated results on an aggregated side, else the row's values. */
  result: Value[] | null;
}

export interface DrillDown {
  key: string;
  keyStatus: GridRow['keyStatus'];
  sides: DrillDownSide[];
}

/** The source rows behind each side's values for one grid row. */
export function drillDown(results: Results, row: GridRow, labels: SideLabels): DrillDown {
  return {
    key: row.key,
    keyStatus: row.keyStatus,
    sides: sides.map((side): DrillDownSide => {
      const resultsSide = results[pickOf(side)];
      const byRow = new Map(resultsSide.rows.map((sourceRow) => [sourceRow.row, sourceRow]));
      const rows = row.sourceRows[pickOf(side)].map((number) => {
        const sourceRow = byRow.get(number)!;
        return { row: number, key: sourceRow.displayedKey, values: sourceRow.values };
      });
      const result =
        side === 'Comparison'
          ? row.columns.map((column) => column.comparison)
          : row.keyStatus === 'Only in Comparison'
            ? null
            : row.columns.map((column) => column.reference!);
      return {
        side,
        label: labelOf(side, labels),
        emptyText: rows.length === 0 ? `No ${labelOf(side, labels)} rows: the key is only in ${labels.comparison}.` : null,
        aggregated: resultsSide.aggregated,
        columns: resultsSide.compareColumns.map((c) => resultsSide.headers[c]!),
        functions: results.setup.comparePairs.map((pair) => (resultsSide.aggregated ? pair.function : null)),
        rows,
        result,
      };
    }),
  };
}

// ---- Duplicates, Exceptions and Data issues sections (SPEC §9.3) --------------------------------------------

export interface DuplicateLine {
  compositeKey: string;
  key: string;
  repeatsOn: string;
  comparisonRows: number;
  referenceRows: number;
  handling: string;
}

const joinSides = (names: readonly Side[], labels: SideLabels) => names.map((side) => labelOf(side, labels)).join(' and ');

/**
 * The Duplicates section: each duplicate key with the sides on which it repeats, its row count on each side and the
 * handling applied. When the handling differs between the sides it repeats on, each side's handling is named.
 */
export function duplicateLines(results: Results, labels: SideLabels): DuplicateLine[] {
  return results.duplicates.map((key) => {
    const applied = key.repeatsOn.map((side) => ({ side, handling: key.handling[pickOf(side)]! }));
    const same = applied.every((entry) => entry.handling === applied[0]!.handling);
    return {
      compositeKey: key.compositeKey,
      key: key.displayedKey,
      repeatsOn: joinSides(key.repeatsOn, labels),
      comparisonRows: key.rows.comparison.length,
      referenceRows: key.rows.reference.length,
      handling: same ? applied[0]!.handling : applied.map((entry) => `${labelOf(entry.side, labels)}: ${entry.handling}`).join('; '),
    };
  });
}

/** The Duplicates section's row-count column headers, one per side: `<side label> rows` (decision F26). */
export const duplicateRowCountHeaders = (labels: SideLabels): [string, string] => [`${labels.comparison} rows`, `${labels.reference} rows`];

export const rowsText = (rows: readonly number[]): string => rows.join(', ');

export interface ExceptionLine {
  compositeKey: string;
  key: string;
  sourceRows: string;
  /** The Reference compare values as displayed, keyed by the Compare Pair's Comparison header (convention C14). */
  values: Record<string, string>;
}

export interface ExceptionsDescription {
  /** The heading: `Keys found only in <Reference side label>` (SPEC §9.3). */
  summary: string;
  /** The sentence under the heading, in parts; the parts that name a file and sheet are `strong` (decision F29). */
  intro: { text: string; strong: boolean }[];
  /** What the columns of the table hold: Source Row, then the compared columns. */
  guide: { term: string; text: string }[];
  /** What the table shows when no key is only on the Reference side. */
  emptyText: string;
}

/**
 * What the Exceptions section lists, in words, for the run (decision F17): what an exception is, why it is not in the
 * results grid, and what the Source Row and value columns hold. Worded close to ASD-STE100 and shown as an info box
 * (decision F29).
 */
export function exceptionsDescription(results: Results, labels: SideLabels): ExceptionsDescription {
  const { comparison, reference } = results.setup;
  // Names written NFC, as in the legend (a Setup may name a file decomposed, as macOS can).
  const name = (side: { file: string; sheet: string }) => `${side.file} · ${side.sheet}`.normalize('NFC');
  const aggregated = reference.aggregation === 'Aggregate by key';
  const label = labels.reference;
  return {
    summary: `Keys found only in ${label}`,
    intro: [
      { text: 'These keys are in ', strong: false },
      { text: name(reference), strong: true },
      { text: ' but not in ', strong: false },
      { text: name(comparison), strong: true },
      { text: '. The Results grid does not show them, because there is no row to compare them with.', strong: false },
    ],
    guide: aggregated
      ? [
          { term: 'Source Row', text: `The rows in ${label} that have this key.` },
          { term: 'Other columns', text: `The aggregated values in ${label} for the compared columns.` },
        ]
      : [
          { term: 'Source Row', text: `The row number of the key in ${label}.` },
          { term: 'Other columns', text: `The values in ${label} for the compared columns.` },
        ],
    emptyText: `No keys are only in ${label}.`,
  };
}

export function exceptionLines(results: Results): ExceptionLine[] {
  return results.exceptions.map((row) => ({
    compositeKey: row.compositeKey,
    key: row.key,
    sourceRows: rowsText(row.sourceRows),
    values: Object.fromEntries(row.values.map((value) => [value.column, valueText(value.reference)])),
  }));
}

export interface DataIssueLine {
  id: string;
  side: Side;
  /** The side's label (decision F26), shown in the Side column; `side` is what the side filter uses. */
  sideLabel: string;
  sourceRows: string;
  column: string;
  value: string;
  type: DataIssueType;
}

export interface DataIssueFilter {
  type: DataIssueType | null;
  side: Side | null;
}

export function dataIssueLines(results: Results, labels: SideLabels): DataIssueLine[] {
  return results.dataIssues.map((issue, i) => ({
    id: String(i),
    side: issue.side,
    sideLabel: labelOf(issue.side, labels),
    sourceRows: rowsText(issue.rows),
    column: issue.column,
    value: displayText(issue.value),
    type: issue.type,
  }));
}

export function dataIssuePasses(line: DataIssueLine, filter: DataIssueFilter): boolean {
  return (filter.type === null || line.type === filter.type) && (filter.side === null || line.side === filter.side);
}

/** The Data issues side filter's options: each side, shown by its label (decision F26). */
export const dataIssueSideOptions = (labels: SideLabels): { value: Side; label: string }[] =>
  sides.map((side) => ({ value: side, label: labelOf(side, labels) }));

/** Every issue type, each with its count in the run, for the Data issues type filter. */
export function dataIssueTypeOptions(results: Results): { value: DataIssueType; label: string }[] {
  return DATA_ISSUE_TYPES.map((type) => ({ value: type, label: `${type} (${formatCount(results.summary.dataIssuesByType[type] ?? 0)})` }));
}
