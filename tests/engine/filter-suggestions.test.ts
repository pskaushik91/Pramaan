/**
 * Row filter suggestions (F31, design §8.3, ruling R16) against the test workbooks: every value a Value control offers
 * keeps at least one row of its column when chosen for `Equal to`, and no value is offered twice.
 */
import { describe, expect, it } from 'vitest';
import { columnSuggestions, filterCheck, headerTexts, listSheets, readSheet, type Sheet } from '../../src/engine';
import { readTestFile } from './harness';

const FILES = ['Comparison.xlsx', 'Reference.xlsx', 'Comparison.xls', 'Comparison.csv', 'Reference.csv', 'Dates 1904.xlsx', 'Dates 1904 DT-08.xlsx'];

const sheets: { file: string; sheet: Sheet }[] = FILES.flatMap((file) => {
  const bytes = readTestFile(file);
  if (!bytes) throw new Error(`missing test file ${file}`);
  const list = listSheets(file, bytes);
  if (!list.ok) throw new Error(`cannot list ${file}`);
  return list.sheetNames.flatMap((name) => {
    const read = readSheet(file, bytes, name);
    return read.ok ? [{ file, sheet: read.sheet }] : [];
  });
});

describe('every suggestion keeps a row when chosen (ruling R16)', () => {
  it('covers Main, the NU-* and DT-* sheets and a 1904 workbook', () => {
    const names = sheets.map(({ sheet }) => sheet.name);
    expect(names).toContain('Main');
    expect(names.some((name) => name.startsWith('NU-'))).toBe(true);
    expect(names.some((name) => name.startsWith('DT-'))).toBe(true);
    expect(sheets.some(({ sheet }) => sheet.date1904)).toBe(true);
  });

  it.each(sheets.map(({ file, sheet }) => ({ label: `${file} / ${sheet.name}`, sheet })))('$label', ({ sheet }) => {
    for (const header of new Set(headerTexts(sheet))) {
      const suggestions = columnSuggestions(sheet, header);
      const values = suggestions.map((s) => s.value);
      expect(new Set(values).size, `${header}: no value offered twice`).toBe(values.length);
      for (const { value } of suggestions) {
        const effect = filterCheck(sheet, [{ column: header, condition: 'Equal to', values: [value] }]).filters[0]!;
        expect(effect.kept, `${header}: Equal to ${value}`).toBeGreaterThan(0);
      }
    }
  });
});
