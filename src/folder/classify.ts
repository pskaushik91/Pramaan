/**
 * Which top-level files the folder scan lists (SPEC §3 "Input file types", §4.1, §4.9). Name rules only: whether a
 * spreadsheet can actually be read ("Can't read this file") is decided by reading it.
 */

export const SETUP_FILE_SUFFIX = '.pramaan.json';

/** `spreadsheet`: listed as an input file; `setup`: listed under Saved setups; `ignored`: not listed at all. */
export type EntryKind = 'spreadsheet' | 'setup' | 'ignored';

export function isSetupFileName(name: string): boolean {
  return name.toLowerCase().endsWith(SETUP_FILE_SUFFIX) && name.length > SETUP_FILE_SUFFIX.length;
}

/**
 * Classifies a top-level file by name. Excel lock files (`~$…`) and hidden files (`.…`, including the `._` files
 * macOS writes on some drives) are ignored, as is anything that is neither a supported spreadsheet (`.xlsx`,
 * `.xlsm`, `.xls`, `.csv`, any case) nor a setup file.
 */
export function classifyEntry(name: string): EntryKind {
  if (name.startsWith('~$') || name.startsWith('.')) return 'ignored';
  if (isSetupFileName(name)) return 'setup';
  return /\.(xlsx|xlsm|xls|csv)$/i.test(name) ? 'spreadsheet' : 'ignored';
}
