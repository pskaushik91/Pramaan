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
  type FolderChooser,
  type FolderSupport,
} from '../folder';
import { exportBaseName, freeExportName, numberedExportName } from '../export/file-name';
import { parseSetupFile, serialiseSetupFile } from '../setup/setup-file';
import { duplicatePopupText } from './state/messages';
import * as transitions from './state/setup';
import type { FolderModel, HeadersOf, PairTable, SetupState, SideKey } from './state/setup';

export interface ListedFile {
  name: string;
  /** Identifies this copy of the file: its name, size and modification time when the folder was scanned. */
  key: string;
  readable: boolean;
  sheetNames: string[];
}

export interface Listing {
  files: ListedFile[];
  /** Setup files at the top level of the folder (SPEC §4.9 "Saved setups"). */
  setups: string[];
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

export type SaveResult = { status: 'saved' } | { status: 'exists'; fileName: string } | { status: 'invalid'; message: string };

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
  setupNotice: Notice | null;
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
  loadSavedSetup(name: string): Promise<void>;
  loadSetupText(text: string, name: string): void;
  saveSetup(name: string, overwrite: boolean): Promise<SaveResult>;
  dismissSetupNotice(): void;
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

const nfc = (name: string) => name.normalize('NFC');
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
  const setups: string[] = [];
  for (const entry of entries) {
    const kind = classifyEntry(entry.name);
    if (kind === 'setup') setups.push(entry.name);
    if (kind !== 'spreadsheet') continue;
    const key = `${nfc(entry.name)}|${entry.size}|${entry.lastModified}`;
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
  setups.sort(byName);
  return { listing: { files, setups }, bytes };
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
    set({ folder, scanning: true, folderNotice: null, runFailures: null });
    try {
      const { listing, bytes } = await scanFolder(folder);
      bytesByKey = bytes;
      set({ listing, sheets: {} });
      const setup = transitions.reconcileWithFolder(get().setup, folderModel(listing), headersOf);
      set((state) => ({ setup, scanning: false, scans: state.scans + 1 }));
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
      try {
        await chooser.choose();
      } catch {
        set({ folderNotice: { tone: 'error', title: 'The folder could not be opened.' } });
      }
    },

    async refreshFolder() {
      const { folder } = get();
      if (!chooser || !folder) return;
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

    async loadSavedSetup(name) {
      const { folder } = get();
      if (!folder) return;
      try {
        const bytes = await folder.read(name);
        get().loadSetupText(new TextDecoder('utf-8').decode(bytes), name);
      } catch (error) {
        const title = error instanceof FolderReadError && error.reason === 'changed' ? FILE_CHANGED_MESSAGE : `${name} could not be read.`;
        set({ setupNotice: { tone: 'error', title } });
      }
    },

    loadSetupText(text, name) {
      const parsed = parseSetupFile(text);
      if (!parsed.ok) {
        set({ setupNotice: { tone: 'error', title: `${name}: ${parsed.message}` } });
        return;
      }
      const restored = transitions.restoreSetup(parsed.setup, folderModel(get().listing), headersOf);
      set({
        setup: restored.state,
        runFailures: null,
        setupNotice:
          restored.notRestored.length > 0
            ? { tone: 'warning', title: `Loaded ${name}. Some parts could not be restored and were left empty:`, items: restored.notRestored }
            : { tone: 'info', title: `Loaded ${name}.` },
      });
    },

    async saveSetup(name, overwrite) {
      const { folder, setup } = get();
      const problem = transitions.setupNameProblem(name);
      if (problem) return { status: 'invalid', message: problem };
      const file = transitions.toSetupFile(setup);
      if (!file.ok) return { status: 'invalid', message: file.message };
      if (!folder) return { status: 'invalid', message: 'Choose a folder first.' };
      const fileName = `${transitions.setupBaseName(name)}.pramaan.json`;
      if (!overwrite && (await folder.checkWritePermission()) && (await folder.exists(fileName))) return { status: 'exists', fileName };
      const outcome = await folder.write(fileName, new TextEncoder().encode(serialiseSetupFile(file.file)), 'application/json');
      if (outcome === 'folder') {
        set((state) => {
          const setups = state.listing?.setups ?? [];
          const listed = setups.some((setupName) => sameName(setupName, fileName));
          return {
            listing: state.listing && !listed ? { ...state.listing, setups: [...setups, fileName].sort((a, b) => a.localeCompare(b, 'en')) } : state.listing,
          };
        });
      }
      set({
        setupNotice: {
          tone: 'info',
          title: outcome === 'folder' ? `Saved ${fileName} to the folder.` : `Saved ${fileName} as a download.`,
        },
      });
      return { status: 'saved' };
    },

    dismissSetupNotice: () => set({ setupNotice: null }),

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
        set({ popup: { text: duplicatePopupText(started.duplicateCounts), setup, prepared: started.prepared, sheets: started.sheets, ranAt } });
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
