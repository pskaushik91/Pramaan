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
export { CSV_DELIMITERS, DELIMITED_TEXT_DELIMITERS, decodeCsv, detectDelimiter, parseCsv, type Delimiter } from './csv';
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
export { checkHeaderRow, dataRows, headerTexts, rangeReference } from './sheet';
export {
  type FilterCheck,
  type FilterEffect,
  applyFilters,
  cellPasses,
  columnSuggestions,
  conditionValues,
  filterCheck,
  filterColumn,
  filterValues,
  storedFilterValues,
  hasFilters,
  isComplete,
  valueEquals,
} from './filters';
export { displayText } from './values';
export { BLANK_DISPLAYED_KEY, compositeKey, displayedKey, escapeKeyPart, keyText, padKeyText, padLength } from './keys';
export {
  type DuplicateKey,
  type FilteredOutRow,
  type LoadResult,
  type PreparedData,
  type PreparedRow,
  type PreparedSide,
  type SideLoad,
  type SourceFile,
  findDuplicates,
  loadSheets,
  loadSide,
  prepare,
} from './prepare';
export {
  type NumberReading,
  isBlankValue,
  isPlaceholder,
  numberOf,
  readNumber,
  readNumberText,
  round10,
} from './numeric';
export { type CompareSettings, type Interpreted, type SideValue, interpret, numbersMatch, valuesMatch } from './compare';
export { aggregate, aggregatedNumber, isNonNumericForAggregation, needsNumbers } from './aggregate';
export {
  type DuplicateCounts,
  type DuplicateNotePart,
  type HandledDuplicateKey,
  type HandlingApplied,
  type HandlingOutcome,
  type RowChoice,
  applyDuplicateHandling,
  duplicateCounts,
} from './duplicates';
export { validateSetup } from './validate';
export {
  type ExceptionRow,
  type GridColumn,
  type GridRow,
  type Group,
  type KeyStatus,
  type Results,
  type ResultRow,
  type ResultsSide,
  type RowStatus,
  type SideSummary,
  type Summary,
  buildResults,
} from './results';
export { type StartRunResult, finishRun, runComparison, startRun } from './run';
export { type CheckSide, type KeyCheck, type KeyCheckSide, keyCheck, usablePairs } from './keycheck';
export { type DuplicateReview, type ReviewColumn, type ReviewInput, type ReviewKey, type ReviewRow, duplicateReview } from './review';
