/**
 * The Excel export (SPEC §9.4): the workbook that Export to Excel writes, built with ExcelJS from a finished run. It
 * applies no comparison rule; every value and Match comes from the engine's results model. Kept free of the DOM so
 * Node tests can open what it writes.
 *
 * Sheets, in order: Summary, Results, Annotated Comparison (only when the Comparison side is not aggregated),
 * Duplicates, Exceptions, Data Issues. On every sheet row 1 is the header row: bold, frozen and with a filter.
 *
 * Text that describes one side's data names the side by its label, written in full (decision F26); sheet names keep
 * the role words, and the Run settings give the role word with the label after it (decision F27).
 */
import ExcelJS from 'exceljs';
import {
  dateToSerial,
  displayText,
  duplicateReview,
  headersMatch,
  type FilteredOutRow,
  type Results,
  type ResultRow,
  type Sheet,
  type Side,
  type Value,
} from '../engine';
import { duplicateNoteText, labelOf, legendItems, onlyInText, rowStatusText, sideLabels, type SideLabels } from '../ui/state/labels';
import { DATA_ISSUE_TYPES, gridColumns, gridRowHighlights, rowStatusHighlight, summaryModel, type Highlight } from '../ui/state/results';

/** What the export needs from a finished run: its results, when Run was clicked and the sheets it read. */
export interface ExportRun {
  results: Results;
  /** When Run was clicked, in milliseconds since the epoch. */
  ranAt: number;
  sheets: { comparison: Sheet; reference: Sheet };
}

export const SHEET_NAMES = {
  summary: 'Summary',
  results: 'Results',
  annotated: 'Annotated Comparison',
  duplicates: 'Duplicates',
  exceptions: 'Exceptions',
  dataIssues: 'Data Issues',
} as const;

/** The highlight colours of SPEC §9.2 and §9.4, as ARGB. */
export const FILL_FALSE = 'FFFFC7CE';
export const FILL_ONLY_IN_COMPARISON = 'FFFFEB9C';

/**
 * Header colours for the columns of each compared column (decision F18), used in turn: pale blue, green, lavender
 * and teal. None is close to the light red or light amber highlights, which only data cells carry.
 */
export const BAND_FILLS = ['FFDDEBF7', 'FFE2EFDA', 'FFE4DFEC', 'FFD9F2F0'] as const;
const BAND_BORDER = 'FF8C9BAB';

/**
 * A cell to write: an original value, or null for an empty cell, and its highlight as on the screen (SPEC §9.2, §9.4;
 * Phase 4 decision E12): light red for FALSE, light amber for a key only on the Comparison side.
 */
interface OutCell {
  value: Value | null;
  highlight?: Highlight;
}

interface Table {
  name: string;
  headers: string[];
  rows: OutCell[][];
  /**
   * The columns that belong to one compared column (0-based first column and width): their header cells share a
   * colour from BAND_FILLS and a border frames them down the sheet (decision F18).
   */
  bands?: { first: number; width: number }[];
}

const text = (s: string): OutCell => ({ value: s === '' ? null : { type: 'text', text: s } });
const num = (n: number): OutCell => ({ value: { type: 'number', number: n, display: String(n), format: 'General' } });
const empty: OutCell = { value: null };
const cell = (value: Value | null): OutCell => ({ value });

/** A Match or All Match cell: a boolean, light red when FALSE; empty when there is no match (`Only in Comparison`). */
const matchCell = (match: boolean | null): OutCell =>
  match === null ? empty : { value: { type: 'boolean', boolean: match }, highlight: match ? null : 'false' };

/** A value cell of the Results or Annotated Comparison sheet: light red when it shows FALSE, as on screen (F6). */
const valueCell = (value: Value | null): OutCell => (value !== null && displayText(value) === 'FALSE' ? { value, highlight: 'false' } : { value });

/** A cell with a highlight. */
const highlighted = (out: OutCell, highlight: Highlight | undefined): OutCell => (highlight ? { ...out, highlight } : out);

/** A Source Row: a number cell for one row; several rows (a Group or a merged range) as text joined with `, `. */
const sourceRowCell = (rows: readonly number[]): OutCell => (rows.length === 1 ? num(rows[0]!) : text(rows.join(', ')));

const pickOf = (side: Side) => (side === 'Comparison' ? 'comparison' : 'reference');

// ---- Summary ---------------------------------------------------------------------------------------------------

function summaryTable(run: ExportRun, labels: SideLabels): Table {
  const { results } = run;
  const { summary, setup } = results;
  const model = summaryModel({ results, ranAt: run.ranAt }, labels);
  const rows: OutCell[][] = [];
  const line = (section: string, item: string, value: OutCell) => rows.push([text(section), text(item), value]);

  // The legend: the file and sheet behind each role, in full (SPEC §9.1, §9.4).
  for (const item of legendItems(setup)) line('Files', item.role, text(item.text));
  // The model's lines are display text with a thousands separator; the sheet holds the numbers.
  const count = (shown: string) => num(Number(shown.replace(/,/g, '')));
  for (const side of model.rowCounts) for (const entry of side.lines) line('Row counts', `${side.label}: ${entry.label}`, count(entry.value));
  // A sub-line is written after the line it belongs to: `Only in <label>, of which match rows …` (F31).
  let parent = '';
  for (const entry of model.keyCounts) {
    if (!entry.sub) parent = entry.label;
    line('Key counts', entry.sub ? `${parent}, ${entry.label}` : entry.label, count(entry.value));
  }
  for (const column of results.compareColumns) line('Results', `Mismatches: ${column}`, num(summary.mismatchesByColumn[column] ?? 0));
  line('Results', 'Keys where All Match is FALSE', num(summary.allMatchFalse));
  const issueTypes = DATA_ISSUE_TYPES.filter((type) => summary.dataIssuesByType[type]);
  if (issueTypes.length === 0) line('Data issues', 'No data issues', num(0));
  for (const type of issueTypes) line('Data issues', type, num(summary.dataIssuesByType[type]!));
  line('Note', 'Hidden and filtered rows', text(model.hiddenRowsNote));

  for (const entry of model.settings.files) line('Run settings', entry.label, text(entry.value));
  // The role word with the side's label after it, `Comparison (Q3 Trades)` (F27).
  const role = (side: Side) => `${side} (${labelOf(side, labels)})`;
  const pairText = (pair: { comparison: string; reference: string; function: string | null }) =>
    `${role('Comparison')}: ${pair.comparison}; ${role('Reference')}: ${pair.reference}${pair.function ? `; Function: ${pair.function}` : ''}`;
  model.settings.keyPairs.forEach((pair, i) => line('Run settings', `Key Pair ${i + 1}`, text(pairText(pair))));
  model.settings.comparePairs.forEach((pair, i) => line('Run settings', `Compare Pair ${i + 1}`, text(pairText(pair))));
  for (const filter of model.settings.filters) line('Run settings', `Row filter ${filter.number}: ${role(filter.side)}`, text(filter.text));
  for (const side of ['Comparison', 'Reference'] as const) line('Run settings', `Aggregation: ${role(side)}`, text(setup[pickOf(side)].aggregation));
  for (const side of ['Comparison', 'Reference'] as const) {
    line('Run settings', `Duplicate handling: ${role(side)}`, text(setup[pickOf(side)].duplicateHandling));
  }
  line('Run settings', 'Threshold', num(setup.threshold));
  line('Run settings', 'Ignore sign', text(setup.ignoreSign ? 'On' : 'Off'));
  line('Run settings', 'Date and time of the run', text(model.settings.ranAt));

  return { name: SHEET_NAMES.summary, headers: ['Section', 'Item', 'Value'], rows };
}

// ---- Results ---------------------------------------------------------------------------------------------------

function resultsTable(results: Results, labels: SideLabels): Table {
  const rows = results.grid.map((row): OutCell[] => {
    const only = row.allMatch === 'Only in Comparison';
    const highlights = gridRowHighlights(row);
    return [
      text(row.key),
      highlighted(text(rowStatusText(row.keyStatus, labels)), highlights['Key Status']),
      text(duplicateNoteText(row.duplicateNoteParts, labels)),
      only ? highlighted(text(onlyInText(labels.comparison)), highlights['All Match']) : matchCell(row.allMatch as boolean),
      ...row.columns.flatMap((column) => [valueCell(column.reference), valueCell(column.comparison), matchCell(column.match)]),
    ];
  });
  const bands = results.compareColumns.map((_, i) => ({ first: 4 + 3 * i, width: 3 }));
  return { name: SHEET_NAMES.results, headers: gridColumns(results.compareColumns, labels).map((column) => column.header), rows, bands };
}

// ---- Annotated Comparison --------------------------------------------------------------------------------------

/** A header to insert, with ` (2)`, ` (3)`, … added while a header with that name already exists in the sheet. */
function uniqueHeader(name: string, existing: readonly string[]): string {
  const taken = (candidate: string) => existing.some((header) => headersMatch(header, candidate));
  if (!taken(name)) return name;
  for (let n = 2; ; n++) if (!taken(`${name} (${n})`)) return `${name} (${n})`;
}

/**
 * A copy of the Comparison sheet after unmerging, with Key, Key Status and Duplicate Note at the front and
 * `<Column>_<Reference side label>` and `<Column>_Match` after each compared column. Sheet row n holds source row n; a row skipped
 * as empty keeps its (empty) cells and blank added columns, and a row removed by a row filter has its displayed key,
 * `Filtered out`, its own cells and blank added columns, with no highlight (F31).
 */
function annotatedTable(run: ExportRun, labels: SideLabels): Table {
  const side = run.results.comparison;
  const grid = new Map(run.results.grid.map((row) => [row.compositeKey, row]));
  const compareIndex = new Map(side.compareColumns.map((column, i) => [column, i]));

  const headers = ['Key', 'Key Status', 'Duplicate Note'];
  const bands: { first: number; width: number }[] = [];
  const existing = [...side.headers];
  side.headers.forEach((header, c) => {
    headers.push(header);
    const i = compareIndex.get(c);
    if (i === undefined) return;
    bands.push({ first: headers.length - 1, width: 3 });
    const column = run.results.compareColumns[i]!;
    for (const suffix of [`_${labels.reference}`, '_Match']) {
      const inserted = uniqueHeader(`${column}${suffix}`, existing);
      existing.push(inserted);
      headers.push(inserted);
    }
  });

  const byRow = new Map<number, ResultRow>(side.rows.map((row) => [row.row, row]));
  const removedByRow = new Map<number, FilteredOutRow>(side.filteredOutRows.map((row) => [row.row, row]));
  const lastRow = Math.max(1, ...side.rows.map((row) => row.row), ...side.filteredOutRows.map((row) => row.row), ...side.skippedEmptyRows);
  const rows: OutCell[][] = [];
  for (let r = 2; r <= lastRow; r++) {
    const removed = removedByRow.get(r);
    if (removed) {
      // A row a row filter removed (F31): its displayed key, `Filtered out`, its own cells, and nothing else added.
      const out: OutCell[] = [text(removed.displayedKey), text(rowStatusText('Filtered out', labels)), empty];
      side.headers.forEach((_, c) => {
        out.push(cell(removed.cells[c] ?? null)); // no fill, not even on a cell showing FALSE (SPEC §9.4, ruling R17)
        if (compareIndex.has(c)) out.push(empty, empty);
      });
      rows.push(out);
      continue;
    }
    const row = byRow.get(r);
    const cells = row ? row.cells : (run.sheets.comparison.rows[r - 1] ?? []);
    const gridRow = row && (row.status === 'Found' || row.status === 'Only in Comparison') ? grid.get(row.compositeKey) : undefined;
    const out: OutCell[] = row
      ? [
          text(row.displayedKey),
          highlighted(text(rowStatusText(row.status, labels)), rowStatusHighlight(row.status)),
          text(gridRow ? duplicateNoteText(gridRow.duplicateNoteParts, labels) : ''),
        ]
      : [empty, empty, empty];
    side.headers.forEach((_, c) => {
      out.push(valueCell(cells[c] ?? null));
      const i = compareIndex.get(c);
      if (i === undefined) return;
      const column = gridRow?.columns[i];
      out.push(valueCell(column?.reference ?? null), matchCell(column?.match ?? null));
    });
    rows.push(out);
  }
  return { name: SHEET_NAMES.annotated, headers, rows, bands };
}

// ---- Duplicates ------------------------------------------------------------------------------------------------

/**
 * Every row of every duplicate key, from both sides, laid out as on the Duplicate Review screen (SPEC §6.7): Side,
 * Source Row, Key, Key Status, Handling Applied and Differing Columns, then the Key Pair columns, the Compare Pair
 * columns and each sheet's remaining columns.
 */
function duplicatesTable(run: ExportRun, labels: SideLabels): Table {
  const { results, sheets } = run;
  const { setup } = results;
  const review = duplicateReview({
    comparison: {
      sheet: sheets.comparison,
      aggregation: setup.comparison.aggregation,
      duplicateHandling: setup.comparison.duplicateHandling,
      filters: setup.comparison.filters,
    },
    reference: {
      sheet: sheets.reference,
      aggregation: setup.reference.aggregation,
      duplicateHandling: setup.reference.duplicateHandling,
      filters: setup.reference.filters,
    },
    keyPairs: setup.keyPairs,
    comparePairs: setup.comparePairs,
    settings: { threshold: setup.threshold, ignoreSign: setup.ignoreSign },
  });
  const headers = ['Side', 'Source Row', 'Key', 'Key Status', 'Handling Applied', 'Differing Columns', ...(review?.columns.map((column) => column.label) ?? [])];
  if (!review) return { name: SHEET_NAMES.duplicates, headers, rows: [] };

  const rowsOf = { comparison: new Map(results.comparison.rows.map((row) => [row.row, row])), reference: new Map(results.reference.rows.map((row) => [row.row, row])) };
  const handled = new Map(results.duplicates.map((key) => [key.compositeKey, key]));
  const rows: OutCell[][] = [];
  for (const key of review.keys) {
    const differing = review.columns.filter((_, c) => !key.same[c]).map((column) => column.label).join(', ');
    const handling = handled.get(key.compositeKey)?.handling ?? {};
    const excluded = handling.comparison === 'Excluded' || handling.reference === 'Excluded';
    for (const reviewRow of key.rows) {
      const pick = pickOf(reviewRow.side);
      const resultRow = rowsOf[pick].get(reviewRow.row);
      rows.push([
        text(labelOf(reviewRow.side, labels)),
        num(reviewRow.row),
        text(resultRow?.displayedKey ?? key.displayedKey),
        text(resultRow ? rowStatusText(resultRow.status, labels) : ''),
        text(excluded ? 'Excluded' : (handling[pick] ?? '')),
        text(differing),
        ...reviewRow.values.map((value) => cell(value)),
      ]);
    }
  }
  return { name: SHEET_NAMES.duplicates, headers, rows };
}

// ---- Exceptions and Data Issues --------------------------------------------------------------------------------

function exceptionsTable(results: Results): Table {
  return {
    name: SHEET_NAMES.exceptions,
    headers: ['Key', 'Source Row', ...results.compareColumns],
    rows: results.exceptions.map((row) => [text(row.key), sourceRowCell(row.sourceRows), ...row.values.map((value) => cell(value.reference))]),
  };
}

function dataIssuesTable(results: Results, labels: SideLabels): Table {
  return {
    name: SHEET_NAMES.dataIssues,
    headers: ['Side', 'Source Row', 'Column', 'Original Value', 'Issue Type'],
    rows: results.dataIssues.map((issue) => [text(labelOf(issue.side, labels)), sourceRowCell(issue.rows), text(issue.column), cell(issue.value), text(issue.type)]),
  };
}

// ---- Writing ---------------------------------------------------------------------------------------------------

/** The Excel serial of a date value in the 1900 date system the export uses, keeping its time part. */
function dateSerial(value: Extract<Value, { type: 'date' }>): number {
  const [year, month, day] = value.date.split('-').map(Number) as [number, number, number];
  return dateToSerial({ year, month, day }, false) + (value.serial - Math.floor(value.serial));
}

/**
 * Writes an original value with its original type (SPEC §9.4): a number with its source number format, a date as a
 * real date formatted `dd/mm/yyyy`, text as text, a boolean as a boolean and an Excel error as the text of its code.
 */
function writeValue(target: ExcelJS.Cell, value: Value | null): void {
  if (value === null) return;
  switch (value.type) {
    case 'blank':
      return;
    case 'text':
      target.value = value.text;
      return;
    case 'number':
      target.value = value.number;
      if (value.format !== 'General') target.numFmt = value.format;
      return;
    case 'date':
      // A serial number with a date format is a real date in Excel; no JavaScript Date is involved (SPEC §11).
      target.value = dateSerial(value);
      target.numFmt = value.time === undefined ? 'dd/mm/yyyy' : 'dd/mm/yyyy hh:mm';
      return;
    case 'boolean':
      target.value = value.boolean;
      return;
    case 'error':
      target.value = value.error;
      return;
  }
}

const solid = (argb: string): ExcelJS.Fill => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

function addTable(workbook: ExcelJS.Workbook, table: Table): void {
  const sheet = workbook.addWorksheet(table.name, { views: [{ state: 'frozen', xSplit: 0, ySplit: 1 }] });
  const widths = table.headers.map((header) => header.length);
  table.headers.forEach((header, c) => {
    const target = sheet.getCell(1, c + 1);
    target.value = header;
    target.font = { bold: true };
  });
  table.rows.forEach((row, r) => {
    row.forEach((out, c) => {
      if (out.value === null) return;
      const target = sheet.getCell(r + 2, c + 1);
      writeValue(target, out.value);
      const shown = displayText(out.value);
      if (out.highlight) target.fill = solid(out.highlight === 'false' ? FILL_FALSE : FILL_ONLY_IN_COMPARISON);
      widths[c] = Math.max(widths[c] ?? 0, shown.length);
    });
  });
  (table.bands ?? []).forEach((band, i) => {
    const edge: Partial<ExcelJS.Border> = { style: 'medium', color: { argb: BAND_BORDER } };
    for (let c = band.first; c < band.first + band.width; c++) sheet.getCell(1, c + 1).fill = solid(BAND_FILLS[i % BAND_FILLS.length]!);
    for (let r = 1; r <= table.rows.length + 1; r++) {
      const left = sheet.getCell(r, band.first + 1);
      left.border = { ...left.border, left: edge };
      const right = sheet.getCell(r, band.first + band.width);
      right.border = { ...right.border, right: edge };
    }
  });
  widths.forEach((width, c) => {
    sheet.getColumn(c + 1).width = Math.min(60, Math.max(10, width + 2));
  });
  if (table.headers.length > 0) sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: table.headers.length } };
}

/** The sheets of the export workbook, in order. Annotated Comparison only when the Comparison side is not aggregated. */
export function exportTables(run: ExportRun): Table[] {
  const { results } = run;
  const labels = sideLabels(results.setup);
  return [
    summaryTable(run, labels),
    resultsTable(results, labels),
    ...(results.comparison.aggregated ? [] : [annotatedTable(run, labels)]),
    duplicatesTable(run, labels),
    exceptionsTable(results),
    dataIssuesTable(results, labels),
  ];
}

/** Builds the export workbook of a finished run (SPEC §9.4) and returns its `.xlsx` bytes. */
export async function buildExportWorkbook(run: ExportRun): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Pramaan';
  for (const table of exportTables(run)) addTable(workbook, table);
  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}
