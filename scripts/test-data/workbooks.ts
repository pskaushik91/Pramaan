import type { FileSpec, Scenario, SheetData } from './model';
import { specialFiles } from './special-files';

function assemble(path: string, scenarios: Scenario[], side: 'comparison' | 'reference'): FileSpec | null {
  const sheets: SheetData[] = [];
  const seen = new Set<string>();
  for (const scenario of scenarios) {
    for (const sheet of scenario.sheets?.[side] ?? []) {
      const key = sheet.name.normalize('NFC').toLowerCase(); // Excel sheet names are case-insensitive
      if (seen.has(key)) throw new Error(`${path}: duplicate sheet name "${sheet.name}" (scenario ${scenario.id})`);
      seen.add(key);
      sheets.push(sheet);
    }
  }
  return sheets.length === 0 ? null : { kind: 'xlsx', path, sheets };
}

/** Every file to write: the two main workbooks, each scenario's own files, and the special files. */
export function buildFiles(scenarios: Scenario[]): FileSpec[] {
  const files: FileSpec[] = [];
  for (const spec of [assemble('Comparison.xlsx', scenarios, 'comparison'), assemble('Reference.xlsx', scenarios, 'reference')]) {
    if (spec) files.push(spec);
  }
  for (const scenario of scenarios) files.push(...(scenario.files ?? []));
  files.push(...specialFiles());
  const paths = new Set<string>();
  for (const f of files) {
    const key = f.path.normalize('NFC').toLowerCase();
    if (paths.has(key)) throw new Error(`duplicate file path "${f.path}"`);
    paths.add(key);
  }
  return files;
}
