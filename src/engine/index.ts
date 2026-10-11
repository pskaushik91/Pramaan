/**
 * The comparison engine (SPEC §11): pure TypeScript that takes file bytes and the Setup and returns the prepared
 * data, the results model and the data issues. No DOM, no File System Access API, no UI or folder-layer imports.
 */
export * from './types';
export { cleanText, isBlankText, normaliseHeader, headersMatch, findHeaderColumns, sameName } from './text';
export { excelErrorOf, isExcelErrorCode } from './errors';
export {
  type CalendarDate,
  dayNumber,
  fromDayNumber,
  isValidDate,
  serialToDate,
  dateToSerial,
  formatDate,
  isoDate,
  parseDateText,
} from './dates';
export { decodeCsv, detectDelimiter, type Delimiter } from './csv';
export {
  UNREADABLE_MESSAGE,
  type CellRange,
  type FileFormat,
  type Sheet,
  type SheetListResult,
  type SheetReadResult,
  csvSheetName,
  fileFormat,
  listSheets,
  readSheet,
} from './workbook';
export { checkHeaderRow, headerTexts, rangeReference } from './sheet';
export { displayText } from './values';
export { BLANK_DISPLAYED_KEY, compositeKey, displayedKey, escapeKeyPart, keyText, padKeyText, padLength } from './keys';
export {
  type DuplicateKey,
  type LoadResult,
  type PreparedData,
  type PreparedRow,
  type PreparedSide,
  type SourceFile,
  findDuplicates,
  loadSheets,
  prepare,
} from './prepare';
