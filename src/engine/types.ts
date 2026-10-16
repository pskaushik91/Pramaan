/** Shared engine types. Names follow SPEC §2 terminology. */

export type Side = 'Comparison' | 'Reference';

export const EXCEL_ERROR_CODES = [
  '#N/A',
  '#DIV/0!',
  '#REF!',
  '#VALUE!',
  '#NAME?',
  '#NUM!',
  '#NULL!',
  '#SPILL!',
  '#CALC!',
  '#GETTING_DATA',
] as const;
export type ExcelErrorCode = (typeof EXCEL_ERROR_CODES)[number];

/**
 * An original value: a cell as it is in the source file (SPEC §2). This is what the app shows and exports.
 * The normalised forms used for matching and comparing are derived from it on demand.
 *
 * - `blank`: an empty cell. `uncachedFormula` marks a formula cell without a cached value (SPEC §3).
 * - `text`: a text cell, stored exactly (a CSV value is always text or blank).
 * - `number`: a number cell; `display` is the text Excel shows for its number format, `format` that format.
 * - `date`: a number cell with a date format. `date` is `yyyy-mm-dd`, `time` is `hh:mm` when the serial has a time
 *   part, `display` is `dd/mm/yyyy` (`dd/mm/yyyy hh:mm` with a time) and `serial` the stored Excel serial.
 */
export type Value =
  | { type: 'blank'; uncachedFormula?: true }
  | { type: 'text'; text: string }
  | { type: 'number'; number: number; display: string; format: string }
  | { type: 'date'; date: string; time?: string; display: string; serial: number; format: string }
  | { type: 'boolean'; boolean: boolean }
  | { type: 'error'; error: ExcelErrorCode };

export const BLANK: Value = Object.freeze({ type: 'blank' }) as Value;

export type Aggregation = 'None' | 'Aggregate by key';
export type DuplicateHandling = 'Exclude' | 'First occurrence' | 'Last occurrence';
export type AggregationFunction = 'Sum' | 'Count' | 'Min' | 'Max' | 'Avg';

/** The ten row filter conditions (F31), stored and shown exactly like this. */
export const FILTER_CONDITIONS = [
  'Equal to',
  'Not equal to',
  'Contains',
  'Does not contain',
  'In list',
  'Not in list',
  'Is null',
  'Is not null',
  'Is null or empty',
  'Is not null or empty',
] as const;
export type FilterCondition = (typeof FILTER_CONDITIONS)[number];

/** A row filter (F31): a condition on one column of one side's sheet. `values` are stored as typed. */
export interface RowFilter {
  column: string | null;
  condition: FilterCondition;
  values: string[];
}

export interface SideSetup {
  file: string;
  sheet: string;
  aggregation: Aggregation;
  duplicateHandling: DuplicateHandling;
  filters: RowFilter[];
}

export interface KeyPair {
  comparison: string | null;
  reference: string | null;
}

export interface ComparePair extends KeyPair {
  function: AggregationFunction | null;
}

/** The Setup (SPEC §2, §4.9): everything chosen on the setup screen. */
export interface Setup {
  comparison: SideSetup;
  reference: SideSetup;
  keyPairs: KeyPair[];
  comparePairs: ComparePair[];
  threshold: number;
  ignoreSign: boolean;
}

export type DataIssueType =
  | 'Non-numeric value in aggregated column'
  | 'Excel error value'
  | 'Formula without cached value'
  | 'Blank key'
  | 'Partly blank key'
  | 'Long numeric ID'
  | 'Merged cell in compare column'
  | 'Possible decimal comma';

/** A data issue (SPEC §8.6): recorded and reported, never stops the run. */
export interface DataIssue {
  side: Side;
  /** Source row numbers (physical sheet rows; the header is row 1). */
  rows: number[];
  /** The column's header text in row 1 (several headers joined with `, `). */
  column: string;
  /** The original value. */
  value: Value;
  type: DataIssueType;
}

export type ValidationProblem =
  | 'file-unreadable'
  | 'sheet-missing'
  | 'row1-empty'
  | 'row1-merged'
  | 'pair-missing-header'
  | 'header-not-found'
  | 'header-ambiguous'
  | 'no-key-pair'
  | 'no-compare-pair'
  | 'header-repeated-in-table'
  | 'header-in-both-tables'
  | 'threshold-invalid'
  | 'aggregation-function-missing'
  | 'aggregation-needs-numbers'
  | 'filter-missing-column'
  | 'filter-missing-value';

export type ValidationTable =
  | 'Key Pairs'
  | 'Compare Pairs'
  | 'Settings'
  | 'Comparison sheet'
  | 'Reference sheet'
  | 'Row filters';

/** A problem that stops the run (SPEC §4.8). */
export interface ValidationFailure {
  problem: ValidationProblem;
  table: ValidationTable;
  /** 1-based row of the pairing table, for pair-row failures. */
  row?: number;
  /** The side, for failures of a Row filters entry. */
  side?: Side;
  header?: string;
  message: string;
}
