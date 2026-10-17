/**
 * The setup screen's state and its transitions, as pure functions (CLAUDE.md: Phase 3 unit-tests them): choosing
 * files and sheets, keeping pairs when a sheet changes, auto-fill, adding, removing and reordering pairs, the
 * aggregation function column, Swap, and saving and loading a Setup. No DOM, no React.
 */
import {
  cleanText,
  conditionValues,
  findHeaderColumns,
  normaliseHeader,
  sameName,
  type Aggregation,
  type AggregationFunction,
  type DuplicateHandling,
  type FilterCondition,
  type RowFilter,
  type Setup,
} from '../../engine';
import { setupFileOf, setupOfFile, type SetupFile } from '../../setup/setup-file';

export type SideKey = 'comparison' | 'reference';
export const SIDE_KEYS: readonly SideKey[] = ['comparison', 'reference'];
export const SIDE_LABEL: Record<SideKey, 'Comparison' | 'Reference'> = { comparison: 'Comparison', reference: 'Reference' };

/** A row filter on the setup screen (F31): the engine's filter with a screen-only identity (React keys). Not saved. */
export interface FilterRow extends RowFilter {
  id: string;
}

export interface SideState {
  file: string | null;
  sheet: string | null;
  aggregation: Aggregation;
  duplicateHandling: DuplicateHandling;
  filters: FilterRow[];
}

export interface PairRow {
  /** A stable identity for the row on screen (drag and drop, React keys). Not saved. */
  id: string;
  comparison: string | null;
  reference: string | null;
}

export interface ComparePairRow extends PairRow {
  function: AggregationFunction | null;
}

export type PairTable = 'keyPairs' | 'comparePairs';
export const TABLE_LABEL: Record<PairTable, 'Key Pairs' | 'Compare Pairs'> = { keyPairs: 'Key Pairs', comparePairs: 'Compare Pairs' };

export interface SetupState {
  comparison: SideState;
  reference: SideState;
  keyPairs: PairRow[];
  comparePairs: ComparePairRow[];
  /** The Threshold field's text, as typed. It is read as a number only when the Setup is used (`parseThreshold`). */
  threshold: string;
  ignoreSign: boolean;
}

/** The folder as the setup screen knows it: every listed spreadsheet with its sheets. */
export interface FolderModel {
  files: { name: string; readable: boolean; sheetNames: string[] }[];
}

/**
 * The row-1 headers of a file's sheet, or null when they are not known: the sheet has not been read, or its row 1
 * fails the header row checks (SPEC §4.2), so no header can be judged against it.
 */
export type HeadersOf = (file: string, sheet: string) => string[] | null;

let nextId = 0;
export function newRowId(): string {
  nextId += 1;
  return `row-${nextId}`;
}

const emptySide = (): SideState => ({ file: null, sheet: null, aggregation: 'None', duplicateHandling: 'Exclude', filters: [] });

/** The setup screen when the app opens: one empty Key Pair row and one empty Compare Pair row, default settings. */
export function initialSetup(): SetupState {
  return {
    comparison: emptySide(),
    reference: emptySide(),
    keyPairs: [{ id: newRowId(), comparison: null, reference: null }],
    comparePairs: [{ id: newRowId(), comparison: null, reference: null, function: null }],
    threshold: '0',
    ignoreSign: false,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Files and sheets (SPEC §4.2, §4.9)

/** The folder's own spelling of a readable file, matched after NFC normalisation, or null. */
export function findFile(folder: FolderModel, name: string): FolderModel['files'][number] | null {
  return folder.files.find((file) => file.readable && sameName(file.name, name)) ?? null;
}

/**
 * Chooses a side's file. The sheet stays chosen if the new file has a sheet of the same name; a file with a single
 * sheet (every CSV file) has it chosen; otherwise the sheet is left to choose. Pairs are not touched here: they are
 * kept wherever their headers exist once the new sheet's headers are known (`keepPairsWhereHeadersExist`).
 */
export function selectFile(state: SetupState, side: SideKey, file: string | null, folder: FolderModel): SetupState {
  const entry = file === null ? null : findFile(folder, file);
  let sheet: string | null = null;
  if (entry) {
    const current = state[side].sheet;
    sheet = (current !== null ? entry.sheetNames.find((name) => sameName(name, current)) : undefined) ?? (entry.sheetNames.length === 1 ? entry.sheetNames[0]! : null);
  }
  return { ...state, [side]: { ...state[side], file: entry?.name ?? null, sheet } };
}

export function selectSheet(state: SetupState, side: SideKey, sheet: string | null): SetupState {
  return { ...state, [side]: { ...state[side], sheet } };
}

/** A side's header as the sheet writes it, if the sheet has it (header matching rule), else null. */
function headerIn(headers: readonly string[], header: string | null): string | null {
  if (header === null) return null;
  const column = findHeaderColumns(headers, header)[0];
  return column === undefined ? null : headers[column]!;
}

/**
 * Keeps each pair's header on a side wherever it exists in the side's newly selected sheet (SPEC §4.9), in the
 * sheet's own spelling, and empties it otherwise. A row filter's column follows the same rule (F31).
 */
export function keepPairsWhereHeadersExist(state: SetupState, side: SideKey, headers: readonly string[]): SetupState {
  return {
    ...state,
    [side]: { ...state[side], filters: state[side].filters.map((filter) => ({ ...filter, column: headerIn(headers, filter.column) })) },
    keyPairs: state.keyPairs.map((pair) => ({ ...pair, [side]: headerIn(headers, pair[side]) })),
    comparePairs: state.comparePairs.map((pair) => ({ ...pair, [side]: headerIn(headers, pair[side]) })),
  };
}

/** Empties a side's file and sheet and every header of that side (the file is no longer in the folder). */
export function clearSide(state: SetupState, side: SideKey): SetupState {
  return {
    ...state,
    [side]: { ...state[side], file: null, sheet: null, filters: state[side].filters.map((filter) => ({ ...filter, column: null })) },
    keyPairs: state.keyPairs.map((pair) => ({ ...pair, [side]: null })),
    comparePairs: state.comparePairs.map((pair) => ({ ...pair, [side]: null })),
  };
}

/**
 * After the folder is scanned again (Rescan, or Choose folder again in read-only folder mode), keeps the Setup
 * wherever its files, sheets and headers still exist (SPEC §4.1): a file that is gone empties that side; a sheet that
 * is gone empties the sheet and that side's headers; otherwise each header is kept if row 1 still has it.
 */
export function reconcileWithFolder(state: SetupState, folder: FolderModel, headersOf: HeadersOf): SetupState {
  let next = state;
  for (const side of SIDE_KEYS) {
    const { file, sheet } = next[side];
    if (file === null) continue;
    const entry = findFile(folder, file);
    if (!entry) {
      next = clearSide(next, side);
      continue;
    }
    const sheetName = sheet === null ? null : (entry.sheetNames.find((name) => sameName(name, sheet)) ?? null);
    if (sheet !== null && sheetName === null) {
      const cleared = clearSide(next, side);
      next = { ...cleared, [side]: { ...cleared[side], file: entry.name, sheet: null } };
      continue;
    }
    next = { ...next, [side]: { ...next[side], file: entry.name, sheet: sheetName } };
    const headers = sheetName === null ? null : headersOf(entry.name, sheetName);
    if (headers) next = keepPairsWhereHeadersExist(next, side, headers);
  }
  return next;
}

/** True when both sides use the same file and sheet (SPEC §4.2: a warning, not a failure). */
export function sameFileAndSheet(state: SetupState): boolean {
  const { comparison: c, reference: r } = state;
  return c.file !== null && r.file !== null && c.sheet !== null && r.sheet !== null && sameName(c.file, r.file) && sameName(c.sheet, r.sheet);
}

// ---------------------------------------------------------------------------------------------------------------
// Pairs (SPEC §4.3, §4.5)

/** The Aggregation function column is enabled only when at least one side is set to Aggregate by key (SPEC §4.5). */
export function functionColumnEnabled(state: Pick<SetupState, 'comparison' | 'reference'>): boolean {
  return state.comparison.aggregation === 'Aggregate by key' || state.reference.aggregation === 'Aggregate by key';
}

export function addPair(state: SetupState, table: PairTable): SetupState {
  if (table === 'keyPairs') return { ...state, keyPairs: [...state.keyPairs, { id: newRowId(), comparison: null, reference: null }] };
  const fn = functionColumnEnabled(state) ? 'Sum' : null;
  return { ...state, comparePairs: [...state.comparePairs, { id: newRowId(), comparison: null, reference: null, function: fn }] };
}

export function removePair(state: SetupState, table: PairTable, index: number): SetupState {
  return { ...state, [table]: state[table].filter((_, i) => i !== index) };
}

/** Moves a pair row to another position; row order sets the key part order and the compare column order. */
export function movePair(state: SetupState, table: PairTable, from: number, to: number): SetupState {
  const rows: PairRow[] = [...state[table]];
  if (from < 0 || from >= rows.length || to < 0 || to >= rows.length || from === to) return state;
  const [row] = rows.splice(from, 1);
  rows.splice(to, 0, row!);
  return { ...state, [table]: rows };
}

/**
 * Sets one header of a pair row. Auto-fill (SPEC §4.3): when the user picks a Comparison header, the Reference header
 * is filled with the Reference sheet's matching header (header matching rule), if one exists. If none exists, a
 * Reference header that was the previous Comparison header's match (an earlier auto-fill) is emptied, and one the
 * user paired by hand is kept.
 */
export function setPairHeader(
  state: SetupState,
  table: PairTable,
  index: number,
  side: SideKey,
  header: string | null,
  referenceHeaders: readonly string[] | null,
): SetupState {
  const rows: PairRow[] = state[table].map((row, i) => {
    if (i !== index) return row;
    const next = { ...row, [side]: header };
    if (side === 'comparison' && header !== null && referenceHeaders) {
      const match = headerIn(referenceHeaders, header);
      if (match !== null) next.reference = match;
      else if (row.comparison !== null && row.reference !== null && headerIn([row.comparison], row.reference) !== null) next.reference = null;
    }
    return next;
  });
  return { ...state, [table]: rows };
}

export function setPairFunction(state: SetupState, index: number, fn: AggregationFunction | null): SetupState {
  return { ...state, comparePairs: state.comparePairs.map((row, i) => (i === index ? { ...row, function: fn } : row)) };
}

// ---------------------------------------------------------------------------------------------------------------
// Aggregation and settings (SPEC §4.4, §4.6)

/**
 * Sets a side's aggregation. When the Aggregation function column becomes enabled, every Compare Pair defaults to
 * Sum (SPEC §4.5); when it becomes disabled, the functions are cleared, as the column then shows no function. A side's
 * duplicate handling value is kept while it is aggregated (the control is only disabled).
 */
export function setAggregation(state: SetupState, side: SideKey, aggregation: Aggregation): SetupState {
  const before = functionColumnEnabled(state);
  const next = { ...state, [side]: { ...state[side], aggregation } };
  const after = functionColumnEnabled(next);
  if (!before && after) return { ...next, comparePairs: next.comparePairs.map((row) => ({ ...row, function: 'Sum' as const })) };
  if (before && !after) return { ...next, comparePairs: next.comparePairs.map((row) => ({ ...row, function: null })) };
  return next;
}

/** True when a side's duplicate handling control is disabled: the side is aggregated (SPEC §4.6). */
export function duplicateHandlingDisabled(state: SetupState, side: SideKey): boolean {
  return state[side].aggregation === 'Aggregate by key';
}

export function setDuplicateHandling(state: SetupState, side: SideKey, duplicateHandling: DuplicateHandling): SetupState {
  return { ...state, [side]: { ...state[side], duplicateHandling } };
}

export function setThreshold(state: SetupState, threshold: string): SetupState {
  return { ...state, threshold };
}

export function setIgnoreSign(state: SetupState, ignoreSign: boolean): SetupState {
  return { ...state, ignoreSign };
}

/**
 * The Threshold field read as a number: plain decimal notation (with an optional sign and exponent). An empty or
 * non-numeric field is NaN, which validation reports as `threshold-invalid` (phase 0 ruling R20).
 */
export function parseThreshold(text: string): number {
  const trimmed = text.trim();
  return /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(trimmed) ? Number(trimmed) : Number.NaN;
}

// ---------------------------------------------------------------------------------------------------------------
// Row filters (F31, design §8.4)

const OTHER_SIDE: Record<SideKey, SideKey> = { comparison: 'reference', reference: 'comparison' };

function mapFilter(state: SetupState, side: SideKey, index: number, change: (filter: FilterRow) => FilterRow): SetupState {
  return { ...state, [side]: { ...state[side], filters: state[side].filters.map((filter, i) => (i === index ? change(filter) : filter)) } };
}

/** Adds an empty filter at the end of a side's list: no column, `Equal to`, no value. */
export function addFilter(state: SetupState, side: SideKey): SetupState {
  const filter: FilterRow = { id: newRowId(), column: null, condition: 'Equal to', values: [] };
  return { ...state, [side]: { ...state[side], filters: [...state[side].filters, filter] } };
}

export function removeFilter(state: SetupState, side: SideKey, index: number): SetupState {
  return { ...state, [side]: { ...state[side], filters: state[side].filters.filter((_, i) => i !== index) } };
}

export function setFilterColumn(state: SetupState, side: SideKey, index: number, column: string | null): SetupState {
  return mapFilter(state, side, index, (filter) => ({ ...filter, column }));
}

/**
 * Sets a filter's condition. The values stay when both conditions take values; going from a list to a one-value
 * condition keeps the first value; a condition that takes none keeps none.
 */
export function setFilterCondition(state: SetupState, side: SideKey, index: number, condition: FilterCondition): SetupState {
  return mapFilter(state, side, index, (filter) => {
    const kind = conditionValues(condition);
    const from = conditionValues(filter.condition);
    let values: string[];
    if (kind === 'none') values = [];
    // A list condition holds one tag per value, so values holding `;` are split (F31d).
    else if (kind === 'list') values = listTags(filter.values);
    // From a list to Equal to or Not equal to, the tags are joined with `; ` (ruling M10), so none is lost.
    else if (from === 'list' && (condition === 'Equal to' || condition === 'Not equal to')) {
      const tags = listTags(filter.values);
      values = tags.length > 0 ? [tags.join('; ')] : [];
    } else values = filter.values.slice(0, 1);
    return { ...filter, condition, values };
  });
}

/**
 * The tags a list condition shows for its stored values (F31d): each value split at semicolons and line breaks, each
 * part cleaned (SPEC §8.1), and empty parts dropped. A stored `HSBC; Citi` is two tags, as the engine counts it.
 */
export function listTags(values: readonly string[]): string[] {
  return values.flatMap((value) => value.split(/\r\n|\n|\r|;/)).map(cleanText).filter((part) => part !== '');
}

/** Sets a filter's values as typed, leaving out the entries that are blank after text cleaning. */
export function setFilterValues(state: SetupState, side: SideKey, index: number, values: string[]): SetupState {
  return mapFilter(state, side, index, (filter) => ({ ...filter, values: values.filter((value) => cleanText(value) !== '') }));
}

/**
 * The values of a pasted list (design §8.3): split on CR, LF or CRLF and on semicolons (owner ruling F31d). Nothing
 * else splits (a comma does not, so `1,250.00` and `Smith, John` are one value each) and nothing is trimmed; parts
 * that are blank after text cleaning are dropped.
 */
export function parseListPaste(text: string): string[] {
  return text.split(/\r\n|\n|\r|;/).filter((part) => cleanText(part) !== '');
}

/**
 * The other side's spelling of a filter's column, for copying the filter to the other side: null when the filter has
 * no column, the other sheet's headers are not known, or the sheet has the column not exactly once.
 */
export function copyTarget(state: SetupState, side: SideKey, index: number, otherHeaders: readonly string[] | null): string | null {
  const column = state[side].filters[index]?.column ?? null;
  if (column === null || !otherHeaders) return null;
  const found = findHeaderColumns(otherHeaders, column);
  return found.length === 1 ? otherHeaders[found[0]!]! : null;
}

/** Appends a copy of a filter to the other side's list, with that sheet's spelling of its column. No-op without one. */
export function copyFilter(state: SetupState, side: SideKey, index: number, otherHeaders: readonly string[] | null): SetupState {
  const column = copyTarget(state, side, index, otherHeaders);
  if (column === null) return state;
  const { condition, values } = state[side].filters[index]!;
  const other = OTHER_SIDE[side];
  return { ...state, [other]: { ...state[other], filters: [...state[other].filters, { id: newRowId(), column, condition, values: [...values] }] } };
}

// ---------------------------------------------------------------------------------------------------------------
// Swap (SPEC §2)

/**
 * Swap exchanges everything that belongs to a side: the file and sheet selections, the two headers of every Key Pair
 * and Compare Pair, the aggregation setting, the duplicate handling setting and the row filters (each side's whole
 * state moves). The aggregation functions, Threshold
 * and Ignore sign stay as they are.
 */
export function swap(state: SetupState): SetupState {
  return {
    ...state,
    comparison: state.reference,
    reference: state.comparison,
    keyPairs: state.keyPairs.map((pair) => ({ ...pair, comparison: pair.reference, reference: pair.comparison })),
    comparePairs: state.comparePairs.map((pair) => ({ ...pair, comparison: pair.reference, reference: pair.comparison })),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// The Setup for the engine, and setup files (SPEC §4.9)

/** The Setup the engine runs. A side with no file or sheet chosen has empty names; Run reports it. */
export function toEngineSetup(state: SetupState): Setup {
  const side = (s: SideState) => ({ file: s.file ?? '', sheet: s.sheet ?? '', aggregation: s.aggregation, duplicateHandling: s.duplicateHandling, filters: s.filters.map(({ column, condition, values }) => ({ column, condition, values: [...values] })) });
  return {
    comparison: side(state.comparison),
    reference: side(state.reference),
    keyPairs: state.keyPairs.map(({ comparison, reference }) => ({ comparison, reference })),
    comparePairs: state.comparePairs.map(({ comparison, reference, function: fn }) => ({ comparison, reference, function: fn })),
    threshold: parseThreshold(state.threshold),
    ignoreSign: state.ignoreSign,
  };
}

export type SetupFileResult = { ok: true; file: SetupFile } | { ok: false; message: string };

/**
 * The setup file for the screen's Setup: names and settings only, never data from the files. Both files and sheets
 * must be chosen, and the Threshold must be a number (a setup file holds it as a number).
 */
export function toSetupFile(state: SetupState): SetupFileResult {
  for (const side of SIDE_KEYS) {
    if (state[side].file === null || state[side].sheet === null) {
      return { ok: false, message: `Choose the ${SIDE_LABEL[side]} file and sheet before saving the setup.` };
    }
  }
  const threshold = parseThreshold(state.threshold);
  if (Number.isNaN(threshold)) return { ok: false, message: 'Threshold must be a number before the setup can be saved.' };
  return { ok: true, file: setupFileOf({ ...toEngineSetup(state), threshold }) };
}

/** A saved setup found in the folder (decision F22): a `.json` file whose content is a Pramaan setup. */
export interface SavedSetup {
  name: string;
  /** Identifies this copy of the file: its name, size and modification time when the folder was scanned. */
  key: string;
  /** Milliseconds since the epoch, as the browser reports it. */
  lastModified: number;
}

/** Newest first, so the setup saved last leads the list and the load pop-up. */
export function newestFirst(setups: readonly SavedSetup[]): SavedSetup[] {
  return [...setups].sort((a, b) => b.lastModified - a.lastModified || a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
}

/**
 * The file Save setup writes into the folder (decision F22: one setup per folder, overwritten without asking): the
 * setup in use (loaded from or saved to this folder) while it is still there, else the folder's only setup, else
 * `newName`. A folder that already holds several setups, none of them in use, gets `newName`.
 */
export function saveTarget(setups: readonly SavedSetup[], inUse: string | null, newName: string): string {
  const current = inUse === null ? undefined : setups.find((setup) => sameName(setup.name, inUse));
  if (current) return current.name;
  if (setups.length === 1) return setups[0]!.name;
  return setups.find((setup) => sameName(setup.name, newName))?.name ?? newName;
}

/**
 * The saved setups the load pop-up offers when a folder is chosen or scanned again (decision F22): every setup in
 * the folder, newest first, when at least one copy has not been offered, loaded or saved before (`seen` holds the
 * keys of those). Otherwise none, so Rescan and Choose folder again don't ask about the same files again.
 */
export function setupsToOffer(setups: readonly SavedSetup[], seen: ReadonlySet<string>): SavedSetup[] {
  return setups.some((setup) => !seen.has(setup.key)) ? newestFirst(setups) : [];
}

export interface RestoredSetup {
  state: SetupState;
  /** What could not be restored, one item per file, sheet or header. Empty when everything was restored. */
  notRestored: string[];
}

/**
 * Load setup (SPEC §4.9): restores every part of a setup file that still matches the folder. A file, sheet or header
 * that is missing is left empty and listed. File and sheet names match after NFC normalisation and are restored in
 * the folder's own spelling; headers match by the header matching rule. An empty aggregation function stays empty
 * (phase 0 ruling R19), and headers of a sheet whose row 1 fails the header row checks are kept for Run to report.
 */
export function restoreSetup(file: SetupFile, folder: FolderModel, headersOf: HeadersOf): RestoredSetup {
  const notRestored: string[] = [];
  const sides = {} as Record<SideKey, SideState>;
  const headers = {} as Record<SideKey, string[] | null | 'none'>;
  const setup = setupOfFile(file);
  for (const side of SIDE_KEYS) {
    const saved = setup[side];
    const label = SIDE_LABEL[side];
    const entry = findFile(folder, saved.file);
    const sheet = entry ? (entry.sheetNames.find((name) => sameName(name, saved.sheet)) ?? null) : null;
    if (!entry) notRestored.push(`${label} file ${saved.file} (not in the folder, or can't be read)`);
    else if (sheet === null) notRestored.push(`${label} sheet ${saved.sheet} (not in ${entry.name})`);
    sides[side] = {
      file: entry?.name ?? null,
      sheet,
      aggregation: saved.aggregation,
      duplicateHandling: saved.duplicateHandling,
      filters: [],
    };
    headers[side] = entry && sheet !== null ? headersOf(entry.name, sheet) : 'none';
  }

  // A filter whose column is missing is kept with its column empty and listed (design §8.4).
  for (const side of SIDE_KEYS) {
    sides[side].filters = setup[side].filters.map((filter, i) => {
      const known = headers[side];
      let column = filter.column;
      if (column !== null && known === 'none') column = null; // the file or sheet is already listed
      else if (column !== null && known !== 'none' && known !== null) {
        column = headerIn(known, column);
        if (column === null) notRestored.push(`${SIDE_LABEL[side]} filter ${i + 1}: column ${filter.column}`);
      }
      return { id: newRowId(), column, condition: filter.condition, values: [...filter.values] };
    });
  }

  const restoreHeader = (table: PairTable, row: number, side: SideKey, header: string | null): string | null => {
    if (header === null) return null;
    const known = headers[side];
    if (known === 'none') return null; // the file or sheet is already listed
    if (known === null) return header;
    const found = headerIn(known, header);
    if (found === null) notRestored.push(`${TABLE_LABEL[table]} row ${row}: ${SIDE_LABEL[side]} header ${header}`);
    return found;
  };
  const keyPairs = file.keyPairs.map((pair, i) => ({
    id: newRowId(),
    comparison: restoreHeader('keyPairs', i + 1, 'comparison', pair.comparison),
    reference: restoreHeader('keyPairs', i + 1, 'reference', pair.reference),
  }));
  const comparePairs = file.comparePairs.map((pair, i) => ({
    id: newRowId(),
    comparison: restoreHeader('comparePairs', i + 1, 'comparison', pair.comparison),
    reference: restoreHeader('comparePairs', i + 1, 'reference', pair.reference),
    function: pair.function,
  }));
  return {
    state: { ...sides, keyPairs, comparePairs, threshold: String(file.threshold), ignoreSign: file.ignoreSign },
    notRestored,
  };
}

/** The headers a side's dropdowns offer: the sheet's row-1 headers, blank ones left out, each text once. */
export function headerOptions(headers: readonly string[] | null): string[] {
  if (!headers) return [];
  return [...new Set(headers.filter((header) => normaliseHeader(header) !== ''))];
}
