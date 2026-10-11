import type { SetupFile } from './setup-schema';

export type ExcelErrorCode =
  | '#N/A'
  | '#DIV/0!'
  | '#REF!'
  | '#VALUE!'
  | '#NAME?'
  | '#NUM!'
  | '#NULL!'
  | '#SPILL!'
  | '#CALC!'
  | '#GETTING_DATA';

export const EXCEL_ERROR_CODES: readonly ExcelErrorCode[] = [
  '#N/A',
  '#DIV/0!',
  '#REF!',
  '#VALUE!',
  '#NAME?',
  '#NUM!',
  '#NULL!',
  '#SPILL!',
  '#CALC!',
  '#GETTING_DATA',
];

export type CellValue =
  | null // empty cell
  | string // text cell, stored exactly
  | { number: number; format?: string } // number cell; format = Excel number format, default General
  | { date: string; format?: string } // 'yyyy-mm-dd' or 'yyyy-mm-ddThh:mm'; default format 'dd/mm/yyyy' (with time: 'dd/mm/yyyy hh:mm')
  | { boolean: boolean }
  | { error: ExcelErrorCode }
  | { formula: string; result?: number | string | boolean }; // result omitted = no cached value

export interface SheetData {
  name: string;
  rows: CellValue[][];
  merges?: string[];
  hiddenRows?: number[];
  autoFilter?: string;
}
// rows[0] is Excel row 1 (headers). merges are A1 ranges; the top-left cell holds the value, other cells must be null.

export type FileSpec =
  | { kind: 'xlsx'; path: string; sheets: SheetData[]; date1904?: boolean; password?: string }
  | { kind: 'xls'; path: string; sheets: SheetData[] }
  | {
      kind: 'csv';
      path: string;
      rows: string[][];
      delimiter: ',' | ';' | '\t';
      encoding: 'utf-8' | 'utf-8-bom' | 'windows-1252';
      lineEnding: '\r\n' | '\n' | '\r';
      trailingLineEnding: boolean;
    }
  | { kind: 'raw'; path: string; bytes: Uint8Array };

export type ScenarioKind = 'engine' | 'ui' | 'results-screen' | 'export';

export interface ScenarioRun {
  name: string;
  setup: SetupFile;
  /** Setup written to test-data/setups/<name>.pramaan.json (or test-data/<name>.pramaan.json for 'root'). */
  location?: 'setups' | 'root';
  /**
   * The Setup deliberately names a file or sheet that does not exist (a validation scenario such as a deleted
   * sheet). `check:test-data` then skips its file and sheet existence check for this run.
   */
  allowMissing?: boolean;
}

export interface Scenario {
  id: string; // e.g. 'KY-01'
  title: string; // the §13 Scenario cell, verbatim
  kind: ScenarioKind;
  sheets?: { comparison?: SheetData[]; reference?: SheetData[] }; // appended to Comparison.xlsx / Reference.xlsx
  files?: FileSpec[]; // any other files this scenario needs
  runs: ScenarioRun[]; // >= 1 for every scenario
  uses?: string[]; // test-data paths used but owned by another scenario (for SCENARIOS.md)
  outcome: string; // expected outcome in words (markdown), for SCENARIOS.md
  notes?: string; // rulings specific to this scenario
}
