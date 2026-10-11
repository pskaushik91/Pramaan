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
  for (const cell of data[0] ?? []) {
    const text = cellText(cell);
    if (text.trim() !== '') headers.add(normaliseHeader(text));
  }
  return { headers, nonEmptyRows };
}

function decodeCsv(buf: Buffer): string {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    text = new TextDecoder('windows-1252').decode(buf);
  }
  return text.replace(/^﻿/, '');
}

type SheetLoad = { sheet: LoadedSheet } | { problem: string };

class TestDataChecker {
  private readonly problems: string[] = [];
  private readonly listing = new Map<string, string>(); // NFC name -> actual name
  private readonly bookCache = new Map<string, { names: string[]; book: XLSX.WorkBook } | { error: string }>();
  private readonly sheetCache = new Map<string, SheetLoad>();
  private readonly exempt: Set<string>;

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
    if (this.opts.checkOrphans !== false) this.checkOrphans();
    return this.problems;
  }

  /**
   * The generator never deletes, so a renamed or removed scenario, run or file leaves its old output
   * behind. Every file under `root` must be one the generator (or the author) produces: the files of
   * `buildFiles`, every run's Setup, SCENARIOS.md, README.md, and `expected/<ID>.json` per scenario.
   * Reported without a scenario ID so a NOT_YET_COVERED filter cannot hide it.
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
      this.checkSetupSheet(scenario, runName, side, result.data[side].file, result.data[side].sheet);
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

  private loadBook(actualName: string): { names: string[]; book: XLSX.WorkBook } | { error: string } {
    const cached = this.bookCache.get(actualName);
    if (cached) return cached;
    let entry: { names: string[]; book: XLSX.WorkBook } | { error: string };
    try {
      const buf = readFileSync(join(this.opts.root, actualName));
      if (extname(actualName).toLowerCase() === '.csv') {
        const book = XLSX.read(decodeCsv(buf), { type: 'string', raw: true, dense: true });
        // C2: the CSV sheet is named after the file (without extension).
        const name = basename(actualName, extname(actualName));
        const first = book.SheetNames[0];
        book.Sheets = { [name]: book.Sheets[first] };
        book.SheetNames = [name];
        entry = { names: [name], book };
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
    for (const exp of expected.runs) {
      if (exp.scope === 'full') this.checkFullRun(id, exp, setups.get(exp.run));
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
  }

  /** Cross-field structure of a `full` expectation against its Setup (no SPEC rule is applied). */
  private checkStructure(id: string, exp: Extract<RunExpectation, { scope: 'full' }>, setup: SetupFile): void {
    const label = `run "${exp.run}"`;
    for (const [name, side, prepared] of [
      ['Comparison', setup.comparison, exp.prepared.comparison],
      ['Reference', setup.reference, exp.prepared.reference],
    ] as const) {
      const aggregated = side.aggregation === 'Aggregate by key';
      if (aggregated && prepared.groups === undefined) this.problem(id, `${label}: ${name} is aggregated but has no groups`);
      if (!aggregated && prepared.groups !== undefined) this.problem(id, `${label}: ${name} is not aggregated but has groups`);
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
