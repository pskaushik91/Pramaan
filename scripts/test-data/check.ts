/**
 * Consistency and coverage check for `test-data/`.
 *
 * Run: `npm run check:test-data`. Also imported by tests/test-data/coverage.test.ts.
 * It reads generated files only; it never writes anything and never computes an
 * expected result (SPEC §6/§8 rules are not implemented here).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as XLSX from 'xlsx';
import { expectedFileSchema, type ExpectedFile, type RunExpectation } from './expected-schema';
import type { FileSpec, Scenario } from './model';
import { scenarios as registry } from './scenarios/index';
import { setupFileSchema, type SetupFile } from './setup-schema';
import { specScenarioIds } from './spec-ids';
import { specialFiles } from './special-files';
import { buildFiles } from './workbooks';

export interface CheckOptions {
  /** The `test-data/` folder. */
  root: string;
  scenarios: Scenario[];
  specText: string;
  /** Report files under `root` that the generator no longer produces. Default true. */
  checkOrphans?: boolean;
}

const nfc = (s: string): string => s.normalize('NFC');

/** SPEC §4.2 header matching rule: trim, NBSP and tab as space, ignore case. */
const normaliseHeader = (s: string): string => s.replace(/[ \t]/g, ' ').trim().toLowerCase();

const isBlankText = (s: string): boolean => s.replace(/[ \t ]/g, '') === '';

interface LoadedSheet {
  /** Normalised row-1 headers. */
  headers: Set<string>;
  /** Row-1 cell texts exactly as read, left to right up to the last non-empty cell (an empty cell is ''). */
  rawHeaders: string[];
  /** Physical (1-based) row numbers that hold at least one non-blank cell, after unmerging. */
  nonEmptyRows: Set<number>;
}

function cellIsBlank(cell: XLSX.CellObject | undefined): boolean {
  if (!cell) return true;
  if (cell.f !== undefined) return false;
  if (cell.t === 'e') return false;
  if (cell.t === 'z') return true;
  if (cell.v === undefined || cell.v === null) return true;
  if (typeof cell.v === 'string') return isBlankText(cell.v);
  return false;
}

function cellText(cell: XLSX.CellObject | undefined): string {
  if (!cell || cell.v === undefined || cell.v === null) return '';
  return cell.w ?? String(cell.v);
}

function loadWorksheet(ws: XLSX.WorkSheet): LoadedSheet {
  const data = (ws as XLSX.DenseWorkSheet)['!data'] ?? [];
  const nonEmptyRows = new Set<number>();
  const headers = new Set<string>();
  data.forEach((row, r) => {
    if (!row) return;
    if (row.some((cell) => !cellIsBlank(cell))) nonEmptyRows.add(r + 1);
  });
  // Unmerge: every cell of a merged range takes the top-left value, so its rows are not empty.
  for (const m of ws['!merges'] ?? []) {
    if (cellIsBlank(data[m.s.r]?.[m.s.c])) continue;
    for (let r = m.s.r; r <= m.e.r; r++) nonEmptyRows.add(r + 1);
  }
  const rawHeaders: string[] = [];
  for (const cell of data[0] ?? []) {
    const text = cellText(cell);
    rawHeaders.push(text);
    if (text.trim() !== '') headers.add(normaliseHeader(text));
  }
  while (rawHeaders.length > 0 && rawHeaders[rawHeaders.length - 1] === '') rawHeaders.pop();
  return { headers, rawHeaders, nonEmptyRows };
}

/**
 * Decodes a CSV as the app does: strict UTF-8, else Windows-1252; then strips exactly one BOM. `ignoreBOM: true`
 * stops TextDecoder from stripping one itself, so a doubled BOM leaves one U+FEFF in the text.
 */
function decodeCsv(buf: Buffer): string {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(buf);
  } catch {
    text = new TextDecoder('windows-1252').decode(buf);
  }
  return text.replace(/^\uFEFF/, '');
}

type SheetLoad = { sheet: LoadedSheet } | { problem: string };

/** JSON text of a string list with every non-ASCII character escaped, so a stray BOM or NBSP is visible. */
const showStrings = (list: string[]): string =>
  JSON.stringify(list).replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`);

interface LoadedBook {
  names: string[];
  book: XLSX.WorkBook;
  /**
   * CSV only: the U+FEFF characters left at the start of the text after decoding (which strips exactly one BOM).
   * SheetJS drops a leading BOM itself, so they are put back into the first raw header (`headers` assertions).
   */
  leadingBoms?: string;
}

class TestDataChecker {
  private readonly problems: string[] = [];
  private readonly listing = new Map<string, string>(); // NFC name -> actual name
  private readonly bookCache = new Map<string, LoadedBook | { error: string }>();
  private readonly sheetCache = new Map<string, SheetLoad>();
  private readonly exempt: Set<string>;
  /** Parsed expected files, by scenario ID, for the cross-file checks. */
  private readonly expectedById = new Map<string, ExpectedFile>();

  constructor(private readonly opts: CheckOptions) {
    this.exempt = this.unreadableByDesign();
    if (existsSync(opts.root)) {
      for (const name of readdirSync(opts.root)) {
        if (statSync(join(opts.root, name)).isFile()) this.listing.set(nfc(name), name);
      }
    }
  }

  run(): string[] {
    const { scenarios, specText } = this.opts;
    const specIds = specScenarioIds(specText);
    const specSet = new Set(specIds);
    const byId = new Map<string, Scenario[]>();
    for (const s of scenarios) byId.set(s.id, [...(byId.get(s.id) ?? []), s]);

    for (const id of byId.keys()) {
      if (!specSet.has(id)) this.problem(id, 'scenario ID is not in SPEC §13');
    }
    const scenariosMd = this.readText(join(this.opts.root, 'SCENARIOS.md'));
    for (const id of specIds) {
      const found = byId.get(id) ?? [];
      if (found.length === 0) this.problem(id, 'no Scenario defined');
      else if (found.length > 1) this.problem(id, `defined more than once (${found.length} Scenarios)`);
      const headingRe = new RegExp(`^###\\s+${id}(\\s|$)`, 'm');
      if (scenariosMd === null) this.problem(id, 'SCENARIOS.md is missing');
      else if (!headingRe.test(scenariosMd)) this.problem(id, 'no "### ' + id + '" heading in SCENARIOS.md');
      const scenario = found[0];
      if (scenario) this.checkScenario(scenario, byId);
    }
    this.checkCrossFile(byId, specSet);
    if (this.opts.checkOrphans !== false) this.checkOrphans();
    return this.problems;
  }

  /**
   * The generator never deletes, so a renamed or removed scenario, run or file leaves its old output
   * behind. Every file under `root` must be one the generator (or the author) produces: the files of
   * `buildFiles`, every run's Setup, SCENARIOS.md, README.md, and `expected/<ID>.json` per scenario.
   * Reported without a scenario ID (prefix `test-data:`), since it belongs to no scenario.
   */
  private checkOrphans(): void {
    const { root, scenarios } = this.opts;
    if (!existsSync(root)) return;
    const expectedPaths = new Set<string>(['SCENARIOS.md', 'README.md']);
    try {
      for (const f of buildFiles(scenarios)) expectedPaths.add(nfc(f.path));
    } catch (e) {
      this.problems.push(`test-data: cannot build the expected file list (${(e as Error).message})`);
      return;
    }
    for (const s of scenarios) {
      expectedPaths.add(`expected/${s.id}.json`);
      for (const run of s.runs) {
        expectedPaths.add(nfc(run.location === 'root' ? `${run.name}.pramaan.json` : `setups/${run.name}.pramaan.json`));
      }
    }
    const walk = (rel: string): void => {
      for (const entry of readdirSync(join(root, rel), { withFileTypes: true })) {
        const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
        if (entry.isDirectory()) walk(path);
        else if (!expectedPaths.has(nfc(path))) {
          this.problems.push(`test-data: orphan file "${path}" is not produced by the generator (renamed or removed scenario, run or file?); delete it`);
        }
      }
    };
    walk('');
  }

  private problem(id: string, message: string): void {
    this.problems.push(`${id}: ${message}`);
  }

  private readText(path: string): string | null {
    return existsSync(path) ? readFileSync(path, 'utf8') : null;
  }

  // ------------------------------------------------------------------ per scenario

  private checkScenario(scenario: Scenario, byId: Map<string, Scenario[]>): void {
    const id = scenario.id;
    if (scenario.runs.length < 1) this.problem(id, 'Scenario has no runs');
    const runNames = new Set<string>();
    for (const run of scenario.runs) {
      if (runNames.has(run.name)) this.problem(id, `run "${run.name}" is defined more than once`);
      runNames.add(run.name);
    }

    const setups = new Map<string, SetupFile>();
    for (const run of scenario.runs) {
      const setup = this.checkSetupFile(scenario, run.name, run.setup, run.location ?? 'setups', run.allowMissing === true);
      if (setup) setups.set(run.name, setup);
    }

    this.checkExpected(scenario, byId, setups);
  }

  private checkSetupFile(
    scenario: Scenario,
    runName: string,
    declared: SetupFile,
    location: 'setups' | 'root',
    allowMissing = false,
  ): SetupFile | null {
    const id = scenario.id;
    const rel = location === 'root' ? `${runName}.pramaan.json` : join('setups', `${runName}.pramaan.json`);
    const path = join(this.opts.root, rel);
    const text = this.readText(path);
    if (text === null) {
      this.problem(id, `setup file ${rel} is missing`);
      return null;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      this.problem(id, `setup file ${rel} is not valid JSON (${(e as Error).message})`);
      return null;
    }
    const result = setupFileSchema.safeParse(parsed);
    if (!result.success) {
      this.problem(id, `setup file ${rel} does not match the setup schema: ${result.error.issues[0]?.message ?? ''} at ${result.error.issues[0]?.path.join('.') ?? ''}`);
      return null;
    }
    if (JSON.stringify(result.data) !== JSON.stringify(setupFileSchema.parse(declared))) {
      this.problem(id, `setup file ${rel} differs from the Scenario's run "${runName}" (regenerate test-data)`);
    }
    // A run marked allowMissing names a missing file or sheet on purpose (a validation scenario).
    if (allowMissing) return result.data;
    for (const side of ['comparison', 'reference'] as const) {
      const { file, sheet } = result.data[side];
      this.checkSetupSheet(scenario, runName, side, file, sheet);
      if (result.data.formatVersion === 2) this.checkFilterColumns(scenario, runName, side, file, sheet, result.data[side].filters);
    }
    return result.data;
  }

  /** Paths of files that are unreadable by design: raw bytes, password-protected workbooks, and the special files. */
  private unreadableByDesign(): Set<string> {
    const paths = new Set<string>();
    const add = (spec: FileSpec): void => {
      if (spec.kind === 'raw' || (spec.kind === 'xlsx' && spec.password !== undefined)) paths.add(nfc(spec.path));
    };
    for (const s of this.opts.scenarios) for (const f of s.files ?? []) add(f);
    for (const f of specialFiles()) add(f);
    return paths;
  }

  /** Each non-null filter column must be a header in row 1 of its sheet (F31). */
  private checkFilterColumns(scenario: Scenario, runName: string, side: string, file: string, sheet: string, filters: readonly { column: string | null }[]): void {
    const actual = this.listing.get(nfc(file));
    if (actual === undefined || this.exempt.has(nfc(file))) return; // reported by checkSetupSheet, or unreadable by design
    const loaded = this.loadSheet(actual, sheet);
    if ('problem' in loaded) return; // reported by checkSetupSheet
    for (const { column } of filters) {
      if (column !== null && !loaded.sheet.headers.has(normaliseHeader(column))) {
        this.problem(scenario.id, `run "${runName}": ${side} filter column "${column}" is not in row 1 of the ${side} sheet`);
      }
    }
  }

  private checkSetupSheet(scenario: Scenario, runName: string, side: string, file: string, sheet: string): void {
    const id = scenario.id;
    const actual = this.listing.get(nfc(file));
    if (actual === undefined) {
      this.problem(id, `run "${runName}": ${side} file "${file}" does not exist in test-data`);
      return;
    }
    if (this.exempt.has(nfc(file))) return; // unreadable by design
    const loaded = this.loadSheet(actual, sheet);
    if ('problem' in loaded) this.problem(id, `run "${runName}": ${side} ${loaded.problem}`);
  }

  // ------------------------------------------------------------------ workbooks

  private loadBook(actualName: string): LoadedBook | { error: string } {
    const cached = this.bookCache.get(actualName);
    if (cached) return cached;
    let entry: LoadedBook | { error: string };
    try {
      const buf = readFileSync(join(this.opts.root, actualName));
      if (extname(actualName).toLowerCase() === '.csv') {
        const text = decodeCsv(buf);
        const book = XLSX.read(text, { type: 'string', raw: true, dense: true });
        // C2: the CSV sheet is named after the file (without extension).
        const name = basename(actualName, extname(actualName));
        const first = book.SheetNames[0];
        book.Sheets = { [name]: book.Sheets[first] };
        book.SheetNames = [name];
        entry = { names: [name], book, leadingBoms: /^\uFEFF*/.exec(text)?.[0] ?? '' };
      } else {
        const book = XLSX.read(buf, { type: 'buffer', dense: true });
        entry = { names: book.SheetNames, book };
      }
    } catch (e) {
      entry = { error: (e as Error).message };
    }
    this.bookCache.set(actualName, entry);
    return entry;
  }

  private loadSheet(actualName: string, sheetName: string): SheetLoad {
    const key = `${actualName}\u0000${nfc(sheetName)}`;
    const cached = this.sheetCache.get(key);
    if (cached) return cached;
    let result: SheetLoad;
    const book = this.loadBook(actualName);
    if ('error' in book) {
      result = { problem: `file "${actualName}" cannot be read (${book.error})` };
    } else {
      const realName = book.names.find((n) => nfc(n) === nfc(sheetName));
      result =
        realName === undefined
          ? { problem: `sheet "${sheetName}" does not exist in "${actualName}" (sheets: ${book.names.join(', ')})` }
          : { sheet: loadWorksheet(book.book.Sheets[realName]) };
      if ('sheet' in result && book.leadingBoms) {
        const raw = result.sheet.rawHeaders;
        raw[0] = book.leadingBoms + (raw[0] ?? '').replace(/^\uFEFF+/, '');
      }
    }
    this.sheetCache.set(key, result);
    return result;
  }

  // ------------------------------------------------------------------ expected files

  private checkExpected(scenario: Scenario, byId: Map<string, Scenario[]>, setups: Map<string, SetupFile>): void {
    const id = scenario.id;
    const path = join(this.opts.root, 'expected', `${id}.json`);
    const text = this.readText(path);
    if (text === null) {
      this.problem(id, `expected/${id}.json is missing`);
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      this.problem(id, `expected/${id}.json is not valid JSON (${(e as Error).message})`);
      return;
    }
    const result = expectedFileSchema.safeParse(parsed);
    if (!result.success) {
      const issue = result.error.issues[0];
      this.problem(id, `expected/${id}.json does not match the expected-file schema: ${issue?.message ?? ''} at ${issue?.path.join('.') ?? ''}`);
      return;
    }
    const expected = result.data;
    if (expected.id !== id) this.problem(id, `expected/${id}.json has id "${expected.id}"`);
    if (expected.kind !== scenario.kind) {
      this.problem(id, `expected/${id}.json has kind "${expected.kind}" but the Scenario has kind "${scenario.kind}"`);
    }

    // Run names: this Scenario's runs, plus the runs of Scenarios it references.
    const known = new Set(scenario.runs.map((r) => r.name));
    for (const ref of expected.references ?? []) {
      const refScenarios = byId.get(ref);
      if (!refScenarios) this.problem(id, `references unknown scenario "${ref}"`);
      for (const rs of refScenarios ?? []) for (const r of rs.runs) known.add(r.name);
    }
    for (const name of this.namedRuns(expected)) {
      if (!known.has(name)) this.problem(id, `expected file names run "${name}", which no run of the Scenario (or of a referenced Scenario) defines`);
    }
    this.expectedById.set(id, expected);
    for (const exp of expected.runs) {
      if (exp.scope === 'full') this.checkFullRun(id, exp, setups.get(exp.run));
    }
    for (const a of expected.assertions ?? []) {
      if (a.type === 'workbookSheets') this.checkWorkbookSheets(id, a.file, a.sheets);
      if (a.type === 'headers') this.checkHeaders(id, a.file, a.sheet, a.headers);
    }
    if (scenario.kind === 'engine') {
      const named = new Set(expected.runs.map((r) => r.run));
      for (const run of scenario.runs) {
        if (!named.has(run.name)) this.problem(id, `run "${run.name}" has no RunExpectation in expected/${id}.json`);
      }
    }
  }

  private namedRuns(expected: ExpectedFile): string[] {
    const names: string[] = [];
    for (const r of expected.runs) {
      names.push(r.run);
      if (r.scope === 'sameResultsAs') names.push(r.sameResultsAs);
    }
    for (const a of expected.assertions ?? []) {
      if ('run' in a) names.push(a.run);
    }
    return names;
  }

  // ------------------------------------------------------------------ assertions checked against generated files

  private checkWorkbookSheets(id: string, file: string, sheets: string[]): void {
    const what = `workbookSheets assertion for "${file}"`;
    const actual = this.listing.get(nfc(file));
    if (actual === undefined) {
      this.problem(id, `${what}: the file does not exist in test-data`);
      return;
    }
    const book = this.loadBook(actual);
    if ('error' in book) {
      this.problem(id, `${what}: the file cannot be read (${book.error})`);
      return;
    }
    const got = book.names.map(nfc);
    const want = sheets.map(nfc);
    if (got.length !== want.length || !got.every((n, i) => n === want[i])) {
      this.problem(id, `${what} lists [${sheets.join(', ')}] but the generated file has [${book.names.join(', ')}] (same sheets, same order required)`);
    }
  }

  private checkHeaders(id: string, file: string, sheet: string, headers: string[]): void {
    const what = `headers assertion for "${file}" sheet "${sheet}"`;
    const actual = this.listing.get(nfc(file));
    if (actual === undefined) {
      this.problem(id, `${what}: the file does not exist in test-data`);
      return;
    }
    const loaded = this.loadSheet(actual, sheet);
    if ('problem' in loaded) {
      this.problem(id, `${what}: ${loaded.problem}`);
      return;
    }
    const got = loaded.sheet.rawHeaders;
    if (got.length !== headers.length || !got.every((h, i) => h === headers[i])) {
      this.problem(id, `${what} lists ${showStrings(headers)} but row 1 of the generated file holds ${showStrings(got)}`);
    }
  }

  // ------------------------------------------------------------------ cross-file checks

  /**
   * Lists that must name every scenario of a kind, so they cannot go stale as scenarios are added:
   * - IN-01 must hold a workbookSheets assertion for Comparison.xlsx (its content is checked like any other).
   * - IN-22's `references` = every `engine` scenario ID except IN-22.
   * - RS-08's `references` = every scenario ID, other than RS-08 and EX-07, with a run whose expected grid is known:
   *   its expectation is `full`, or a `sameResultsAs` chain (followed to its end) that ends at a `full` expectation.
   * - EX-07's `references` = every scenario ID, other than RS-08 and EX-07, with a run that produces a results grid:
   *   its expectation is `full`, `sameResultsAs` (any target) or `summary`.
   * Each rule applies only when its scenario is a §13 ID in the registry.
   */
  private checkCrossFile(byId: Map<string, Scenario[]>, specSet: Set<string>): void {
    const has = (id: string): boolean => specSet.has(id) && byId.has(id);
    const sameSet = (owner: string, listed: string[] | undefined, required: Set<string>): void => {
      if (listed === undefined) {
        this.problem(owner, `references is missing; it must list [${[...required].sort().join(', ')}]`);
        return;
      }
      const got = new Set(listed);
      const missing = [...required].filter((x) => !got.has(x)).sort();
      const extra = [...got].filter((x) => !required.has(x)).sort();
      if (missing.length > 0) this.problem(owner, `references lacks [${missing.join(', ')}]`);
      if (extra.length > 0) this.problem(owner, `references must not list [${extra.join(', ')}]`);
    };

    const in01 = this.expectedById.get('IN-01');
    if (has('IN-01') && in01) {
      const found = (in01.assertions ?? []).some((a) => a.type === 'workbookSheets' && nfc(a.file) === 'Comparison.xlsx');
      if (!found) this.problem('IN-01', 'has no workbookSheets assertion for "Comparison.xlsx"');
    }

    const in22 = this.expectedById.get('IN-22');
    if (has('IN-22') && in22) {
      const engine = new Set([...byId.values()].flat().filter((s) => s.kind === 'engine' && s.id !== 'IN-22').map((s) => s.id));
      sameSet('IN-22', in22.references, engine);
    }

    // Run name -> its expectation, over every expected file (run names are unique across the registry).
    const byRun = new Map<string, RunExpectation>();
    for (const exp of this.expectedById.values()) for (const r of exp.runs) byRun.set(r.run, r);
    /** The scope at the end of a run's sameResultsAs chain (undefined if the chain breaks or loops). */
    const finalScope = (r: RunExpectation): RunExpectation['scope'] | undefined => {
      const seen = new Set<string>();
      let cur: RunExpectation | undefined = r;
      while (cur && cur.scope === 'sameResultsAs') {
        if (seen.has(cur.run)) return undefined;
        seen.add(cur.run);
        cur = byRun.get(cur.sameResultsAs);
      }
      return cur?.scope;
    };
    const withExpectedGrid = new Set<string>();
    const withGrid = new Set<string>();
    for (const [sid, exp] of this.expectedById) {
      if (sid === 'RS-08' || sid === 'EX-07') continue;
      if (exp.runs.some((r) => finalScope(r) === 'full')) withExpectedGrid.add(sid);
      if (exp.runs.some((r) => r.scope === 'full' || r.scope === 'sameResultsAs' || r.scope === 'summary')) withGrid.add(sid);
    }
    const rs08 = this.expectedById.get('RS-08');
    if (has('RS-08') && rs08) sameSet('RS-08', rs08.references, withExpectedGrid);
    const ex07 = this.expectedById.get('EX-07');
    if (has('EX-07') && ex07) sameSet('EX-07', ex07.references, withGrid);
  }

  // ------------------------------------------------------------------ check 4

  private checkFullRun(id: string, exp: Extract<RunExpectation, { scope: 'full' }>, setup: SetupFile | undefined): void {
    if (!setup) return; // reported elsewhere (unknown run, or setup unreadable)
    const label = `run "${exp.run}"`;
    const sides = [
      { name: 'Comparison', file: setup.comparison.file, sheet: setup.comparison.sheet, prepared: exp.prepared.comparison },
      { name: 'Reference', file: setup.reference.file, sheet: setup.reference.sheet, prepared: exp.prepared.reference },
    ] as const;
    const loaded = new Map<string, LoadedSheet | null>();
    for (const s of sides) {
      const actual = this.listing.get(nfc(s.file));
      const load = actual === undefined ? null : this.loadSheet(actual, s.sheet);
      loaded.set(s.name, load && 'sheet' in load ? load.sheet : null);
    }

    const checkRows = (side: string, what: string, rows: number[]): void => {
      const sheet = loaded.get(side);
      if (!sheet) return;
      for (const row of rows) {
        if (!sheet.nonEmptyRows.has(row)) this.problem(id, `${label}: ${what} row ${row} is not a non-empty row of the ${side} sheet`);
      }
    };
    const checkHeaders = (side: string, what: string, headers: string[]): void => {
      const sheet = loaded.get(side);
      if (!sheet) return;
      for (const header of headers) {
        if (!sheet.headers.has(normaliseHeader(header))) {
          this.problem(id, `${label}: ${what} header "${header}" is not in row 1 of the ${side} sheet`);
        }
      }
    };

    for (const s of sides) {
      const sheet = loaded.get(s.name);
      if (sheet) {
        for (const row of s.prepared.skippedEmptyRows) {
          if (sheet.nonEmptyRows.has(row)) this.problem(id, `${label}: ${s.name} skippedEmptyRows row ${row} is not empty`);
        }
      }
      for (const r of s.prepared.rows) {
        checkRows(s.name, 'prepared', [r.row]);
        checkHeaders(s.name, 'prepared values', Object.keys(r.values));
      }
      for (const g of s.prepared.groups ?? []) {
        checkRows(s.name, 'group', g.rows);
        checkHeaders(s.name, 'group values', Object.keys(g.values));
      }
      checkRows(s.name, 'filteredOutRows', s.prepared.filteredOutRows ?? []);
      const kept = new Set(s.prepared.rows.map((r) => r.row));
      for (const row of s.prepared.filteredOutRows ?? []) {
        if (kept.has(row)) this.problem(id, `${label}: ${s.name} row ${row} is both a prepared row and a filtered-out row`);
      }
    }
    for (const issue of exp.dataIssues) {
      checkRows(issue.side, `data issue "${issue.type}"`, issue.rows);
      const column = issue.column;
      const sheet = loaded.get(issue.side);
      // A header may itself contain ", "; accept the whole text before splitting.
      if (sheet && sheet.headers.has(normaliseHeader(column))) continue;
      checkHeaders(issue.side, `data issue "${issue.type}" column`, column.split(', '));
    }
    for (const d of exp.duplicates) {
      checkRows('Comparison', `duplicate "${d.displayedKey}"`, d.rows.comparison);
      checkRows('Reference', `duplicate "${d.displayedKey}"`, d.rows.reference);
    }
    for (const g of exp.grid) {
      checkRows('Comparison', `grid "${g.key}"`, g.sourceRows.comparison);
      checkRows('Reference', `grid "${g.key}"`, g.sourceRows.reference);
    }
    for (const e of exp.exceptions) checkRows('Reference', `exception "${e.key}"`, e.sourceRows);

    this.checkStructure(id, exp, setup);
    this.checkSummaryCounts(id, exp);
  }

  /**
   * The summary of a `full` expectation must agree with the expectation's own prepared rows, grid, exceptions,
   * duplicates and data issues. This only counts entries of the expected file (C12); it applies no SPEC rule.
   */
  private checkSummaryCounts(id: string, exp: Extract<RunExpectation, { scope: 'full' }>): void {
    const label = `run "${exp.run}"`;
    const sum = exp.summary;
    const want = (field: string, stated: number, counted: number, from: string): void => {
      if (stated !== counted) this.problem(id, `${label}: summary.${field} is ${stated}, but ${from} gives ${counted}`);
    };
    const { comparison: cmp, reference: ref } = exp.prepared;
    const found = exp.grid.filter((g) => g.keyStatus === 'Found');
    const onlyInComparison = exp.grid.filter((g) => g.keyStatus === 'Only in Comparison').length;
    const keyOf = (r: { keyParts: string[] }): string => JSON.stringify(r.keyParts.map((k) => k.toLowerCase()));
    const onlyInReferenceKeys = new Set(ref.rows.filter((r) => r.status === 'Only in Reference').map(keyOf)).size;

    want('found', sum.found, found.length, 'the grid (Key Status Found)');
    want('onlyInComparison', sum.onlyInComparison, onlyInComparison, 'the grid (Key Status Only in Comparison)');
    want('onlyInReference', sum.onlyInReference, onlyInReferenceKeys, 'the Reference rows (distinct Only in Reference keys)');
    if (exp.exceptions.length !== onlyInReferenceKeys) {
      this.problem(id, `${label}: exceptions has ${exp.exceptions.length} rows, but the Reference rows hold ${onlyInReferenceKeys} distinct Only in Reference keys (one exception per key; summary.onlyInReference)`);
    }
    want(
      'duplicateExcludedKeys',
      sum.duplicateExcludedKeys,
      exp.duplicates.filter((d) => d.handling.comparison === 'Excluded' || d.handling.reference === 'Excluded').length,
      'the duplicates (handling Excluded)',
    );
    want(
      'duplicateNotUsedRows',
      sum.duplicateNotUsedRows,
      [...cmp.rows, ...ref.rows].filter((r) => r.status === 'Duplicate (not used)').length,
      'the prepared rows (Duplicate (not used))',
    );
    for (const column of Object.keys(sum.mismatchesByColumn)) {
      const falses = found.filter((g) => g.columns.some((c) => c.column === column && c.match === false)).length;
      want(`mismatchesByColumn["${column}"]`, sum.mismatchesByColumn[column], falses, 'the grid (Found rows with Match FALSE)');
    }
    want('allMatchFalse', sum.allMatchFalse, exp.grid.filter((g) => g.allMatch === false).length, 'the grid (All Match FALSE)');

    const issueCounts = new Map<string, number>();
    for (const issue of exp.dataIssues) issueCounts.set(issue.type, (issueCounts.get(issue.type) ?? 0) + 1);
    const stated = sum.dataIssuesByType as Record<string, number>;
    for (const type of new Set([...issueCounts.keys(), ...Object.keys(stated)])) {
      want(`dataIssuesByType["${type}"]`, stated[type] ?? 0, issueCounts.get(type) ?? 0, 'the data issues');
    }

    for (const [name, side, prepared, compared] of [
      ['comparison', sum.comparison, cmp, found.length + onlyInComparison],
      ['reference', sum.reference, ref, found.length + onlyInReferenceKeys],
    ] as const) {
      const sideName = name === 'comparison' ? 'Comparison' : 'Reference';
      want(`${name}.sourceRows`, side.sourceRows, prepared.sourceRows, `prepared.${name}.sourceRows`);
      // With row filters (F31) the source rows are the kept (prepared) rows plus the filtered-out rows.
      const removed = prepared.filteredOutRows?.length ?? 0;
      if (prepared.sourceRows !== prepared.rows.length + removed) {
        this.problem(id, `${label}: prepared.${name}.sourceRows is ${prepared.sourceRows}, but there are ${prepared.rows.length} prepared ${sideName} rows and ${removed} filtered-out rows (summary.${name}.sourceRows counts them)`);
      }
      const filterCounts = [prepared.filteredOutRows, side.filteredOutRows, side.strandedKeys].filter((v) => v !== undefined).length;
      if (filterCounts !== 0 && filterCounts !== 3) {
        this.problem(id, `${label}: prepared.${name}.filteredOutRows, summary.${name}.filteredOutRows and summary.${name}.strandedKeys must be given together`);
      }
      if (side.filteredOutRows !== undefined) want(`${name}.filteredOutRows`, side.filteredOutRows, removed, `prepared.${name}.filteredOutRows`);
      want(`${name}.comparedRows`, side.comparedRows, compared, 'Found plus the side\'s Only in keys (C12)');
      const repeating = exp.duplicates.filter((d) => d.repeatsOn.includes(sideName));
      want(`${name}.duplicateKeys`, side.duplicateKeys, repeating.length, `the duplicates repeating on ${sideName}`);
      want(`${name}.duplicateRows`, side.duplicateRows, repeating.reduce((n, d) => n + d.rows[name].length, 0), `the ${sideName} rows of those duplicates`);
    }
  }

  /** Cross-field structure of a `full` expectation against its Setup (no SPEC rule is applied). */
  private checkStructure(id: string, exp: Extract<RunExpectation, { scope: 'full' }>, setup: SetupFile): void {
    const label = `run "${exp.run}"`;
    const filtered = setup.formatVersion === 2 && (setup.comparison.filters.length > 0 || setup.reference.filters.length > 0);
    for (const [name, side, prepared] of [
      ['Comparison', setup.comparison, exp.prepared.comparison],
      ['Reference', setup.reference, exp.prepared.reference],
    ] as const) {
      const aggregated = side.aggregation === 'Aggregate by key';
      if (aggregated && prepared.groups === undefined) this.problem(id, `${label}: ${name} is aggregated but has no groups`);
      if (!aggregated && prepared.groups !== undefined) this.problem(id, `${label}: ${name} is not aggregated but has groups`);
      if (filtered && prepared.filteredOutRows === undefined) this.problem(id, `${label}: the Setup has row filters, but ${name} has no filteredOutRows`);
      if (!filtered && prepared.filteredOutRows !== undefined) this.problem(id, `${label}: the Setup has no row filters, but ${name} has filteredOutRows`);
    }

    for (const d of exp.duplicates) {
      const repeats = new Set(d.repeatsOn);
      for (const [side, handling] of [
        ['Comparison', d.handling.comparison],
        ['Reference', d.handling.reference],
      ] as const) {
        if (repeats.has(side) && handling === undefined) {
          this.problem(id, `${label}: duplicate "${d.displayedKey}" repeats on ${side} but has no handling for it`);
        }
        if (!repeats.has(side) && handling !== undefined) {
          this.problem(id, `${label}: duplicate "${d.displayedKey}" has a handling for ${side}, which it does not repeat on`);
        }
      }
    }

    const columns = setup.comparePairs.map((p) => p.comparison).filter((h): h is string => h !== null);
    const sameList = (a: string[], b: string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
    const summaryKeys = Object.keys(exp.summary.mismatchesByColumn);
    if (summaryKeys.length !== columns.length || !columns.every((c) => summaryKeys.includes(c))) {
      this.problem(id, `${label}: summary.mismatchesByColumn keys [${summaryKeys.join(', ')}] differ from the Compare Pairs [${columns.join(', ')}]`);
    }
    for (const g of exp.grid) {
      const got = g.columns.map((c) => c.column);
      if (!sameList(got, columns)) {
        this.problem(id, `${label}: grid "${g.key}" columns [${got.join(', ')}] differ from the Compare Pairs [${columns.join(', ')}]`);
      }
    }
    for (const e of exp.exceptions) {
      const got = e.values.map((v) => v.column);
      if (!sameList(got, columns)) {
        this.problem(id, `${label}: exception "${e.key}" columns [${got.join(', ')}] differ from the Compare Pairs [${columns.join(', ')}]`);
      }
    }
  }
}

/** Returns the list of problems (each starting with the scenario ID and a colon); empty means OK. */
export function checkTestData(opts: CheckOptions): string[] {
  return new TestDataChecker(opts).run();
}

// ---------------------------------------------------------------------- CLI

function main(): void {
  const repoRoot = resolve(fileURLToPath(new URL('../../', import.meta.url)));
  const specText = readFileSync(join(repoRoot, 'SPEC.md'), 'utf8');
  const problems = checkTestData({ root: join(repoRoot, 'test-data'), scenarios: registry, specText });
  if (problems.length === 0) {
    console.log('test-data: no problems');
    return;
  }
  for (const p of problems) console.error(p);
  console.error(`\ntest-data: ${problems.length} problem(s)`);
  process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
