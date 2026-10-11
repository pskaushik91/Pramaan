import { describe, expect, it } from 'vitest';
import { excelErrorOf, isExcelErrorCode } from './errors';
import { EXCEL_ERROR_CODES } from './types';

describe('Excel error detection (SPEC §8.4)', () => {
  it('knows the ten error codes', () => {
    expect(EXCEL_ERROR_CODES).toEqual(['#N/A', '#DIV/0!', '#REF!', '#VALUE!', '#NAME?', '#NUM!', '#NULL!', '#SPILL!', '#CALC!', '#GETTING_DATA']);
    for (const code of EXCEL_ERROR_CODES) expect(isExcelErrorCode(code)).toBe(true);
  });

  it('treats error cells as errors', () => {
    expect(excelErrorOf({ type: 'error', error: '#REF!' })).toBe('#REF!');
  });

  it('treats text that exactly matches a code as that error, as in CSV files saved from Excel (BL-07)', () => {
    for (const code of EXCEL_ERROR_CODES) expect(excelErrorOf({ type: 'text', text: code })).toBe(code);
    expect(excelErrorOf({ type: 'text', text: ' #N/A ' })).toBe('#N/A');
  });

  it('does not treat other text, placeholders or other values as errors', () => {
    for (const text of ['N/A', 'NA', '#n/a', '#N/A!', 'Error #N/A', '#', '']) expect(excelErrorOf({ type: 'text', text }), text).toBeNull();
    expect(excelErrorOf({ type: 'blank' })).toBeNull();
    expect(excelErrorOf({ type: 'number', number: 0, display: '0', format: 'General' })).toBeNull();
    expect(excelErrorOf({ type: 'boolean', boolean: false })).toBeNull();
  });
});
