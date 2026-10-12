/**
 * Which top-level files the folder scan lists (SPEC §3 "Input file types", §4.1, §4.9). Name rules only: whether a
 * spreadsheet can actually be read ("Can't read this file") is decided by reading it.
 */

/**
 * `spreadsheet`: listed as an input file; `setup`: a `.json` file, listed under Saved setups when its content is a
 * Pramaan setup (decision F22: setups are found by content, so a renamed or numbered download is still found);
 * `ignored`: not listed at all.
 */
export type EntryKind = 'spreadsheet' | 'setup' | 'ignored';

/**
 * Classifies a top-level file by name. Excel lock files (`~$…`) and hidden files (`.…`, including the `._` files
 * macOS writes on some drives) are ignored, as is anything that is neither a supported spreadsheet (`.xlsx`,
 * `.xlsm`, `.xls`, `.csv`, any case) nor a setup file.
 */
export function classifyEntry(name: string): EntryKind {
  if (name.startsWith('~$') || name.startsWith('.')) return 'ignored';
  if (/\.json$/i.test(name)) return 'setup';
  return /\.(xlsx|xlsm|xls|csv)$/i.test(name) ? 'spreadsheet' : 'ignored';
}

/**
 * Read-only folder mode: true for a file at the top level of the chosen folder, whose relative path is
 * `<folder>/<name>`. The browser also gives the files of subfolders, which are ignored (SPEC §3). A file without a
 * relative path (a browser that gives none) is taken as top-level.
 */
export function isTopLevel(relativePath: string): boolean {
  return relativePath === '' || relativePath.split('/').length === 2;
}
