import { describe, expect, it } from 'vitest';
import { classifyEntry, isSetupFileName } from './classify';

describe('classifyEntry (SPEC §3, §4.1, §4.9)', () => {
  it.each(['Comparison.xlsx', 'Book.XLSM', 'Old.xls', 'Comparison.csv', 'Report.CSV', 'Société.xlsx'])('lists %j as a spreadsheet', (name) => {
    expect(classifyEntry(name)).toBe('spreadsheet');
  });

  it('lists unreadable spreadsheets too: readability is decided by reading them (IN-08, IN-09)', () => {
    expect(classifyEntry('Protected.xlsx')).toBe('spreadsheet');
    expect(classifyEntry('Corrupt.xlsx')).toBe('spreadsheet');
  });

  it.each(['Main.pramaan.json', 'UI-15 Renamed header.pramaan.json', 'Old.PRAMAAN.JSON'])('lists %j under Saved setups', (name) => {
    expect(classifyEntry(name)).toBe('setup');
  });

  it.each([
    '~$Comparison.xlsx', // Excel lock file (IN-10)
    '.DS_Store', // hidden file (IN-25)
    '._Comparison.xlsx', // macOS resource fork file (IN-25)
    '.hidden.csv',
    '.pramaan.json',
    'notes.txt',
    'data.json',
    'archive.zip',
    'xlsx',
  ])('ignores %j', (name) => {
    expect(classifyEntry(name)).toBe('ignored');
  });

  it('recognises setup file names', () => {
    expect(isSetupFileName('Main.pramaan.json')).toBe(true);
    expect(isSetupFileName('.pramaan.json')).toBe(false);
    expect(isSetupFileName('Main.json')).toBe(false);
  });
});
