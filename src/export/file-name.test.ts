import { describe, expect, it } from 'vitest';
import { exportBaseName, freeExportName, numberedExportName, withoutExtension } from './file-name';

describe('export file name (SPEC §9.4)', () => {
  it('names the workbook after both files and the local date and time', () => {
    expect(exportBaseName('Comparison.xlsx', 'Reference.xlsx', { year: 2027, month: 4, day: 1, hours: 9, minutes: 30 })).toBe(
      'Comparison_vs_Reference_20270401_0930',
    );
    expect(exportBaseName('Semicolon.csv', 'Dates 1904.xlsx', { year: 2027, month: 12, day: 31, hours: 23, minutes: 5 })).toBe(
      'Semicolon_vs_Dates 1904_20271231_2305',
    );
  });

  it('drops only the last extension (C15)', () => {
    expect(withoutExtension('Main.v2.xlsx')).toBe('Main.v2');
    expect(withoutExtension('Société.xlsx')).toBe('Société');
  });

  it('numbers later names _2, _3 and so on before .xlsx', () => {
    expect(numberedExportName('A_vs_B_20270401_0930', 1)).toBe('A_vs_B_20270401_0930.xlsx');
    expect(numberedExportName('A_vs_B_20270401_0930', 2)).toBe('A_vs_B_20270401_0930_2.xlsx');
    expect(numberedExportName('A_vs_B_20270401_0930', 3)).toBe('A_vs_B_20270401_0930_3.xlsx');
  });

  it('picks the first name not in the folder', async () => {
    const taken = new Set(['A_vs_B_20270401_0930.xlsx', 'A_vs_B_20270401_0930_2.xlsx']);
    expect(await freeExportName('A_vs_B_20270401_0930', async (name) => taken.has(name))).toBe('A_vs_B_20270401_0930_3.xlsx');
    expect(await freeExportName('A_vs_B_20270401_0930', async () => false)).toBe('A_vs_B_20270401_0930.xlsx');
  });
});
