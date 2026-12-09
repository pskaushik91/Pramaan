import { describe, expect, it } from 'vitest';
import { DELIMITED_TEXT_DELIMITERS, decodeCsv, detectDelimiter, parseCsv, type Delimiter } from './csv';
import { readSheet } from './workbook';
import { displayText } from './values';

const utf8 = (text: string) => new TextEncoder().encode(text);
const bytes = (...values: number[]) => new Uint8Array(values);
const cells = (text: string, delimiter: Delimiter = ',') => parseCsv(text, delimiter).map((row) => row.map(displayText));

describe('decodeCsv: encodings (SPEC §3, §11)', () => {
  it('decodes UTF-8', () => {
    expect(decodeCsv(utf8('Société,Zürich'))).toEqual({ text: 'Société,Zürich', encoding: 'utf-8' });
  });

  it('removes exactly one BOM from UTF-8 (IN-06)', () => {
    expect(decodeCsv(bytes(0xef, 0xbb, 0xbf, ...utf8('Trade ID'))).text).toBe('Trade ID');
    expect(decodeCsv(bytes(0xef, 0xbb, 0xbf, 0xef, 0xbb, 0xbf, ...utf8('A'))).text).toBe('\uFEFFA');
  });

  it('falls back to Windows-1252 when the bytes are not valid UTF-8 (IN-05)', () => {
    // "Société" with é = 0xE9; "Banque d’Escompte" with ’ = 0x92; € = 0x80
    const decoded = decodeCsv(bytes(0x53, 0x6f, 0x63, 0x69, 0xe9, 0x74, 0xe9, 0x2c, 0x64, 0x92, 0x45, 0x2c, 0x80));
    expect(decoded).toEqual({ text: 'Société,d’E,€', encoding: 'windows-1252' });
  });

  it('removes a UTF-8 BOM from a file that falls back to Windows-1252', () => {
    expect(decodeCsv(bytes(0xef, 0xbb, 0xbf, 0x41, 0xe9))).toEqual({ text: 'Aé', encoding: 'windows-1252' });
  });
});

describe('detectDelimiter (SPEC §3)', () => {
  it('detects comma, semicolon and tab', () => {
    expect(detectDelimiter('a,b,c\n1,2,3\n')).toBe(',');
    expect(detectDelimiter('a;b;c\n1;2;3\n')).toBe(';');
    expect(detectDelimiter('a\tb\tc\n1\t2\t3\n')).toBe('\t');
  });

  it('ignores delimiters inside quoted fields', () => {
    expect(detectDelimiter('a,b\n"1;2;3",x\n"4;5;6",y\n')).toBe(',');
    expect(detectDelimiter('a;b\n"1,250,000.00";x\n')).toBe(';');
  });

  it('prefers the delimiter with a consistent count over one that appears inside values (IN-04)', () => {
    const text = 'Trade ID;Book;Notional;Counterparty\nT1;FX;1,250,000.00;Barclays\nT2;IR;500;HSBC\n';
    expect(detectDelimiter(text)).toBe(';');
  });

  it('works with every line ending', () => {
    expect(detectDelimiter('a;b\r1;2\r3;4\r')).toBe(';');
    expect(detectDelimiter('a;b\r\n1;2\r\n')).toBe(';');
  });

  it('defaults to comma for a single column', () => {
    expect(detectDelimiter('Trade ID\nT1\n')).toBe(',');
    expect(detectDelimiter('')).toBe(',');
  });
});

describe('pipe delimiter for delimited text (decision F35)', () => {
  it('is never detected by default, so the app reads CSV files as before', () => {
    expect(detectDelimiter('a|b|c\n1|2|3\n')).toBe(',');
    expect(detectDelimiter('a|b;c\n1|2;3\n')).toBe(';');
  });

  it('is detected when the caller offers it', () => {
    expect(detectDelimiter('a|b|c\n1|2|3\n', DELIMITED_TEXT_DELIMITERS)).toBe('|');
    expect(detectDelimiter('Trade ID|Notional\nT1|1,250,000.00\nT2|500\n', DELIMITED_TEXT_DELIMITERS)).toBe('|');
    expect(detectDelimiter('a|b\n"1,2,3"|x\n', DELIMITED_TEXT_DELIMITERS)).toBe('|');
  });

  it('keeps the app\'s choice when the pipe is only one of the candidates', () => {
    expect(detectDelimiter('a,b,c\n1,2,3\n', DELIMITED_TEXT_DELIMITERS)).toBe(',');
    expect(detectDelimiter('a\tb\n1|2\t3\n', DELIMITED_TEXT_DELIMITERS)).toBe('\t');
  });

  it('falls back to the first candidate for a single column', () => {
    expect(detectDelimiter('Trade ID\nT1\n', ['|'])).toBe('|');
    expect(detectDelimiter('', ['|'])).toBe('|');
  });

  it('parses pipe-delimited text as raw text, with quoted fields kept whole', () => {
    expect(cells('Trade ID|Notional|Note\nT1|1,250.00|"a|b"\nT2||x\n', '|')).toEqual([
      ['Trade ID', 'Notional', 'Note'],
      ['T1', '1,250.00', 'a|b'],
      ['T2', '', 'x'],
    ]);
  });
});

describe('parseCsv: raw text (SPEC §3, §11)', () => {
  it('keeps every value as the text in the file (IN-07)', () => {
    expect(cells('a,b,c,d,e,f\n00123,03/04/2027,1.5E+06,TRUE,5%,=1+1\n')).toEqual([
      ['a', 'b', 'c', 'd', 'e', 'f'],
      ['00123', '03/04/2027', '1.5E+06', 'TRUE', '5%', '=1+1'],
    ]);
    for (const value of parseCsv('a\n00123\n', ',')[1]!) expect(value).toEqual({ type: 'text', text: '00123' });
  });

  it('reads CRLF, LF and CR-only line endings to the same rows (IN-24)', () => {
    const rows = [
      ['Trade ID', 'Notional'],
      ['T1', '100'],
      ['T2', '200'],
    ];
    for (const ending of ['\r\n', '\n', '\r']) {
      const text = rows.map((row) => row.join(',')).join(ending) + ending;
      expect(cells(text), JSON.stringify(ending)).toEqual(rows);
    }
  });

  it('does not create a record from the final line ending', () => {
    expect(cells('a\n1\n')).toHaveLength(2);
    expect(cells('a\n1')).toHaveLength(2);
  });

  it('handles quoted fields: delimiters, doubled quotes and line breaks inside quotes', () => {
    expect(cells('a,b\n"1,250,000.00","say ""hi"""\n"two\nlines",x\n')).toEqual([
      ['a', 'b'],
      ['1,250,000.00', 'say "hi"'],
      ['two\nlines', 'x'],
    ]);
  });

  it('keeps spaces, and reads empty fields as blank', () => {
    const result = readSheet('Spaces.csv', utf8('a,b,c\n  sp  ,,""\n'), 'Spaces');
    if (!result.ok) throw new Error('not read');
    const row = result.sheet.rows[1];
    expect(row![0]).toEqual({ type: 'text', text: '  sp  ' });
    expect(row![1]).toEqual({ type: 'blank' });
    expect(row![2]).toEqual({ type: 'blank' });
  });

  it('reads text that starts like another format as CSV', () => {
    expect(cells('<b>,x\n1,2\n')).toEqual([
      ['<b>', 'x'],
      ['1', '2'],
    ]);
    expect(cells('ID,Name\n1,2\n')).toEqual([
      ['ID', 'Name'],
      ['1', '2'],
    ]);
    expect(cells('PK,x\n1,2\n')[0]).toEqual(['PK', 'x']);
  });

  it('keeps accented and non-Latin text', () => {
    expect(cells('a\nSociété\n東京\n').slice(1)).toEqual([['Société'], ['東京']]);
  });

  it('keeps error codes and placeholders as text', () => {
    expect(parseCsv('a,b\n#N/A,N/A\n', ',')[1]).toEqual([
      { type: 'text', text: '#N/A' },
      { type: 'text', text: 'N/A' },
    ]);
  });
});

describe('readSheet on a CSV file', () => {
  it('is one sheet named after the file, read with the detected dialect', () => {
    const result = readSheet('Semicolon.csv', utf8('Trade ID;Notional\r\nT1;1,250,000.00\r\n'), 'Semicolon');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.sheet.name).toBe('Semicolon');
    expect(result.sheet.rows.map((row) => row.map(displayText))).toEqual([
      ['Trade ID', 'Notional'],
      ['T1', '1,250,000.00'],
    ]);
    expect(result.sheet.merges).toEqual([]);
  });

  it('reports a missing sheet when the name does not match the file', () => {
    expect(readSheet('Comparison.csv', utf8('a\n1\n'), 'Main')).toEqual({ ok: false, reason: 'sheet-missing' });
  });
});
