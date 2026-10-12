import { describe, expect, it } from 'vitest';
import { classifyEntry } from './classify';

describe('classifyEntry (SPEC §3, §4.1, §4.9)', () => {
  it.each(['Comparison.xlsx', 'Book.XLSM', 'Old.xls', 'Comparison.csv', 'Report.CSV', 'Société.xlsx'])('lists %j as a spreadsheet', (name) => {
    expect(classifyEntry(name)).toBe('spreadsheet');
  });

  it('lists unreadable spreadsheets too: readability is decided by reading them (IN-08, IN-09)', () => {
    expect(classifyEntry('Protected.xlsx')).toBe('spreadsheet');
    expect(classifyEntry('Corrupt.xlsx')).toBe('spreadsheet');
  });

  it.each(['Main.pramaan.json', 'UI-15 Renamed header.pramaan.json', 'Old.PRAMAAN.JSON', 'Pramaan.pramaan (1).json', 'Pramaan.pramaan-2.json', 'data.json'])(
    'reads %j to see whether it is a saved setup (F22: found by content)',
    (name) => {
      expect(classifyEntry(name)).toBe('setup');
    },
  );

  it.each([
    '~$Comparison.xlsx', // Excel lock file (IN-10)
    '.DS_Store', // hidden file (IN-25)
    '._Comparison.xlsx', // macOS resource fork file (IN-25)
    '.hidden.csv',
    '.pramaan.json',
    'notes.txt',
    '~$Pramaan.pramaan.json',
    'archive.zip',
    'xlsx',
  ])('ignores %j', (name) => {
    expect(classifyEntry(name)).toBe('ignored');
  });

});
