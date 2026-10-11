/**
 * Writes `test-data/` from the scenario registry: workbooks, CSV and other files, special files,
 * one Setup per run, and SCENARIOS.md. Never touches `expected/` and never deletes anything.
 *
 * Run: `npm run gen:test-data`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { encryptXlsx } from './encrypt';
import type { FileSpec, Scenario, ScenarioRun } from './model';
import { renderScenariosMd } from './scenarios-md';
import { scenarios as registry } from './scenarios/index';
import { setupFileSchema } from './setup-schema';
import { buildFiles } from './workbooks';
import { writeCsv } from './write-csv';
import { writeXls } from './write-xls';
import { writeXlsx } from './write-xlsx';

export interface GenerateOptions {
  scenarios?: Scenario[];
}

/** Resolves a relative path under `outDir`, refusing anything that would escape it or touch `expected/`. */
function target(outDir: string, rel: string): string {
  const full = resolve(outDir, rel);
  const back = relative(resolve(outDir), full);
  if (back === '' || back.startsWith('..') || isAbsolute(back)) throw new Error(`path "${rel}" escapes the output folder`);
  const first = back.split(/[\\/]/)[0];
  if (first === 'expected') throw new Error(`path "${rel}" is inside expected/, which the generator never writes`);
  return full;
}

async function render(spec: FileSpec, full: string): Promise<Uint8Array> {
  switch (spec.kind) {
    case 'xlsx': {
      const plain = await writeXlsx(spec);
      return spec.password === undefined ? plain : encryptXlsx(plain, spec.password, full);
    }
    case 'xls':
      return writeXls(spec);
    case 'csv':
      return writeCsv(spec);
    case 'raw':
      return spec.bytes;
  }
}

/** Writes only when the content differs, so an unchanged file keeps its timestamp. */
function writeIfChanged(full: string, bytes: Uint8Array | string): void {
  const data = typeof bytes === 'string' ? Buffer.from(bytes, 'utf8') : Buffer.from(bytes);
  if (existsSync(full) && readFileSync(full).equals(data)) return;
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, data);
}

const setupPath = (run: ScenarioRun): string =>
  run.location === 'root' ? `${run.name}.pramaan.json` : join('setups', `${run.name}.pramaan.json`);

export async function generate(outDir: string, opts: GenerateOptions = {}): Promise<void> {
  const scenarios = opts.scenarios ?? registry;
  const files = buildFiles(scenarios);

  // Plan every output path first so a clash or an invalid Setup fails before anything is written.
  const setupPaths = new Map<string, string>(); // lower-cased NFC path -> real relative path
  for (const scenario of scenarios) {
    for (const run of scenario.runs) {
      const parsed = setupFileSchema.safeParse(run.setup);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        throw new Error(`${scenario.id}: run "${run.name}" has an invalid Setup: ${issue?.message ?? ''} at ${issue?.path.join('.') ?? ''}`);
      }
      const rel = setupPath(run);
      const key = rel.normalize('NFC').toLowerCase();
      if (setupPaths.has(key)) throw new Error(`${scenario.id}: Setup file ${rel} is defined by more than one run`);
      setupPaths.set(key, rel);
      target(outDir, rel);
    }
  }

  mkdirSync(outDir, { recursive: true });
  for (const spec of files) {
    const full = target(outDir, spec.path);
    writeIfChanged(full, await render(spec, full));
  }
  for (const scenario of scenarios) {
    for (const run of scenario.runs) {
      writeIfChanged(target(outDir, setupPath(run)), JSON.stringify(run.setup, null, 2) + '\n');
    }
  }
  writeIfChanged(target(outDir, 'SCENARIOS.md'), renderScenariosMd(scenarios));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const repoRoot = resolve(fileURLToPath(new URL('../../', import.meta.url)));
  generate(join(repoRoot, 'test-data')).then(
    () => console.log('test-data: generated'),
    (e: unknown) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    },
  );
}
