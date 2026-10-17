import { describe, expect, it } from 'vitest';
import type { SetupFile } from '../../setup/setup-file';
import {
  addFilter,
  addPair,
  clearSide,
  copyFilter,
  copyTarget,
  duplicateHandlingDisabled,
  functionColumnEnabled,
  headerOptions,
  initialSetup,
  keepPairsWhereHeadersExist,
  movePair,
  listTags,
  parseListPaste,
  parseThreshold,
  reconcileWithFolder,
  removeFilter,
  removePair,
  restoreSetup,
  sameFileAndSheet,
  selectFile,
  selectSheet,
  setAggregation,
  setDuplicateHandling,
  setFilterColumn,
  setFilterCondition,
  setFilterValues,
  setPairFunction,
  setPairHeader,
  saveTarget,
  setupsToOffer,
  swap,
  toEngineSetup,
  toSetupFile,
  type FolderModel,
  type SavedSetup,
  type SetupState,
} from './setup';

const FOLDER: FolderModel = {
  files: [
    { name: 'Comparison.xlsx', readable: true, sheetNames: ['Main', 'KY-01', 'Trades'] },
    { name: 'Reference.xlsx', readable: true, sheetNames: ['Main', 'KY-01'] },
    { name: 'Comparison.csv', readable: true, sheetNames: ['Comparison'] },
    { name: 'Société.xlsx', readable: true, sheetNames: ['Opérations', 'Référence'] },
    { name: 'Protected.xlsx', readable: false, sheetNames: [] },
  ],
};

const COMPARISON_HEADERS = ['Trade ID', 'Book', 'Notional', 'Trade Date', 'Counterparty', 'Rate', 'Currency'];
const REFERENCE_HEADERS = ['Trade ID', 'Book', 'Trade Date', 'Counterparty', 'Notional Amt', 'Rate', 'Currency'];
const headersOf = (file: string, sheet: string) =>
  sheet === 'Main' ? (file.startsWith('Comparison') ? COMPARISON_HEADERS : REFERENCE_HEADERS) : null;

/** A Setup with its row ids left out, for comparing. */
const plain = (state: SetupState) => ({
  ...state,
  keyPairs: state.keyPairs.map(({ comparison, reference }) => ({ comparison, reference })),
  comparePairs: state.comparePairs.map(({ comparison, reference, function: fn }) => ({ comparison, reference, function: fn })),
});

/** A side's row filters with their ids left out, for comparing. */
const plainFilters = (side: SetupState['comparison']) => side.filters.map(({ column, condition, values }) => ({ column, condition, values }));

const MAIN: SetupFile = {
  format: 'pramaan-setup',
  formatVersion: 1,
  comparison: { file: 'Comparison.xlsx', sheet: 'Main', aggregation: 'None', duplicateHandling: 'Exclude' },
  reference: { file: 'Reference.xlsx', sheet: 'Main', aggregation: 'None', duplicateHandling: 'Exclude' },
  keyPairs: [
    { comparison: 'Trade ID', reference: 'Trade ID' },
    { comparison: 'Book', reference: 'Book' },
  ],
  comparePairs: [
    { comparison: 'Notional', reference: 'Notional Amt', function: null },
    { comparison: 'Trade Date', reference: 'Trade Date', function: null },
  ],
  threshold: 0,
  ignoreSign: false,
};

const main = () => restoreSetup(MAIN, FOLDER, headersOf).state;

describe('files and sheets (SPEC §4.2)', () => {
  it('chooses a CSV file\'s only sheet, and leaves a workbook\'s sheet to choose', () => {
    let state = selectFile(initialSetup(), 'comparison', 'Comparison.csv', FOLDER);
    expect(state.comparison).toMatchObject({ file: 'Comparison.csv', sheet: 'Comparison' });
    state = selectFile(state, 'comparison', 'Reference.xlsx', FOLDER);
    expect(state.comparison).toMatchObject({ file: 'Reference.xlsx', sheet: null });
  });

  it('keeps the sheet when the new file has a sheet of the same name', () => {
    const state = selectFile(selectSheet(selectFile(initialSetup(), 'reference', 'Comparison.xlsx', FOLDER), 'reference', 'Main'), 'reference', 'Reference.xlsx', FOLDER);
    expect(state.reference).toMatchObject({ file: 'Reference.xlsx', sheet: 'Main' });
  });

  it('never selects an unreadable file (IN-08, IN-09)', () => {
    expect(selectFile(initialSetup(), 'comparison', 'Protected.xlsx', FOLDER).comparison.file).toBeNull();
  });

  it('warns when both sides use the same file and sheet, compared after NFC normalisation (UI-09)', () => {
    let state = selectSheet(selectFile(initialSetup(), 'comparison', 'Comparison.xlsx', FOLDER), 'comparison', 'Main');
    state = selectSheet(selectFile(state, 'reference', 'Comparison.xlsx', FOLDER), 'reference', 'Main');
    expect(sameFileAndSheet(state)).toBe(true);
    expect(sameFileAndSheet(selectSheet(state, 'reference', 'KY-01'))).toBe(false);
    expect(sameFileAndSheet(selectFile(state, 'reference', 'Reference.xlsx', FOLDER))).toBe(false);
  });

  it('offers each non-blank header once', () => {
    expect(headerOptions(['Trade ID', '', ' ', 'Notional', 'Notional'])).toEqual(['Trade ID', 'Notional']);
    expect(headerOptions(null)).toEqual([]);
  });
});

describe('keeping pairs when a sheet changes (SPEC §4.9)', () => {
  it('keeps each header the new sheet has, in its spelling, and empties the rest', () => {
    const state = keepPairsWhereHeadersExist(main(), 'reference', ['TRADE ID', 'Book', 'Trade Date']);
    expect(plain(state).keyPairs).toEqual([
      { comparison: 'Trade ID', reference: 'TRADE ID' },
      { comparison: 'Book', reference: 'Book' },
    ]);
    expect(plain(state).comparePairs).toEqual([
      { comparison: 'Notional', reference: null, function: null },
      { comparison: 'Trade Date', reference: 'Trade Date', function: null },
    ]);
  });

  it('empties a side\'s file, sheet and headers', () => {
    const state = clearSide(main(), 'reference');
    expect(state.reference).toMatchObject({ file: null, sheet: null });
    expect(state.keyPairs.every((pair) => pair.reference === null && pair.comparison !== null)).toBe(true);
  });
});

describe('Rescan and Choose folder again keep the Setup wherever it still exists (SPEC §4.1, UI-22)', () => {
  it('keeps everything when the files are unchanged', () => {
    expect(plain(reconcileWithFolder(main(), FOLDER, headersOf))).toEqual(plain(main()));
  });

  it('empties a header that row 1 no longer has (UI-22 step 3)', () => {
    const renamed = (file: string, sheet: string) => (file === 'Reference.xlsx' ? COMPARISON_HEADERS : headersOf(file, sheet));
    const state = reconcileWithFolder(main(), FOLDER, renamed);
    expect(plain(state).comparePairs[0]).toEqual({ comparison: 'Notional', reference: null, function: null });
    expect(state.reference).toMatchObject({ file: 'Reference.xlsx', sheet: 'Main' });
  });

  it('empties the side whose file is gone, keeping the other side and the settings (UI-22 step 4)', () => {
    const folder = { files: FOLDER.files.filter((file) => file.name !== 'Reference.xlsx') };
    const state = reconcileWithFolder({ ...main(), threshold: '0.5' }, folder, headersOf);
    expect(state.reference).toMatchObject({ file: null, sheet: null });
    expect(state.keyPairs.map((pair) => pair.reference)).toEqual([null, null]);
    expect(state.keyPairs.map((pair) => pair.comparison)).toEqual(['Trade ID', 'Book']);
    expect(state.threshold).toBe('0.5');
  });

  it('empties the sheet and its headers when the sheet is gone (UI-18 in read-only folder mode)', () => {
    const folder = { files: FOLDER.files.map((file) => (file.name === 'Reference.xlsx' ? { ...file, sheetNames: ['IN-15'] } : file)) };
    const state = reconcileWithFolder(main(), folder, headersOf);
    expect(state.reference).toMatchObject({ file: 'Reference.xlsx', sheet: null });
    expect(state.comparePairs.map((pair) => pair.reference)).toEqual([null, null]);
  });

  it('treats a file that became unreadable as gone', () => {
    const folder = { files: FOLDER.files.map((file) => (file.name === 'Comparison.xlsx' ? { ...file, readable: false } : file)) };
    expect(reconcileWithFolder(main(), folder, headersOf).comparison.file).toBeNull();
  });
});

describe('auto-fill (SPEC §4.3, UI-05, UI-06)', () => {
  const state = () => ({ ...initialSetup(), comparePairs: [{ id: 'a', comparison: null, reference: null, function: null }] });

  it('fills the Reference header with the matching header, as the Reference sheet writes it', () => {
    const headers = ['TRADE ID', 'Notional ', 'Trade Date', 'Desk'];
    expect(setPairHeader(state(), 'comparePairs', 0, 'comparison', 'notional', headers).comparePairs[0]!.reference).toBe('Notional ');
    expect(setPairHeader(state(), 'comparePairs', 0, 'comparison', 'Trade Date', headers).comparePairs[0]!.reference).toBe('Trade Date');
  });

  it('leaves the Reference header empty when no header matches', () => {
    expect(setPairHeader(state(), 'comparePairs', 0, 'comparison', 'Notional', REFERENCE_HEADERS).comparePairs[0]!.reference).toBeNull();
  });

  it('never fills the Comparison header from a Reference pick', () => {
    expect(setPairHeader(state(), 'comparePairs', 0, 'reference', 'Notional Amt', COMPARISON_HEADERS).comparePairs[0]!.comparison).toBeNull();
  });

  it('keeps a header paired by hand when the new Comparison header has no match, but drops an old auto-fill', () => {
    let s = setPairHeader(state(), 'comparePairs', 0, 'comparison', 'Notional', REFERENCE_HEADERS);
    s = setPairHeader(s, 'comparePairs', 0, 'reference', 'Notional Amt', COMPARISON_HEADERS);
    expect(setPairHeader(s, 'comparePairs', 0, 'comparison', 'Notional', REFERENCE_HEADERS).comparePairs[0]!.reference).toBe('Notional Amt');
    s = setPairHeader(state(), 'comparePairs', 0, 'comparison', 'Rate', REFERENCE_HEADERS);
    expect(s.comparePairs[0]!.reference).toBe('Rate');
    expect(setPairHeader(s, 'comparePairs', 0, 'comparison', 'Notional', REFERENCE_HEADERS).comparePairs[0]!.reference).toBeNull();
  });

  it('replaces the Reference header when the new Comparison header has a match', () => {
    const s = setPairHeader(state(), 'comparePairs', 0, 'comparison', 'Rate', REFERENCE_HEADERS);
    expect(setPairHeader(s, 'comparePairs', 0, 'comparison', 'Currency', REFERENCE_HEADERS).comparePairs[0]!.reference).toBe('Currency');
  });
});

describe('adding, removing and reordering pairs (SPEC §4.3, UI-07)', () => {
  it('reorders rows, so key parts follow the new order', () => {
    const state = movePair(main(), 'keyPairs', 1, 0);
    expect(toEngineSetup(state).keyPairs).toEqual([
      { comparison: 'Book', reference: 'Book' },
      { comparison: 'Trade ID', reference: 'Trade ID' },
    ]);
    expect(movePair(state, 'keyPairs', 0, 5)).toBe(state);
  });

  it('adds empty rows and removes rows', () => {
    let state = addPair(main(), 'keyPairs');
    expect(plain(state).keyPairs[2]).toEqual({ comparison: null, reference: null });
    state = removePair(state, 'keyPairs', 0);
    expect(plain(state).keyPairs.map((pair) => pair.comparison)).toEqual(['Book', null]);
  });

  it('gives a new Compare Pair Sum while the function column is enabled', () => {
    expect(addPair(main(), 'comparePairs').comparePairs.at(-1)!.function).toBeNull();
    const aggregated = setAggregation(main(), 'comparison', 'Aggregate by key');
    expect(addPair(aggregated, 'comparePairs').comparePairs.at(-1)!.function).toBe('Sum');
  });
});

describe('aggregation function column and duplicate handling (SPEC §4.5, §4.6, UI-12, UI-13, DU-09)', () => {
  it('is enabled only when a side is aggregated, defaulting every row to Sum when it becomes enabled', () => {
    let state = main();
    expect(functionColumnEnabled(state)).toBe(false);
    state = setAggregation(state, 'comparison', 'Aggregate by key');
    expect(state.comparePairs.map((pair) => pair.function)).toEqual(['Sum', 'Sum']);
    state = setPairFunction(state, 1, 'Count');
    state = setAggregation(state, 'reference', 'Aggregate by key');
    expect(state.comparePairs.map((pair) => pair.function)).toEqual(['Sum', 'Count']); // still enabled: unchanged
    state = setAggregation(state, 'comparison', 'None');
    expect(functionColumnEnabled(state)).toBe(true);
    state = setAggregation(state, 'reference', 'None');
    expect(functionColumnEnabled(state)).toBe(false);
    expect(state.comparePairs.map((pair) => pair.function)).toEqual([null, null]);
  });

  it('disables duplicate handling on an aggregated side but keeps its value (R10, Q9)', () => {
    let state = setDuplicateHandling(main(), 'comparison', 'First occurrence');
    state = setAggregation(state, 'comparison', 'Aggregate by key');
    expect(duplicateHandlingDisabled(state, 'comparison')).toBe(true);
    expect(duplicateHandlingDisabled(state, 'reference')).toBe(false);
    expect(toSetupFile(state)).toMatchObject({ ok: true, file: { comparison: { duplicateHandling: 'First occurrence', aggregation: 'Aggregate by key' } } });
    state = setAggregation(state, 'comparison', 'None');
    expect(state.comparison.duplicateHandling).toBe('First occurrence');
  });
});

describe('Swap (SPEC §2, UI-10)', () => {
  it('exchanges files, sheets, pair headers, aggregation and duplicate handling, and keeps the shared settings', () => {
    let state = main();
    state = setAggregation(state, 'comparison', 'Aggregate by key');
    state = setPairFunction(state, 1, 'Count');
    state = setDuplicateHandling(state, 'reference', 'Last occurrence');
    state = { ...state, threshold: '0.01', ignoreSign: true };
    const swapped = swap(state);
    expect(swapped.comparison).toEqual(state.reference);
    expect(swapped.reference).toEqual(state.comparison);
    expect(plain(swapped).comparePairs).toEqual([
      { comparison: 'Notional Amt', reference: 'Notional', function: 'Sum' },
      { comparison: 'Trade Date', reference: 'Trade Date', function: 'Count' },
    ]);
    expect(swapped.threshold).toBe('0.01');
    expect(swapped.ignoreSign).toBe(true);
    expect(plain(swap(swapped))).toEqual(plain(state));
  });
});

describe('Threshold (SPEC §4.6, R20)', () => {
  it('reads plain numbers and gives NaN for empty or non-numeric text', () => {
    expect(parseThreshold('0')).toBe(0);
    expect(parseThreshold(' 0.01 ')).toBe(0.01);
    expect(parseThreshold('-1')).toBe(-1);
    expect(parseThreshold('1e-3')).toBe(0.001);
    expect(parseThreshold('')).toBeNaN();
    expect(parseThreshold('abc')).toBeNaN();
    expect(parseThreshold('1,5')).toBeNaN();
    expect(parseThreshold('Infinity')).toBeNaN();
  });
});

describe('saving a setup (SPEC §4.9)', () => {
  it('writes names and settings only, with the format version', () => {
    expect(toSetupFile(main())).toEqual({ ok: true, file: MAIN });
  });

  it('needs both files and sheets, and a numeric Threshold', () => {
    expect(toSetupFile(initialSetup())).toMatchObject({ ok: false });
    expect(toSetupFile({ ...main(), threshold: 'abc' })).toMatchObject({ ok: false, message: expect.stringContaining('Threshold') });
  });

  it('keeps unfilled pair headers and a negative Threshold, as in a validation scenario', () => {
    const state = addPair({ ...main(), threshold: '-1' }, 'keyPairs');
    const result = toSetupFile(state);
    expect(result.ok && result.file.keyPairs.at(-1)).toEqual({ comparison: null, reference: null });
    expect(result.ok && result.file.threshold).toBe(-1);
  });
});

describe('one setup per folder (decision F22)', () => {
  const saved = (name: string, lastModified: number): SavedSetup => ({ name, key: `${name}|${lastModified}`, lastModified });
  const NEW = 'Pramaan.pramaan.json';

  it('Save setup writes Pramaan.pramaan.json into a folder without setups', () => {
    expect(saveTarget([], null, NEW)).toBe(NEW);
    expect(saveTarget([], 'Gone.pramaan.json', NEW)).toBe(NEW);
  });

  it("overwrites the folder's only setup, whatever it is called", () => {
    expect(saveTarget([saved('Pramaan.pramaan (1).json', 1)], null, NEW)).toBe('Pramaan.pramaan (1).json');
  });

  it('overwrites the setup in use, matched after NFC normalisation, while it is still in the folder', () => {
    const setups = [saved('Main.pramaan.json', 1), saved('Société.pramaan.json', 2)];
    expect(saveTarget(setups, 'Société.pramaan.json'.normalize('NFD'), NEW)).toBe('Société.pramaan.json');
    expect(saveTarget(setups, 'Gone.pramaan.json', NEW)).toBe(NEW);
    expect(saveTarget([...setups, saved(NEW, 3)], null, NEW)).toBe(NEW);
  });

  it('offers every setup, newest first, while any copy is new; then none', () => {
    const setups = [saved('A.pramaan.json', 1), saved('B.pramaan.json', 3), saved('C.pramaan.json', 2)];
    expect(setupsToOffer(setups, new Set()).map((setup) => setup.name)).toEqual(['B.pramaan.json', 'C.pramaan.json', 'A.pramaan.json']);
    expect(setupsToOffer(setups, new Set(setups.map((setup) => setup.key)))).toEqual([]);
    expect(setupsToOffer(setups, new Set([setups[0]!.key, setups[1]!.key]))).toHaveLength(3);
    expect(setupsToOffer([], new Set())).toEqual([]);
  });
});

describe('loading a setup (SPEC §4.9)', () => {
  it('restores every choice and lists nothing when everything matches', () => {
    const restored = restoreSetup(MAIN, FOLDER, headersOf);
    expect(restored.notRestored).toEqual([]);
    expect(toSetupFile(restored.state)).toEqual({ ok: true, file: MAIN });
  });

  it('restores the row filters of a version 2 file, in the sheet\'s spelling, and saves them back (F31)', () => {
    const file: SetupFile = {
      ...MAIN,
      formatVersion: 2,
      comparison: { ...MAIN.comparison, filters: [{ column: 'book', condition: 'In list', values: ['A', 'B'] }] },
      reference: { ...MAIN.reference, filters: [] },
    };
    const restored = restoreSetup(file, FOLDER, headersOf);
    expect(restored.notRestored).toEqual([]);
    expect(plainFilters(restored.state.comparison)).toEqual([{ column: 'Book', condition: 'In list', values: ['A', 'B'] }]);
    expect(toSetupFile(restored.state)).toEqual({
      ok: true,
      file: { ...file, comparison: { ...file.comparison, filters: [{ column: 'Book', condition: 'In list', values: ['A', 'B'] }] } },
    });
  });

  it('keeps a filter whose column the sheet lacks, with its column empty, and lists it (RF-14, F31)', () => {
    const file: SetupFile = {
      ...MAIN,
      formatVersion: 2,
      comparison: {
        ...MAIN.comparison,
        filters: [
          { column: 'Book', condition: 'Equal to', values: ['A'] },
          { column: 'AC Desk', condition: 'Is not null', values: [] },
        ],
      },
      reference: { ...MAIN.reference, filters: [{ column: null, condition: 'Equal to', values: [] }, { column: 'Region', condition: 'Contains', values: ['x'] }] },
    };
    const restored = restoreSetup(file, FOLDER, headersOf);
    expect(restored.notRestored).toEqual(['Comparison filter 2: column AC Desk', 'Reference filter 2: column Region']);
    expect(plainFilters(restored.state.comparison)).toEqual([
      { column: 'Book', condition: 'Equal to', values: ['A'] },
      { column: null, condition: 'Is not null', values: [] },
    ]);
    expect(plainFilters(restored.state.reference)).toEqual([
      { column: null, condition: 'Equal to', values: [] },
      { column: null, condition: 'Contains', values: ['x'] },
    ]);
  });

  it('keeps the filter columns of a side whose headers it can\'t judge, and empties them for a missing file (F31)', () => {
    const file: SetupFile = {
      ...MAIN,
      formatVersion: 2,
      comparison: { ...MAIN.comparison, filters: [{ column: 'Desk', condition: 'Equal to', values: ['x'] }] },
      reference: { ...MAIN.reference, file: 'Gone.xlsx', filters: [{ column: 'Desk', condition: 'Equal to', values: ['x'] }] },
    };
    const restored = restoreSetup(file, FOLDER, () => null);
    expect(restored.notRestored).toEqual([expect.stringContaining('Reference file Gone.xlsx')]);
    expect(restored.state.comparison.filters.map((filter) => filter.column)).toEqual(['Desk']);
    expect(restored.state.reference.filters.map((filter) => filter.column)).toEqual([null]);
  });

  it('leaves a missing header empty and lists only it (UI-15)', () => {
    const file = { ...MAIN, comparePairs: [{ comparison: 'Notional', reference: 'Notional Amount', function: null }, ...MAIN.comparePairs.slice(1)] };
    const restored = restoreSetup(file, FOLDER, headersOf);
    expect(restored.notRestored).toEqual(['Compare Pairs row 1: Reference header Notional Amount']);
    expect(plain(restored.state).comparePairs[0]).toEqual({ comparison: 'Notional', reference: null, function: null });
  });

  it('leaves a missing file or sheet empty, with that side\'s headers, and lists the file or sheet', () => {
    const missingFile = restoreSetup({ ...MAIN, reference: { ...MAIN.reference, file: 'Gone.xlsx' } }, FOLDER, headersOf);
    expect(missingFile.notRestored).toEqual([expect.stringContaining('Reference file Gone.xlsx')]);
    expect(missingFile.state.reference).toMatchObject({ file: null, sheet: null });
    expect(missingFile.state.keyPairs.map((pair) => pair.reference)).toEqual([null, null]);
    const missingSheet = restoreSetup({ ...MAIN, comparison: { ...MAIN.comparison, sheet: 'Gone' } }, FOLDER, headersOf);
    expect(missingSheet.notRestored).toEqual([expect.stringContaining('Comparison sheet Gone')]);
    expect(missingSheet.state.comparison).toMatchObject({ file: 'Comparison.xlsx', sheet: null });
  });

  it('matches file and sheet names after NFC normalisation, restoring the folder\'s spelling (UI-25)', () => {
    const nfd = (text: string) => text.normalize('NFD');
    const file: SetupFile = {
      ...MAIN,
      comparison: { ...MAIN.comparison, file: nfd('Société.xlsx'), sheet: nfd('Opérations') },
      reference: { ...MAIN.reference, file: nfd('Société.xlsx'), sheet: nfd('Référence') },
    };
    const restored = restoreSetup(file, FOLDER, () => null);
    expect(restored.notRestored).toEqual([]);
    expect(restored.state.comparison).toMatchObject({ file: 'Société.xlsx', sheet: 'Opérations' });
    expect(restored.state.reference).toMatchObject({ file: 'Société.xlsx', sheet: 'Référence' });
    expect(restored.state.comparison.file).toBe('Société.xlsx');
  });

  it('keeps an empty function empty and does not apply the Sum default (R19)', () => {
    const file: SetupFile = {
      ...MAIN,
      comparison: { ...MAIN.comparison, aggregation: 'Aggregate by key' },
      comparePairs: [{ ...MAIN.comparePairs[0]!, function: 'Sum' }, { ...MAIN.comparePairs[1]!, function: null }],
    };
    expect(restoreSetup(file, FOLDER, headersOf).state.comparePairs.map((pair) => pair.function)).toEqual(['Sum', null]);
  });

  it('keeps headers it can\'t judge: a sheet whose row 1 fails the header row checks (IN-19)', () => {
    const restored = restoreSetup(MAIN, FOLDER, (file) => (file === 'Comparison.xlsx' ? null : REFERENCE_HEADERS));
    expect(restored.notRestored).toEqual([]);
    expect(restored.state.keyPairs.map((pair) => pair.comparison)).toEqual(['Trade ID', 'Book']);
  });

  it('restores an unfilled header and a negative Threshold as they are (UI-08)', () => {
    const file = { ...MAIN, keyPairs: [...MAIN.keyPairs, { comparison: null, reference: 'Currency' }], threshold: -1 };
    const restored = restoreSetup(file, FOLDER, headersOf);
    expect(restored.notRestored).toEqual([]);
    expect(plain(restored.state).keyPairs[2]).toEqual({ comparison: null, reference: 'Currency' });
    expect(restored.state.threshold).toBe('-1');
  });

  it('gives the engine empty names for a side with no file or sheet', () => {
    expect(toEngineSetup(clearSide(main(), 'reference')).reference).toMatchObject({ file: '', sheet: '' });
    expect(toEngineSetup({ ...main(), threshold: '' }).threshold).toBeNaN();
  });
});

describe('row filters (F31, design §8.4)', () => {
  const DESK_HEADERS = ['Trade ID', 'Desk', 'Notional'];
  const withFilter = (condition: Parameters<typeof setFilterCondition>[3], values: string[] = [], column: string | null = 'Desk') => {
    let state = addFilter(initialSetup(), 'comparison');
    state = setFilterColumn(state, 'comparison', 0, column);
    state = setFilterCondition(state, 'comparison', 0, condition);
    return setFilterValues(state, 'comparison', 0, values);
  };

  it('starts with no filters, and adds an empty Equal to filter with a new id', () => {
    expect(initialSetup().comparison.filters).toEqual([]);
    const state = addFilter(addFilter(initialSetup(), 'reference'), 'reference');
    expect(plainFilters(state.reference)).toEqual([
      { column: null, condition: 'Equal to', values: [] },
      { column: null, condition: 'Equal to', values: [] },
    ]);
    expect(state.reference.filters[0]!.id).not.toBe(state.reference.filters[1]!.id);
    expect(state.comparison.filters).toEqual([]);
  });

  it('removes a filter by index', () => {
    let state = addFilter(addFilter(initialSetup(), 'comparison'), 'comparison');
    state = setFilterColumn(state, 'comparison', 1, 'Desk');
    expect(plainFilters(removeFilter(state, 'comparison', 0).comparison).map((filter) => filter.column)).toEqual(['Desk']);
  });

  it('keeps the values when both conditions take values; going from a list to one value, joins them for Equal to and keeps the first for Contains', () => {
    expect(withFilter('In list', ['A', 'B']).comparison.filters[0]).toMatchObject({ condition: 'In list', values: ['A', 'B'] });
    const list = withFilter('In list', ['A', 'B']);
    expect(setFilterCondition(list, 'comparison', 0, 'Not in list').comparison.filters[0]!.values).toEqual(['A', 'B']);
    expect(setFilterCondition(list, 'comparison', 0, 'Equal to').comparison.filters[0]!.values).toEqual(['A; B']);
    expect(setFilterCondition(list, 'comparison', 0, 'Contains').comparison.filters[0]!.values).toEqual(['A']);
    const one = withFilter('Equal to', ['A']);
    expect(setFilterCondition(one, 'comparison', 0, 'In list').comparison.filters[0]!.values).toEqual(['A']);
    expect(setFilterCondition(one, 'comparison', 0, 'Does not contain').comparison.filters[0]!.values).toEqual(['A']);
  });

  it('joins list values with `; ` and splits values at `;` when moving between the equality conditions (ruling M10, F31d)', () => {
    const values = (state: SetupState) => state.comparison.filters[0]!.values;
    const list = withFilter('In list', ['Barclays', 'Smith, John', 'Citi']);
    expect(values(setFilterCondition(list, 'comparison', 0, 'Equal to'))).toEqual(['Barclays; Smith, John; Citi']);
    expect(values(setFilterCondition(withFilter('Not in list', ['HSBC', 'Citi']), 'comparison', 0, 'Not equal to'))).toEqual(['HSBC; Citi']);
    // A list value holding `;` (from a setup file) is split into separate tags on the way to a list condition.
    expect(values(setFilterCondition(withFilter('In list', ['HSBC; Citi', 'x']), 'comparison', 0, 'Not in list'))).toEqual(['HSBC', 'Citi', 'x']);
    const one = withFilter('Equal to', ['Barclays; Deutsche Bank ;; Smith, John']);
    expect(values(setFilterCondition(one, 'comparison', 0, 'In list'))).toEqual(['Barclays', 'Deutsche Bank', 'Smith, John']);
    expect(values(setFilterCondition(one, 'comparison', 0, 'Not equal to'))).toEqual(['Barclays; Deutsche Bank ;; Smith, John']);
    // Round trip: Equal to -> In list -> Equal to.
    expect(values(setFilterCondition(setFilterCondition(one, 'comparison', 0, 'In list'), 'comparison', 0, 'Equal to'))).toEqual([
      'Barclays; Deutsche Bank; Smith, John',
    ]);
    // Contains and Does not contain keep only the first value, as typed.
    expect(values(setFilterCondition(list, 'comparison', 0, 'Contains'))).toEqual(['Barclays']);
    expect(values(setFilterCondition(one, 'comparison', 0, 'Does not contain'))).toEqual(['Barclays; Deutsche Bank ;; Smith, John']);
  });

  it('keeps no value when the condition takes none, and none comes back when it takes values again', () => {
    for (const condition of ['Is null', 'Is not null', 'Is null or empty', 'Is not null or empty'] as const) {
      expect(setFilterCondition(withFilter('In list', ['A', 'B']), 'comparison', 0, condition).comparison.filters[0]!.values).toEqual([]);
    }
    const none = setFilterCondition(withFilter('Equal to', ['A']), 'comparison', 0, 'Is null');
    expect(setFilterCondition(none, 'comparison', 0, 'Equal to').comparison.filters[0]!.values).toEqual([]);
  });

  it('drops values that are blank after text cleaning, and keeps the others as typed', () => {
    const state = withFilter('In list', ['FX-LDN ', '', '   ', '\n', ' 1,250.00', 'IR-LDN']);
    expect(state.comparison.filters[0]!.values).toEqual(['FX-LDN ', ' 1,250.00', 'IR-LDN']);
  });

  it('sets the column and changes nothing else', () => {
    const state = setFilterColumn(withFilter('In list', ['A']), 'comparison', 0, null);
    expect(plainFilters(state.comparison)).toEqual([{ column: null, condition: 'In list', values: ['A'] }]);
  });

  it('splits a pasted list on line breaks and semicolons only, keeping commas and spaces, and drops blank parts (Review Focus 4, F31d)', () => {
    expect(parseListPaste('FX-LDN\n1,250.00\n\nIR-LDN\n')).toEqual(['FX-LDN', '1,250.00', 'IR-LDN']);
    expect(parseListPaste('A\r\nB\rC\n  \r\n D ,E')).toEqual(['A', 'B', 'C', ' D ,E']);
    expect(parseListPaste('HSBC; Citi')).toEqual(['HSBC', ' Citi']);
    expect(parseListPaste('HSBC;Citi;\nSmith, John ;; \n;')).toEqual(['HSBC', 'Citi', 'Smith, John ']);
    expect(parseListPaste(';')).toEqual([]);
  });

  it('shows list values as separate, cleaned tags (listTags, F31d)', () => {
    expect(listTags(['HSBC; Citi', ' x ', 'Smith, John'])).toEqual(['HSBC', 'Citi', 'x', 'Smith, John']);
    expect(listTags(['a;;', ' ; '])).toEqual(['a']);
    expect(parseListPaste('one\u2028two')).toEqual(['one\u2028two']);
    expect(parseListPaste('')).toEqual([]);
    expect(parseListPaste('\n\n')).toEqual([]);
  });

  it('finds the other sheet\'s spelling of a filter\'s column, or null (copy to the other side)', () => {
    const state = withFilter('Equal to', ['FX-LDN']);
    expect(copyTarget(state, 'comparison', 0, ['TRADE ID', 'DESK'])).toBe('DESK');
    expect(copyTarget(state, 'comparison', 0, ['Trade ID', 'Book'])).toBeNull();
    expect(copyTarget(state, 'comparison', 0, null)).toBeNull();
    expect(copyTarget(state, 'comparison', 0, ['Desk', ' desk '])).toBeNull(); // ambiguous on the other sheet
    expect(copyTarget(withFilter('Equal to', ['x'], null), 'comparison', 0, DESK_HEADERS)).toBeNull();
    expect(copyTarget(state, 'comparison', 5, DESK_HEADERS)).toBeNull();
  });

  it('copies a filter to the other side, appending it with a new id and the other sheet\'s spelling', () => {
    const state = withFilter('In list', ['A', 'B']);
    const copied = copyFilter(state, 'comparison', 0, ['Trade ID', 'DESK']);
    expect(plainFilters(copied.reference)).toEqual([{ column: 'DESK', condition: 'In list', values: ['A', 'B'] }]);
    expect(copied.comparison).toBe(state.comparison);
    expect(copied.reference.filters[0]!.id).not.toBe(state.comparison.filters[0]!.id);
    // the copy is its own: editing it leaves the original alone
    const edited = setFilterValues(copied, 'reference', 0, ['Z']);
    expect(edited.comparison.filters[0]!.values).toEqual(['A', 'B']);
    expect(copyFilter(copied, 'reference', 0, ['Desk', 'Notional']).comparison.filters).toHaveLength(2);
  });

  it('does nothing when the other sheet lacks the column', () => {
    const state = withFilter('Equal to', ['A']);
    expect(copyFilter(state, 'comparison', 0, ['Trade ID'])).toBe(state);
    expect(copyFilter(state, 'comparison', 0, null)).toBe(state);
  });

  it('keeps a filter\'s column wherever the new sheet has it, in its spelling, and empties it otherwise', () => {
    let state = withFilter('Equal to', ['A'], 'Desk');
    state = addFilter(state, 'comparison');
    state = setFilterColumn(state, 'comparison', 1, 'Region');
    const kept = keepPairsWhereHeadersExist(state, 'comparison', ['Trade ID', 'desk']);
    expect(kept.comparison.filters.map((filter) => filter.column)).toEqual(['desk', null]);
    expect(kept.comparison.filters.map((filter) => filter.values)).toEqual([['A'], []]);
    // the other side is left alone
    const other = addFilter(state, 'reference');
    expect(keepPairsWhereHeadersExist(setFilterColumn(other, 'reference', 0, 'Desk'), 'comparison', ['Trade ID']).reference.filters[0]!.column).toBe('Desk');
  });

  it('empties the filter columns when a side is cleared', () => {
    const state = clearSide(withFilter('Equal to', ['A']), 'comparison');
    expect(plainFilters(state.comparison)).toEqual([{ column: null, condition: 'Equal to', values: ['A'] }]);
  });

  it('reconciles filter columns with the rescanned folder like pair headers', () => {
    const file: SetupFile = {
      ...MAIN,
      formatVersion: 2,
      comparison: { ...MAIN.comparison, filters: [{ column: 'Book', condition: 'Equal to', values: ['A'] }] },
      reference: { ...MAIN.reference, filters: [{ column: 'Book', condition: 'Equal to', values: ['A'] }] },
    };
    const restored = restoreSetup(file, FOLDER, headersOf).state;
    const renamed = (name: string, sheet: string) => (name === 'Reference.xlsx' ? ['Trade ID', 'Ledger Book', 'Notional Amt'] : headersOf(name, sheet));
    const state = reconcileWithFolder(restored, FOLDER, renamed);
    expect(state.comparison.filters.map((filter) => filter.column)).toEqual(['Book']);
    expect(state.reference.filters.map((filter) => filter.column)).toEqual([null]);
  });

  it('gives the engine the filters without their ids', () => {
    const engine = toEngineSetup(withFilter('In list', ['A', 'B']));
    expect(engine.comparison.filters).toEqual([{ column: 'Desk', condition: 'In list', values: ['A', 'B'] }]);
    expect(Object.keys(engine.comparison.filters[0]!).sort()).toEqual(['column', 'condition', 'values']);
    expect(engine.reference.filters).toEqual([]);
  });

  it('Swap moves the filters with their files, and Swap, Save setup, Load, Swap gives the original back (Review Focus 3)', () => {
    const file: SetupFile = {
      ...MAIN,
      formatVersion: 2,
      comparison: { ...MAIN.comparison, filters: [{ column: 'Book', condition: 'In list', values: ['A', 'B'] }] },
      reference: { ...MAIN.reference, filters: [{ column: 'Book', condition: 'Not equal to', values: ['C'] }] },
    };
    const state = restoreSetup(file, FOLDER, headersOf).state;
    const swapped = swap(state);
    expect(plainFilters(swapped.comparison)).toEqual([{ column: 'Book', condition: 'Not equal to', values: ['C'] }]);
    expect(plainFilters(swapped.reference)).toEqual([{ column: 'Book', condition: 'In list', values: ['A', 'B'] }]);
    const result = toSetupFile(swapped);
    if (!result.ok) throw new Error(result.message);
    const reloaded = restoreSetup(result.file, FOLDER, headersOf);
    expect(reloaded.notRestored).toEqual([]);
    expect(toSetupFile(swap(reloaded.state))).toEqual({ ok: true, file });
  });
});
