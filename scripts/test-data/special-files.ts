import { strToU8, zipSync, type Zippable } from 'fflate';
import type { FileSpec } from './model';

const ascii = (s: string): number[] => [...strToU8(s)];

/** `.DS_Store` header: 00 00 00 01 'Bud1', then zeros to a fixed 64 bytes. */
function dsStore(): Uint8Array {
  const out = new Uint8Array(64);
  out.set([0x00, 0x00, 0x00, 0x01, ...ascii('Bud1')]);
  return out;
}

/** Office owner lock file: a length byte, the user name padded with spaces to 54 bytes, zeros to a fixed 165 bytes. */
function officeLockFile(): Uint8Array {
  const name = 'Pramaan test';
  const out = new Uint8Array(165);
  out.fill(0x20, 0, 54);
  out[0] = name.length;
  out.set(ascii(name), 1);
  return out;
}

/** AppleDouble resource-fork header: magic 00 05 16 07, version 00 02 00 00, 'Mac OS X' filler, zero entries; 26 bytes. */
function appleDouble(): Uint8Array {
  const out = new Uint8Array(26);
  out.set([0x00, 0x05, 0x16, 0x07, 0x00, 0x02, 0x00, 0x00, ...ascii('Mac OS X')]);
  out.fill(0x20, 16, 24);
  return out;
}

/**
 * A small fixed workbook (sheet "Corrupt") written straight into a zip with fixed timestamps; the
 * internal source of the truncated `Corrupt.xlsx`. The zip is stored (level 0), so it is longer than 512 bytes.
 */
export function validSmallXlsx(): Uint8Array {
  const rows: string[][] = [['Trade ID', 'Book', 'Notional']];
  for (let i = 1; i <= 12; i++) rows.push([`T${1000 + i}`, i % 2 ? 'FX' : 'Rates', String(i * 1000)]);
  const col = ['A', 'B', 'C'];
  const sheetData = rows
    .map(
      (row, r) =>
        `<row r="${r + 1}">` +
        row.map((v, c) => `<c r="${col[c]}${r + 1}" t="inlineStr"><is><t>${v}</t></is></c>`).join('') +
        '</row>',
    )
    .join('');
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const mtime = new Date(2026, 0, 1, 0, 0, 0); // local components: zip metadata only, TZ-independent
  const part = (text: string): [Uint8Array, { mtime: Date; level: 0 }] => [strToU8(text), { mtime, level: 0 }];
  const files: Zippable = {
    '[Content_Types].xml': part(
      xml +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '</Types>',
    ),
    '_rels/.rels': part(
      xml +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>',
    ),
    'xl/workbook.xml': part(
      xml +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets><sheet name="Corrupt" sheetId="1" r:id="rId1"/></sheets></workbook>',
    ),
    'xl/_rels/workbook.xml.rels': part(
      xml +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '</Relationships>',
    ),
    'xl/worksheets/sheet1.xml': part(
      xml + `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetData}</sheetData></worksheet>`,
    ),
  };
  return zipSync(files);
}

/** The deliberate clutter and unreadable files of the folder-reading scenarios (SPEC IN-08 to IN-10, IN-25). */
export function specialFiles(): FileSpec[] {
  return [
    { kind: 'raw', path: '.DS_Store', bytes: dsStore() },
    { kind: 'raw', path: '~$Comparison.xlsx', bytes: officeLockFile() },
    { kind: 'raw', path: '._Comparison.xlsx', bytes: appleDouble() },
    { kind: 'raw', path: 'Corrupt.xlsx', bytes: validSmallXlsx().slice(0, 512) },
    {
      kind: 'xlsx',
      path: 'Archive/Old Comparison.xlsx',
      sheets: [
        {
          name: 'Main',
          rows: [
            ['Trade ID', 'Book', 'Notional'],
            ['A-1001', 'FX', { number: 1500000 }],
            ['A-1002', 'Rates', { number: 250000 }],
            ['A-1003', 'FX', { number: 980000 }],
          ],
        },
      ],
    },
  ];
}
