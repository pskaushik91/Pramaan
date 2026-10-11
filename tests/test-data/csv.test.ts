import { describe, expect, it } from 'vitest';
import type { FileSpec } from '../../scripts/test-data/model';
import { writeCsv } from '../../scripts/test-data/write-csv';

type CsvSpec = Extract<FileSpec, { kind: 'csv' }>;

const spec = (over: Partial<CsvSpec> = {}): CsvSpec => ({
  kind: 'csv',
  path: 'x.csv',
  rows: [
    ['Trade ID', 'Name'],
    ['1', 'a,b'],
  ],
  delimiter: ',',
  encoding: 'utf-8',
  lineEnding: '\r\n',
  trailingLineEnding: true,
  ...over,
});

const bytes = (s: string): number[] => [...new TextEncoder().encode(s)];
const hex = (u: Uint8Array): string => [...u].map((b) => b.toString(16).padStart(2, '0')).join(' ');

describe('writeCsv', () => {
  it('writes comma-separated UTF-8 with CRLF and quotes only the field that needs it', () => {
    expect([...writeCsv(spec())]).toEqual(bytes('Trade ID,Name\r\n1,"a,b"\r\n'));
  });

  it('doubles quotes and quotes fields holding a quote, CR or LF', () => {
    const out = writeCsv(spec({ rows: [['say "hi"', 'x\ny', 'p\rq', 'plain']] }));
    expect(new TextDecoder().decode(out)).toBe('"say ""hi""","x\ny","p\rq",plain\r\n');
  });

  it('uses the semicolon dialect and does not quote a comma there', () => {
    const out = writeCsv(spec({ delimiter: ';', rows: [['a;b', 'c,d']] }));
    expect(new TextDecoder().decode(out)).toBe('"a;b";c,d\r\n');
  });

  it('uses the tab dialect', () => {
    const out = writeCsv(spec({ delimiter: '\t', rows: [['a\tb', 'c']] }));
    expect(new TextDecoder().decode(out)).toBe('"a\tb"\tc\r\n');
  });

  it('writes the BOM EF BB BF exactly once for utf-8-bom', () => {
    const out = writeCsv(spec({ encoding: 'utf-8-bom' }));
    expect([...out.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect([...out.slice(3)]).toEqual(bytes('Trade ID,Name\r\n1,"a,b"\r\n'));
    const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(out);
    expect(text.split('﻿').length - 1).toBe(1);
  });

  it('writes no BOM for plain utf-8', () => {
    expect(writeCsv(spec())[0]).toBe('T'.charCodeAt(0));
  });

  it('encodes Société in Windows-1252 as 53 6F 63 69 E9 74 E9', () => {
    const out = writeCsv(spec({ encoding: 'windows-1252', rows: [['Société']], trailingLineEnding: false }));
    expect(hex(out)).toBe('53 6f 63 69 e9 74 e9');
  });

  it('encodes the 0x80-0x9F block of Windows-1252 (euro, curly quotes, en dash)', () => {
    const out = writeCsv(spec({ encoding: 'windows-1252', rows: [['€‘’“”–']], trailingLineEnding: false }));
    expect(hex(out)).toBe('80 91 92 93 94 96');
  });

  it('throws on a character Windows-1252 cannot hold', () => {
    expect(() => writeCsv(spec({ encoding: 'windows-1252', rows: [['日本']] }))).toThrow(/1252/);
    expect(() => writeCsv(spec({ encoding: 'windows-1252', rows: [['a\u{1F600}']] }))).toThrow(/1252/);
  });

  it('writes a CR-only file with no LF byte', () => {
    const out = writeCsv(spec({ lineEnding: '\r' }));
    expect(out.includes(0x0a)).toBe(false);
    expect([...out]).toEqual(bytes('Trade ID,Name\r1,"a,b"\r'));
  });

  it('writes an LF file with no CR byte', () => {
    const out = writeCsv(spec({ lineEnding: '\n' }));
    expect(out.includes(0x0d)).toBe(false);
  });

  it('omits the final line terminator when trailingLineEnding is false', () => {
    const out = writeCsv(spec({ trailingLineEnding: false }));
    expect([...out]).toEqual(bytes('Trade ID,Name\r\n1,"a,b"'));
  });
});
