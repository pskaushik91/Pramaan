import type { FileSpec } from './model';

/** Windows-1252 bytes 0x80-0x9F (the part that differs from ISO-8859-1). 0x81, 0x8D, 0x8F, 0x90 and 0x9D are undefined. */
const CP1252_HIGH: Record<number, number> = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87,
  0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e,
  0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
  0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
};

function encodeWindows1252(text: string, path: string): Uint8Array {
  const out: number[] = [];
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (cp < 0x80 || (cp >= 0xa0 && cp <= 0xff)) out.push(cp);
    else if (CP1252_HIGH[cp] !== undefined) out.push(CP1252_HIGH[cp]!);
    else throw new Error(`writeCsv(${path}): U+${cp.toString(16).toUpperCase().padStart(4, '0')} cannot be encoded in Windows-1252`);
  }
  return Uint8Array.from(out);
}

function field(value: string, delimiter: string): string {
  if (value.includes(delimiter) || value.includes('"') || value.includes('\r') || value.includes('\n')) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}

export function writeCsv(spec: Extract<FileSpec, { kind: 'csv' }>): Uint8Array {
  const lines = spec.rows.map((row) => row.map((v) => field(v, spec.delimiter)).join(spec.delimiter));
  const text = lines.join(spec.lineEnding) + (spec.trailingLineEnding && lines.length > 0 ? spec.lineEnding : '');
  if (spec.encoding === 'windows-1252') return encodeWindows1252(text, spec.path);
  const body = new TextEncoder().encode(text);
  if (spec.encoding === 'utf-8') return body;
  const out = new Uint8Array(body.length + 3);
  out.set([0xef, 0xbb, 0xbf]);
  out.set(body, 3);
  return out;
}
