/** Builds in-memory sheets for engine unit tests. */
import { BLANK, type Value } from '../../src/engine/types';
import type { CellRange, Sheet } from '../../src/engine/workbook';

export type CellInput = string | number | null | Value;

export function cell(input: CellInput): Value {
  if (input === null) return BLANK;
  if (typeof input === 'string') return { type: 'text', text: input };
  if (typeof input === 'number') return { type: 'number', number: input, display: String(input), format: 'General' };
  return input;
}

/** Parses an A1 range such as `B2:B4` into a 0-based range. */
export function range(a1: string): CellRange {
  const corner = (ref: string) => {
    const [, letters, digits] = /^([A-Z]+)(\d+)$/.exec(ref)!;
    let c = 0;
    for (const letter of letters!) c = c * 26 + (letter.charCodeAt(0) - 64);
    return { r: Number(digits) - 1, c: c - 1 };
  };
  const [start, end = start] = a1.split(':');
  return { s: corner(start!), e: corner(end!) };
}

export function sheet(name: string, rows: CellInput[][], options: { merges?: string[]; date1904?: boolean } = {}): Sheet {
  const columnCount = Math.max(...rows.map((row) => row.length));
  return {
    name,
    rows: rows.map((row) => Array.from({ length: columnCount }, (_, c) => cell(row[c] ?? null))),
    columnCount,
    merges: (options.merges ?? []).map(range),
    hiddenRows: [],
    date1904: options.date1904 ?? false,
  };
}
