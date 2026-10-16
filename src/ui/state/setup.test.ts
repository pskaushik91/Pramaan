import { describe, expect, it } from 'vitest';
import type { SetupFile } from '../../setup/setup-file';
import {
  addPair,
  clearSide,
  duplicateHandlingDisabled,
  functionColumnEnabled,
  headerOptions,
  initialSetup,
  keepPairsWhereHeadersExist,
  movePair,
  parseThreshold,
  reconcileWithFolder,
  removePair,
  restoreSetup,
  sameFileAndSheet,
  selectFile,
  selectSheet,
  setAggregation,
  setDuplicateHandling,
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

  it('restores the sides of a version 2 file (restoring its row filters is a later step)', () => {
    const file: SetupFile = {
      ...MAIN,
      formatVersion: 2,
      comparison: { ...MAIN.comparison, filters: [{ column: 'Desk', condition: 'Equal to', values: ['FX'] }] },
      reference: { ...MAIN.reference, filters: [] },
    };
    const restored = restoreSetup(file, FOLDER, headersOf);
    expect(restored.notRestored).toEqual([]);
    expect(toSetupFile(restored.state)).toEqual({ ok: true, file: MAIN });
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
