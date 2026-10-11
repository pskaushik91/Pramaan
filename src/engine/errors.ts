/** Excel error detection (SPEC §8.4). */
import { EXCEL_ERROR_CODES, type ExcelErrorCode, type Value } from './types';
import { cleanText } from './text';

const CODES: ReadonlySet<string> = new Set(EXCEL_ERROR_CODES);

export function isExcelErrorCode(text: string): text is ExcelErrorCode {
  return CODES.has(text);
}

/**
 * The error code of a value, or null. A value is an error whether it is stored as an error cell or as text that
 * exactly matches one of the codes (after cleaning surrounding spaces), as in CSV files saved from Excel.
 */
export function excelErrorOf(value: Value): ExcelErrorCode | null {
  if (value.type === 'error') return value.error;
  if (value.type === 'text') {
    const text = cleanText(value.text);
    if (isExcelErrorCode(text)) return text;
  }
  return null;
}
