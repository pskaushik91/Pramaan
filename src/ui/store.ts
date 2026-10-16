/**
 * The app's state (Zustand). It wires the folder layer and the engine to the setup screen. The setup transitions
 * themselves are the pure functions in `state/setup.ts`; this store only reads files, keeps what was read, and calls
 * the engine. It holds no comparison logic.
 */
import { create } from 'zustand';
import {
  checkHeaderRow,
  finishRun,
  headerTexts,
  listSheets,
  readSheet,
  sameName,
  startRun,
  type AggregationFunction,
  type Aggregation,
  type DuplicateHandling,
  type FilterCondition,
  type PreparedData,
  type Results,
  type Setup,
  type Sheet,
  type SourceFile,
} from '../engine';
import {
  classifyEntry,
  createFolderChooser,
  FILE_CHANGED_MESSAGE,
  FolderReadError,
  type Folder,
  detectFolderSupport,
  folderLabels,
  type FolderChooser,
  type FolderEntry,
  type FolderSupport,
} from '../folder';
import { exportBaseName, freeExportName, numberedExportName } from '../export/file-name';
import { isSetupFileText, parseSetupFile, SAVED_SETUP_FILE_NAME, serialiseSetupFile, SETUP_FILE_MAX_BYTES } from '../setup/setup-file';
import { screenLabels } from './state/labels';
import { duplicatePopupText, savedSetupNotice } from './state/messages';
import * as transitions from './state/setup';
import type { FolderModel, HeadersOf, PairTable, SavedSetup, SetupState, SideKey } from './state/setup';

export interface ListedFile {
  name: string;
  /** Identifies this copy of the file: its name, size and modification time when the folder was scanned. */
  key: string;
  readable: boolean;
  sheetNames: string[];
}

export interface Listing {
  files: ListedFile[];
  /** Setup files at the top level of the folder (SPEC §4.9 "Saved setups"), found by content (decision F22), newest first. */
  setups: SavedSetup[];
}

/** A sheet read when it was selected: its row-1 headers, and the header row check's message if row 1 fails it. */
export type SheetEntry = { status: 'ready'; sheet: Sheet; headers: string[]; headerMessage: string | null } | { status: 'unreadable' };

export interface Notice {
  tone: 'info' | 'warning' | 'error';
  title: string;
  items?: string[];
}

/** The sheets a run read, kept for the Duplicate Review screen opened from its results. */
export interface RunSheets {
  comparison: Sheet;
  reference: Sheet;
}

/** A finished run: its Setup, its results, when Run was clicked (ms since the epoch) and the sheets it read. */
export interface FinishedRun {
  setup: Setup;
  results: Results;
  ranAt: number;
  sheets: RunSheets;
}

export interface AppState {
  support: FolderSupport;
  folder: Folder | null;
  scanning: boolean;
  /** How many folder scans have finished; shown on the folder panel so tests can wait for a scan. */
  scans: number;
  listing: Listing | null;
  sheets: Record<string, SheetEntry>;
  setup: SetupState;
  folderNotice: Notice | null;
  /** What loading a setup did; shown in the folder panel's Saved setups. */
  setupNotice: Notice | null;
  /** What Save setup did; shown next to Save setup, in the Run section. */
  saveNotice: Notice | null;
  /** The load pop-up (decision F22): the folder's saved setups, offered when it is chosen or a new copy appears. */
  setupOffer: SavedSetup[] | null;
  /** The saved setup in use: the one last loaded from, or saved to, this folder. Save setup overwrites it. */
  setupInUse: string | null;
  runFailures: string[] | null;
  running: boolean;
  /** The duplicate confirmation pop-up (SPEC §6.5), with the prepared run waiting for Proceed. */
  popup: { text: string; setup: Setup; prepared: PreparedData; sheets: RunSheets; ranAt: number } | null;
  results: FinishedRun | null;
  /** Export to Excel is writing the workbook. */
  exporting: boolean;
  /** Where the last export went, or why it failed. */
  exportNotice: Notice | null;
  screen: 'setup' | 'results';
  /**
   * The Duplicate Review screen (SPEC §6.7). From the live key check it opens on the first key that repeats on
   * `side`, for the setup on screen; from the results' Duplicates section it opens on `compositeKey`, for the run.
   */
  review: { source: 'setup'; side: 'Comparison' | 'Reference' } | { source: 'results'; compositeKey: string } | null;

  chooseFolder(): Promise<void>;
  /** Rescan (live folder mode) or Choose folder again (read-only folder mode). */
  refreshFolder(): Promise<void>;
  selectFile(side: SideKey, file: string | null): void;
  selectSheet(side: SideKey, sheet: string | null): void;
  setPairHeader(table: PairTable, index: number, side: SideKey, header: string | null): void;
  setPairFunction(index: number, fn: AggregationFunction | null): void;
  addPair(table: PairTable): void;
  removePair(table: PairTable, index: number): void;
  movePair(table: PairTable, from: number, to: number): void;
  setAggregation(side: SideKey, aggregation: Aggregation): void;
  setDuplicateHandling(side: SideKey, handling: DuplicateHandling): void;
  setThreshold(text: string): void;
  setIgnoreSign(on: boolean): void;
  swap(): void;
  /** Row filters (F31). */
  addFilter(side: SideKey): void;
  removeFilter(side: SideKey, index: number): void;
  setFilterColumn(side: SideKey, index: number, column: string | null): void;
  setFilterCondition(side: SideKey, index: number, condition: FilterCondition): void;
  setFilterValues(side: SideKey, index: number, values: string[]): void;
  /** Appends a copy of a filter to the other side, when the other sheet has its column. */
  copyFilter(side: SideKey, index: number): void;
  loadSavedSetup(name: string): Promise<void>;
  /** Loads a setup file's text; false when it isn't a setup this version can load. */
  loadSetupText(text: string, name: string): boolean;
  /** Save setup (decision F22): writes the folder's one setup file, overwriting it without asking. */
  saveSetup(): Promise<void>;
  dismissSetupNotice(): void;
  dismissSaveNotice(): void;
  dismissSetupOffer(): void;
  run(): Promise<void>;
  proceed(): void;
  cancelPopup(): void;
  openReview(side: 'Comparison' | 'Reference'): void;
  /** Opens Duplicate Review from the results' Duplicates section, on one key. */
  openRunReview(compositeKey: string): void;
  closeReview(): void;
  backToSetup(): void;
  /** Export to Excel (SPEC §9.4): writes the workbook to the folder, or saves it as a download. */
  exportResults(): Promise<void>;
  dismissExportNotice(): void;
}

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** File bytes read at the last scan, by file key. Cached per scan; Run reads the files again (SPEC §3). */
let bytesByKey = new Map<string, Uint8Array>();

/** Keys of the saved setup copies already offered, loaded or saved since the folder was chosen (decision F22). */
let seenSetupKeys = new Set<string>();
/** True from Choose folder until that folder is opened: a newly chosen folder starts with nothing seen. */
let freshChoice = false;

const nfc = (name: string) => name.normalize('NFC');
const entryKey = (entry: FolderEntry) => `${nfc(entry.name)}|${entry.size}|${entry.lastModified}`;
const sheetKey = (fileKey: string, sheet: string) => `${fileKey}\u0000${nfc(sheet)}`;

function folderModel(listing: Listing | null): FolderModel {
  return { files: listing?.files ?? [] };
}

function listedFile(listing: Listing | null, name: string | null): ListedFile | null {
  if (!listing || name === null) return null;
  return listing.files.find((file) => file.readable && sameName(file.name, name)) ?? null;
}

/** The sheet chosen on a side, if it has been read. */
export function selectedSheet(state: Pick<AppState, 'listing' | 'sheets' | 'setup'>, side: SideKey): SheetEntry | null {
  const file = listedFile(state.listing, state.setup[side].file);
  const sheet = state.setup[side].sheet;
  if (!file || sheet === null) return null;
  return state.sheets[sheetKey(file.key, sheet)] ?? null;
}

async function scanFolder(folder: Folder): Promise<{ listing: Listing; bytes: Map<string, Uint8Array> }> {
  const entries = await folder.list();
  const bytes = new Map<string, Uint8Array>();
  const files: ListedFile[] = [];
  const setups: SavedSetup[] = [];
  for (const entry of entries) {
    const kind = classifyEntry(entry.name);
    if (kind === 'setup' && (await isSavedSetup(folder, entry))) setups.push({ name: entry.name, key: entryKey(entry), lastModified: entry.lastModified });
    if (kind !== 'spreadsheet') continue;
    const key = entryKey(entry);
    let data: Uint8Array | null = null;
    try {
      data = await folder.read(entry.name);
    } catch {
      data = null;
    }
    const sheets = data ? listSheets(entry.name, data) : ({ ok: false } as const);
    if (data && sheets.ok) bytes.set(key, data);
    files.push({ name: entry.name, key, readable: sheets.ok, sheetNames: sheets.ok ? sheets.sheetNames : [] });
  }
  const byName = (a: string, b: string) => a.localeCompare(b, 'en', { sensitivity: 'base' });
  files.sort((a, b) => byName(a.name, b.name));
  return { listing: { files, setups: transitions.newestFirst(setups) }, bytes };
}

/** A `.json` file is a saved setup when its content says so, whatever its name (decision F22). */
async function isSavedSetup(folder: Folder, entry: FolderEntry): Promise<boolean> {
  if (entry.size > SETUP_FILE_MAX_BYTES) return false;
  try {
    return isSetupFileText(new TextDecoder('utf-8').decode(await folder.read(entry.name)));
  } catch {
    return false;
  }
}

/** Exposes the last run to the end-to-end tests, when a test has asked for it before the app loaded. */
function publishForTests(run: FinishedRun): void {
  const hook = (window as unknown as { __PRAMAAN_E2E__?: { lastRun?: unknown } }).__PRAMAAN_E2E__;
  if (hook) hook.lastRun = { setup: run.setup, results: run.results, ranAt: run.ranAt };
}

let chooser: FolderChooser | null = null;

export const useAppStore = create<AppState>()((set, get) => {
  /** Reads a sheet from the cached bytes, once per file copy and sheet. */
  const loadSheet = (file: ListedFile, sheetName: string): SheetEntry => {
    const key = sheetKey(file.key, sheetName);
    const cached = get().sheets[key];
    if (cached) return cached;
    const bytes = bytesByKey.get(file.key);
    const read = bytes ? readSheet(file.name, bytes, sheetName) : null;
    let entry: SheetEntry = { status: 'unreadable' };
    if (read?.ok) {
      const failure = checkHeaderRow(read.sheet, 'Comparison');
      entry = { status: 'ready', sheet: read.sheet, headers: headerTexts(read.sheet), headerMessage: failure?.message ?? null };
    }
    set((state) => ({ sheets: { ...state.sheets, [key]: entry } }));
    return entry;
  };

  /** Headers of a file's sheet for the setup transitions: null when unknown or when row 1 fails its checks. */
  const headersOf: HeadersOf = (fileName, sheetName) => {
    const file = listedFile(get().listing, fileName);
    if (!file) return null;
    const entry = loadSheet(file, sheetName);
    return entry.status === 'ready' && entry.headerMessage === null ? entry.headers : null;
  };

  /** After a side's sheet changes: read it, and keep the pairs wherever their headers exist in it (SPEC §4.9). */
  const afterSheetChange = (side: SideKey) => {
    const { file, sheet } = get().setup[side];
    if (file === null || sheet === null) return;
    const headers = headersOf(file, sheet);
    if (headers) set((state) => ({ setup: transitions.keepPairsWhereHeadersExist(state.setup, side, headers) }));
  };

  const update = (change: (setup: SetupState) => SetupState) => set((state) => ({ setup: change(state.setup) }));

  const openFolder = async (folder: Folder) => {
    if (freshChoice) {
      freshChoice = false;
      seenSetupKeys = new Set();
      set({ setupInUse: null });
    }
    set({ folder, scanning: true, folderNotice: null, runFailures: null, setupOffer: null });
    try {
      const { listing, bytes } = await scanFolder(folder);
      bytesByKey = bytes;
      set({ listing, sheets: {} });
      const setup = transitions.reconcileWithFolder(get().setup, folderModel(listing), headersOf);
      // Offered in the same update that counts the scan, so the pop-up is up once the scan is shown as done.
      const offer = transitions.setupsToOffer(listing.setups, seenSetupKeys);
      for (const saved of offer) seenSetupKeys.add(saved.key);
      set((state) => ({ setup, scanning: false, scans: state.scans + 1, setupOffer: offer.length > 0 ? offer : null }));
    } catch {
      set((state) => ({ scanning: false, scans: state.scans + 1, folderNotice: { tone: 'error', title: 'The folder could not be read. Choose it again.' } }));
    }
  };

  /** Run was clicked at `ranAt`; the duplicate pop-up may have paused the run in between. */
  const finish = (setup: Setup, prepared: PreparedData, sheets: RunSheets, ranAt: number) => {
    const results: FinishedRun = { setup, results: finishRun(setup, prepared), ranAt, sheets };
    set({ results, screen: 'results', popup: null, running: false, review: null, exportNotice: null });
    publishForTests(results);
  };

  if (detectFolderSupport() !== 'unsupported') chooser = createFolderChooser((folder) => void openFolder(folder));

  return {
    support: detectFolderSupport(),
    folder: null,
    scanning: false,
    scans: 0,
    listing: null,
    sheets: {},
    setup: transitions.initialSetup(),
    folderNotice: null,
    setupNotice: null,
    saveNotice: null,
    setupOffer: null,
    setupInUse: null,
    runFailures: null,
    running: false,
    popup: null,
    results: null,
    exporting: false,
    exportNotice: null,
    screen: 'setup',
    review: null,

    async chooseFolder() {
      if (!chooser) return;
      freshChoice = true;
      try {
        await chooser.choose();
        // Live folder mode has opened the chosen folder by now, or the picker was cancelled: either way the next
        // scan is not a fresh choice. (Read-only folder mode's folder arrives later, through the folder input.)
        if (chooser.support === 'live') freshChoice = false;
      } catch {
        set({ folderNotice: { tone: 'error', title: 'The folder could not be opened.' } });
      }
    },

    async refreshFolder() {
      const { folder } = get();
      if (!chooser || !folder) return;
      freshChoice = false;
      try {
        await chooser.refresh(folder);
      } catch {
        set({ folderNotice: { tone: 'error', title: 'The folder could not be opened.' } });
      }
    },

    selectFile(side, file) {
      update((setup) => transitions.selectFile(setup, side, file, folderModel(get().listing)));
      afterSheetChange(side);
    },

    selectSheet(side, sheet) {
      update((setup) => transitions.selectSheet(setup, side, sheet));
      afterSheetChange(side);
    },

    setPairHeader(table, index, side, header) {
      const reference = selectedSheet(get(), 'reference');
      const referenceHeaders = reference?.status === 'ready' ? reference.headers : null;
      update((setup) => transitions.setPairHeader(setup, table, index, side, header, referenceHeaders));
    },

    setPairFunction: (index, fn) => update((setup) => transitions.setPairFunction(setup, index, fn)),
    addPair: (table) => update((setup) => transitions.addPair(setup, table)),
    removePair: (table, index) => update((setup) => transitions.removePair(setup, table, index)),
    movePair: (table, from, to) => update((setup) => transitions.movePair(setup, table, from, to)),
    setAggregation: (side, aggregation) => update((setup) => transitions.setAggregation(setup, side, aggregation)),
    setDuplicateHandling: (side, handling) => update((setup) => transitions.setDuplicateHandling(setup, side, handling)),
    setThreshold: (text) => update((setup) => transitions.setThreshold(setup, text)),
    setIgnoreSign: (on) => update((setup) => transitions.setIgnoreSign(setup, on)),
    swap: () => update(transitions.swap),

    addFilter: (side) => update((setup) => transitions.addFilter(setup, side)),
    removeFilter: (side, index) => update((setup) => transitions.removeFilter(setup, side, index)),
    setFilterColumn: (side, index, column) => update((setup) => transitions.setFilterColumn(setup, side, index, column)),
    setFilterCondition: (side, index, condition) => update((setup) => transitions.setFilterCondition(setup, side, index, condition)),
    setFilterValues: (side, index, values) => update((setup) => transitions.setFilterValues(setup, side, index, values)),
    copyFilter(side, index) {
      const other = selectedSheet(get(), side === 'comparison' ? 'reference' : 'comparison');
      const headers = other?.status === 'ready' && other.headerMessage === null ? other.headers : null;
      update((setup) => transitions.copyFilter(setup, side, index, headers));
    },

    async loadSavedSetup(name) {
      const { folder } = get();
      if (!folder) return;
      set({ setupOffer: null });
      try {
        const bytes = await folder.read(name);
        if (get().loadSetupText(new TextDecoder('utf-8').decode(bytes), name)) set({ setupInUse: name });
      } catch (error) {
        const title = error instanceof FolderReadError && error.reason === 'changed' ? FILE_CHANGED_MESSAGE : `${name} could not be read.`;
        set({ setupNotice: { tone: 'error', title }, saveNotice: null });
      }
    },

    loadSetupText(text, name) {
      const parsed = parseSetupFile(text);
      if (!parsed.ok) {
        set({ setupNotice: { tone: 'error', title: `${name}: ${parsed.message}` }, saveNotice: null });
        return false;
      }
      const restored = transitions.restoreSetup(parsed.setup, folderModel(get().listing), headersOf);
      set({
        setup: restored.state,
        // A setup picked from disk is not one of the folder's: Save setup picks its file afresh.
        setupInUse: null,
        runFailures: null,
        saveNotice: null,
        setupNotice:
          restored.notRestored.length > 0
            ? { tone: 'warning', title: `Loaded ${name}. Some parts could not be restored and were left empty:`, items: restored.notRestored }
            : { tone: 'info', title: `Loaded ${name}.` },
      });
      return true;
    },

    async saveSetup() {
      const { folder, setup } = get();
      // The last notices go at once, so a second save's notice is clearly new.
      set({ setupNotice: null, saveNotice: null });
      const file = transitions.toSetupFile(setup);
      if (!file.ok) {
        set({ saveNotice: { tone: 'error', title: file.message } });
        return;
      }
      if (!folder) return;
      try {
        // Asked first, while the click still counts as the user's: the browser may prompt for write access.
        const canWrite = await folder.checkWritePermission();
        const name = canWrite ? transitions.saveTarget(get().listing?.setups ?? [], get().setupInUse, SAVED_SETUP_FILE_NAME) : SAVED_SETUP_FILE_NAME;
        const outcome = await folder.write(name, new TextEncoder().encode(serialiseSetupFile(file.file)), 'application/json');
        if (outcome === 'folder') {
          // List the saved copy, and count it as seen so Rescan doesn't offer the setup that is on screen.
          const entry = (await folder.list()).find((candidate) => sameName(candidate.name, name));
          if (entry) {
            const saved: SavedSetup = { name: entry.name, key: entryKey(entry), lastModified: entry.lastModified };
            seenSetupKeys.add(saved.key);
            set((state) => ({
              setupInUse: saved.name,
              listing: state.listing && {
                ...state.listing,
                setups: transitions.newestFirst([...state.listing.setups.filter((other) => !sameName(other.name, saved.name)), saved]),
              },
            }));
          }
        }
        set({ saveNotice: { tone: 'info', title: savedSetupNotice(name, outcome, folder.name, folderLabels(folder.mode).refresh) } });
      } catch {
        set({ saveNotice: { tone: 'error', title: 'The setup could not be saved. Try again.' } });
      }
    },

    dismissSetupNotice: () => set({ setupNotice: null }),
    dismissSaveNotice: () => set({ saveNotice: null }),
    dismissSetupOffer: () => set({ setupOffer: null }),

    async run() {
      const { folder } = get();
      if (!folder || get().running) return;
      set({ running: true, runFailures: null });
      const ranAt = Date.now();
      const setup = transitions.toEngineSetup(get().setup);
      const read = new Map<string, Uint8Array | null>();
      const sourceFile = async (name: string): Promise<SourceFile> => {
        if (name === '') return { name, bytes: null };
        if (!read.has(nfc(name))) {
          try {
            read.set(nfc(name), await folder.read(name));
          } catch (error) {
            if (error instanceof FolderReadError && error.reason === 'changed') throw error;
            read.set(nfc(name), null);
          }
        }
        return { name, bytes: read.get(nfc(name))! };
      };
      let files: { comparison: SourceFile; reference: SourceFile };
      try {
        files = { comparison: await sourceFile(setup.comparison.file), reference: await sourceFile(setup.reference.file) };
      } catch {
        set({ running: false, runFailures: [FILE_CHANGED_MESSAGE] });
        return;
      }
      const started = startRun(setup, files);
      if (!started.ok) {
        set({ running: false, runFailures: started.failures.map((failure) => failure.message) });
        return;
      }
      if (started.duplicateCounts.total > 0) {
        set({ popup: { text: duplicatePopupText(started.duplicateCounts, screenLabels(setup)), setup, prepared: started.prepared, sheets: started.sheets, ranAt } });
        return;
      }
      finish(setup, started.prepared, started.sheets, ranAt);
    },

    proceed() {
      const { popup } = get();
      if (popup) finish(popup.setup, popup.prepared, popup.sheets, popup.ranAt);
    },

    cancelPopup: () => set({ popup: null, running: false }),
    openReview: (side) => set({ review: { source: 'setup', side } }),
    openRunReview: (compositeKey) => set({ review: { source: 'results', compositeKey } }),
    closeReview: () => set({ review: null }),
    backToSetup: () => set({ screen: 'setup', review: null, exportNotice: null }),

    async exportResults() {
      const { folder, results: run } = get();
      if (!folder || !run || get().exporting) return;
      set({ exporting: true, exportNotice: null });
      try {
        // The name carries the local date and time at which Export to Excel was clicked.
        const now = new Date();
        const base = exportBaseName(run.setup.comparison.file, run.setup.reference.file, {
          year: now.getFullYear(),
          month: now.getMonth() + 1,
          day: now.getDate(),
          hours: now.getHours(),
          minutes: now.getMinutes(),
        });
        // Asked first, while the click still counts as the user's: the browser may prompt for write access.
        const canWrite = await folder.checkWritePermission();
        const name = canWrite ? await freeExportName(base, (candidate) => folder.exists(candidate)) : numberedExportName(base, 1);
        // ExcelJS is loaded only when the first export is made.
        const { buildExportWorkbook } = await import('../export/workbook');
        const bytes = await buildExportWorkbook(run);
        const outcome = await folder.write(name, bytes, XLSX_MIME);
        set({ exportNotice: { tone: 'info', title: outcome === 'folder' ? `Exported ${name} to the folder.` : `Exported ${name} as a download.` } });
      } catch {
        set({ exportNotice: { tone: 'error', title: 'The workbook could not be exported. Try again.' } });
      } finally {
        set({ exporting: false });
      }
    },

    dismissExportNotice: () => set({ exportNotice: null }),
  };
});
