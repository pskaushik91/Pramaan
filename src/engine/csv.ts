/**
 * CSV reading (SPEC §3 "CSV dialect", §11). The bytes are decoded as strict UTF-8 (one BOM removed) or else
 * Windows-1252, the delimiter is detected, and SheetJS parses the text with all type conversion off, so every
 * value stays raw text until SPEC §6 and §8 interpret it.
 */
import * as XLSX from 'xlsx';
import { BLANK, type Value } from './types';

export type Delimiter = ',' | ';' | '\t' | '|';

/** The delimiters the app detects in a CSV file (SPEC §3): comma, semicolon and tab, in tie-break order. */
export const CSV_DELIMITERS: readonly Delimiter[] = [',', ';', '\t'];

/**
 * The app's delimiters and the pipe, for callers that read delimited text files other than CSV, such as Pramaan MCP
 * (decision F35). The app itself never detects a pipe.
 */
export const DELIMITED_TEXT_DELIMITERS: readonly Delimiter[] = [',', ';', '\t', '|'];

/**
 * Decodes CSV bytes: strict UTF-8 first (the decoder removes one BOM, if present), then Windows-1252.
 * Windows-1252 maps every byte, so decoding never fails.
 */
export function decodeCsv(bytes: Uint8Array): { text: string; encoding: 'utf-8' | 'windows-1252' } {
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), encoding: 'utf-8' };
  } catch {
    // A UTF-8 BOM on a file that is not valid UTF-8 is still a BOM, not three Windows-1252 characters.
    const body = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? bytes.subarray(3) : bytes;
    return { text: new TextDecoder('windows-1252').decode(body), encoding: 'windows-1252' };
  }
}

/** How many records the delimiter detection samples. */
const SAMPLE_RECORDS = 50;

/**
 * Detects the delimiter among `candidates` (by default comma, semicolon or tab, SPEC §3). Delimiters are counted per
 * record, outside quoted fields, over the first records. The delimiter wins that appears in the header record and
 * gives the same count in the most records; ties go to the larger header count, then to the order of `candidates`.
 * With none, the file has one column, and the first candidate is returned.
 */
export function detectDelimiter(text: string, candidates: readonly Delimiter[] = CSV_DELIMITERS): Delimiter {
  const fallback = candidates[0] ?? ',';
  const zero = (): Record<Delimiter, number> => ({ ',': 0, ';': 0, '\t': 0, '|': 0 });
  const records: Record<Delimiter, number>[] = [];
  let counts = zero();
  let hasContent = false;
  let inQuotes = false;
  for (let i = 0; i < text.length && records.length < SAMPLE_RECORDS; i++) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') i++;
        else inQuotes = false;
      }
      continue;
    }
    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      if (hasContent) records.push(counts);
      counts = zero();
      hasContent = false;
      continue;
    }
    hasContent = true;
    if (ch === '"') inQuotes = true;
    else if (ch === ',' || ch === ';' || ch === '\t' || ch === '|') counts[ch]++;
  }
  if (hasContent && records.length < SAMPLE_RECORDS) records.push(counts);
  if (records.length === 0) return fallback;

  let best: { delimiter: Delimiter; consistent: number; header: number } | null = null;
  for (const delimiter of candidates) {
    const header = records[0]![delimiter];
    if (header === 0) continue;
    const consistent = records.filter((record) => record[delimiter] === header).length;
    if (!best || consistent > best.consistent || (consistent === best.consistent && header > best.header)) {
      best = { delimiter, consistent, header };
    }
  }
  return best?.delimiter ?? fallback;
}

/**
 * A first record that SheetJS skips again after parsing. It makes the text start with a quote, so SheetJS never
 * sniffs the content as another format (text starting with `<` would otherwise be read as HTML).
 */
const SENTINEL_RECORD = '"PRAMAAN"\n';

/** Parses decoded CSV text into rows of raw text values. rows[0] is the header record (row 1). */
export function parseCsv(text: string, delimiter: Delimiter): Value[][] {
  const workbook = XLSX.read(SENTINEL_RECORD + text, {
    type: 'string',
    raw: true,
    FS: delimiter,
    dense: true,
    cellDates: false,
    cellFormula: false,
    cellHTML: false,
  });
  const sheet = workbook.Sheets[workbook.SheetNames[0]!];
  const data: (XLSX.CellObject | undefined)[][] = (sheet?.['!data'] as (XLSX.CellObject | undefined)[][]) ?? [];
  const rows: Value[][] = [];
  for (let r = 1; r < data.length; r++) {
    const record = data[r] ?? [];
    rows.push(Array.from(record, (cell) => csvValue(cell)));
  }
  return rows;
}

function csvValue(cell: XLSX.CellObject | undefined): Value {
  if (!cell || cell.v === undefined || cell.v === null) return BLANK;
  const text = typeof cell.v === 'string' ? cell.v : (cell.w ?? String(cell.v));
  return text === '' ? BLANK : { type: 'text', text };
}
