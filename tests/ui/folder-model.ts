/** The test-data folder as the setup screen sees it, built in Node with the engine, for the setup-state scenario tests. */
import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { checkHeaderRow, headerTexts, listSheets, readSheet, sameName, type Sheet } from '../../src/engine';
import { classifyEntry } from '../../src/folder/classify';
import type { CheckSide } from '../../src/engine';
import type { FolderModel, HeadersOf, SetupState } from '../../src/ui/state/setup';
import { TEST_DATA, readTestFile } from '../engine/harness';

export function testDataFolder(): FolderModel {
  const files = readdirSync(TEST_DATA)
    .filter((name) => statSync(path.join(TEST_DATA, name)).isFile() && classifyEntry(name) === 'spreadsheet')
    .map((name) => {
      const listed = listSheets(name, readTestFile(name)!);
      return { name, readable: listed.ok, sheetNames: listed.ok ? listed.sheetNames : [] };
    });
  return { files };
}

const cache = new Map<string, Sheet | null>();
export function testSheet(file: string, sheet: string): Sheet | null {
  const key = `${file}\u0000${sheet}`;
  if (!cache.has(key)) {
    const bytes = readTestFile(file);
    const read = bytes ? readSheet(file, bytes, sheet) : null;
    cache.set(key, read?.ok ? read.sheet : null);
  }
  return cache.get(key)!;
}

export const testHeadersOf: HeadersOf = (file, sheet) => {
  const read = testSheet(file, sheet);
  if (!read) return null;
  return checkHeaderRow(read, 'Comparison') ? null : headerTexts(read);
};

export function checkSides(state: SetupState): { comparison: CheckSide; reference: CheckSide } {
  const side = (pick: 'comparison' | 'reference'): CheckSide => ({
    sheet: testSheet(state[pick].file!, state[pick].sheet!)!,
    aggregation: state[pick].aggregation,
    duplicateHandling: state[pick].duplicateHandling,
    filters: state[pick].filters,
  });
  return { comparison: side('comparison'), reference: side('reference') };
}

export { sameName };
