/**
 * The Excel export (SPEC §9.4) against real runs of the test data (Phase 5): each run's workbook is built as Export to
 * Excel builds it, opened with ExcelJS, and its sheet names, columns, values, cell types and fills are checked
 * (EX-04 to EX-09). EX-07 is also checked here for every run with a grid; the e2e tests check the files the browser
 * writes.
 */
import { readdirSync } from 'node:fs';
import path from 'node:path';
import type ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { BAND_FILLS, buildExportWorkbook, FILL_FALSE, FILL_ONLY_IN_COMPARISON } from '../../src/export/workbook';
import { onlyInText, sideLabels, type SideLabels } from '../../src/ui/state/labels';
import { gridColumns, gridRowHighlights, gridRowTexts } from '../../src/ui/state/results';
import type { ExpectedFile, RunExpectation } from '../../scripts/test-data/expected-schema';
import { expectedDisplay, findRunExpectation, loadExpected, runFull, TEST_DATA } from '../engine/harness';
import { cellDisplay, cellShape, fillOf, openWorkbook, sheetRecords, sheetTable, type CellShape } from './read-export';

/** Run was clicked at 09:30 on 1 April 2027 (UTC; the run time only appears on the Summary sheet). */
const RAN_AT = Date.UTC(2027, 3, 1, 9, 30);

const workbooks = new Map<string, Promise<ExcelJS.Workbook>>();

/** The export workbook of a run, built once per run. */
function exported(run: string): Promise<ExcelJS.Workbook> {
  let workbook = workbooks.get(run);
  if (!workbook) {
    const outcome = runFull(run);
    if (outcome.kind !== 'results') throw new Error(`run ${run} is blocked`);
    workbook = buildExportWorkbook({ results: outcome.results, ranAt: RAN_AT, sheets: outcome.sheets }).then(openWorkbook);
    workbooks.set(run, workbook);
  }
  return workbook;
}

async function sheet(run: string, name: string): Promise<ExcelJS.Worksheet> {
  const found = (await exported(run)).getWorksheet(name);
  if (!found) throw new Error(`run ${run} has no ${name} sheet`);
  return found;
}

// Cell shapes, for exact comparisons.
const t = (text: string): CellShape => ({ type: 'text', text });
const n = (number: number, numFmt = 'General'): CellShape => ({ type: 'number', number, numFmt });
const d = (date: string): CellShape => ({ type: 'date', date, numFmt: 'dd/mm/yyyy' });
const b = (boolean: boolean): CellShape => ({ type: 'boolean', boolean });
const E: CellShape = { type: 'empty' };

/** A data row of a sheet, by the text of its first cell matching `key` in the column `column`. */
async function rowWhere(run: string, name: string, column: string, value: string): Promise<Record<string, ExcelJS.Cell>> {
  const { headers, rows } = sheetTable(await sheet(run, name));
  const c = headers.indexOf(column);
  const row = rows.find((cells) => cellDisplay(cells[c]!) === value);
  if (!row) throw new Error(`run ${run}, ${name}: no row with ${column} ${value}`);
  return Object.fromEntries(headers.map((header, i) => [header, row[i]!]));
}

const shapes = (row: ExcelJS.Cell[]) => row.map(cellShape);

describe('EX-04 sheets', () => {
  it.each([
    ['EX-04', ['Summary', 'Results', 'Annotated Comparison', 'Duplicates', 'Exceptions', 'Data Issues']],
    ['UI-12-reference-aggregated', ['Summary', 'Results', 'Annotated Comparison', 'Duplicates', 'Exceptions', 'Data Issues']],
    ['AG-01', ['Summary', 'Results', 'Duplicates', 'Exceptions', 'Data Issues']],
    ['EX-08', ['Summary', 'Results', 'Annotated Comparison', 'Duplicates', 'Exceptions', 'Data Issues']],
  ])('run %s has exactly the sheets of SPEC §9.4, in order', async (run, names) => {
    expect((await exported(run)).worksheets.map((ws) => ws.name)).toEqual(names);
  });

  it('keeps the header row of a sheet with nothing to list (run EX-04)', async () => {
    const duplicates = sheetTable(await sheet('EX-04', 'Duplicates'));
    expect(duplicates.headers.slice(0, 6)).toEqual(['Side', 'Source Row', 'Key', 'Key Status', 'Handling Applied', 'Differing Columns']);
    expect(duplicates.rows).toEqual([]);
    const issues = sheetTable(await sheet('EX-04', 'Data Issues'));
    expect(issues.headers).toEqual(['Side', 'Source Row', 'Column', 'Original Value', 'Issue Type']);
    expect(issues.rows).toEqual([]);
  });

  it('writes the Summary panel, run settings included (run EX-04)', async () => {
    const records = sheetRecords(await sheet('EX-04', 'Summary'));
    expect(sheetTable(await sheet('EX-04', 'Summary')).headers).toEqual(['Section', 'Item', 'Value']);
    const value = (item: string) => records.find((record) => record.Item === item)?.Value;
    expect(value('Found')).toBe('18');
    expect(value('Only in Comparison.xlsx')).toBe('2');
    expect(value('Only in Reference.xlsx')).toBe('2');
    expect(value('Keys where All Match is FALSE')).toBe('5');
    expect(value('Mismatches: Notional')).toBe('2');
    expect(value('Comparison.xlsx: Source rows')).toBe('20');
    expect(value('Reference.xlsx: Rows compared')).toBe('20');
    expect(value('Comparison file')).toBe('Comparison.xlsx');
    expect(value('Comparison sheet')).toBe('Main');
    expect(value('Reference file')).toBe('Reference.xlsx');
    expect(value('Reference sheet')).toBe('Main');
    // Run settings name the sides by role, with each side's label after the role word (F27).
    expect(value('Key Pair 1')).toBe('Comparison (Comparison.xlsx): Trade ID; Reference (Reference.xlsx): Trade ID');
    expect(value('Compare Pair 1')).toBe('Comparison (Comparison.xlsx): Notional; Reference (Reference.xlsx): Notional Amt');
    expect(value('Aggregation: Comparison (Comparison.xlsx)')).toBe('None');
    expect(value('Duplicate handling: Reference (Reference.xlsx)')).toBe('Exclude');
    expect(value('Threshold')).toBe('0');
    expect(value('Ignore sign')).toBe('Off');
    expect(value('Hidden and filtered rows')).toContain('All rows were included, whether hidden or filtered');
    expect(value('No data issues')).toBe('0');
    expect(value('Date and time of the run')).toMatch(/^01\/04\/2027 \d\d:\d\d$/);
    // The legend comes first: the file and sheet behind each role, in full (F26).
    expect(records.slice(0, 2)).toEqual([
      { Section: 'Files', Item: 'Comparison', Value: 'Comparison.xlsx · Main' },
      { Section: 'Files', Item: 'Reference', Value: 'Reference.xlsx · Main' },
    ]);
    const found = (await rowWhere('EX-04', 'Summary', 'Item', 'Found')).Value!;
    expect(cellShape(found)).toEqual(n(18));
  });

  it('names each side by role and label in the run settings, following Swap (F27, run LB-06)', async () => {
    const records = sheetRecords(await sheet('LB-06', 'Summary')).filter((record) => record.Section === 'Run settings');
    const value = (item: string) => records.find((record) => record.Item === item)?.Value;
    // LB-06 is UI-10 after Swap: Reference.xlsx is on the Comparison side.
    expect(value('Comparison file')).toBe('Reference.xlsx');
    expect(value('Key Pair 1')).toMatch(/^Comparison \(Reference\.xlsx\): .+; Reference \(Comparison\.xlsx\): .+$/);
    expect(records.map((record) => record.Item).filter((item) => /^(Aggregation|Duplicate handling):/.test(item!))).toEqual([
      'Aggregation: Comparison (Reference.xlsx)',
      'Aggregation: Reference (Comparison.xlsx)',
      'Duplicate handling: Comparison (Reference.xlsx)',
      'Duplicate handling: Reference (Comparison.xlsx)',
    ]);
  });

  it('writes the Exceptions of run EX-04', async () => {
    const { headers, rows } = sheetTable(await sheet('EX-04', 'Exceptions'));
    expect(headers).toEqual(['Key', 'Source Row', 'Notional', 'Trade Date', 'Counterparty', 'Rate']);
    expect(rows.map(shapes)).toEqual([
      [t('T1015|IR-LDN'), n(15), n(1800000, '#,##0.00'), d('2027-03-17'), t('JPMorgan'), n(0.0475, '0.00%')],
      [t('T1021|FX-LDN'), n(21), n(2000000, '#,##0.00'), d('2027-03-25'), t('Goldman Sachs'), n(0.0425, '0.00%')],
    ]);
  });

  it('writes the Exceptions and Data Issues of run EX-08', async () => {
    expect(sheetTable(await sheet('EX-08', 'Exceptions')).rows.map(shapes)).toEqual([[t('E0805|'), n(5), t('#DIV/0!'), t('BNP Paribas')]]);
    const issues = sheetTable(await sheet('EX-08', 'Data Issues')).rows.map(shapes);
    const sorted = (rows: CellShape[][]) => [...rows].map((row) => JSON.stringify(row)).sort();
    expect(sorted(issues)).toEqual(
      sorted([
        [t('Comparison.xlsx'), n(5), t('Counterparty'), t('#N/A'), t('Excel error value')],
        [t('Reference.xlsx'), n(5), t('Book'), E, t('Partly blank key')],
        [t('Reference.xlsx'), n(5), t('Notional'), t('#DIV/0!'), t('Excel error value')],
      ]),
    );
  });
});

describe('EX-05 values and types', () => {
  it('writes the Main run with original values and types', async () => {
    const t1001 = await rowWhere('EX-05', 'Results', 'Key', 'T1001|FX-LDN');
    expect(cellShape(t1001['Notional_Reference.xlsx']!)).toEqual(n(1250000, '#,##0.00'));
    expect(cellShape(t1001['Notional_Comparison.xlsx']!)).toEqual(n(1250000, '#,##0.00'));
    expect(cellShape(t1001['Trade Date_Reference.xlsx']!)).toEqual(d('2027-03-01'));
    expect(cellShape(t1001['Trade Date_Comparison.xlsx']!)).toEqual(d('2027-03-01'));
    expect(cellShape(t1001['Counterparty_Reference.xlsx']!)).toEqual(t('Barclays'));
    expect(cellShape(t1001['Counterparty_Comparison.xlsx']!)).toEqual(t('Barclays'));
    expect(cellShape(t1001['Rate_Reference.xlsx']!)).toEqual(n(0.0425, '0.00%'));
    expect(cellShape(t1001['Rate_Comparison.xlsx']!)).toEqual(n(0.0425, '0.00%'));
    for (const column of ['Notional_Match', 'Trade Date_Match', 'Counterparty_Match', 'Rate_Match', 'All Match']) {
      expect(cellShape(t1001[column]!), column).toEqual(b(true));
    }
    expect(cellShape(t1001['Key']!)).toEqual(t('T1001|FX-LDN'));
    expect(cellShape(t1001['Key Status']!)).toEqual(t('Found'));
    expect(cellShape(t1001['Duplicate Note']!)).toEqual(E);

    const t1004 = await rowWhere('EX-05', 'Results', 'Key', 'T1004|IR-LDN');
    expect(cellShape(t1004['Notional_Reference.xlsx']!)).toEqual(t('2500000'));
    expect(cellShape(t1004['Notional_Comparison.xlsx']!)).toEqual(n(2500000, '#,##0.00'));
    expect(cellShape(t1004['Notional_Match']!)).toEqual(b(true));

    const t1005 = await rowWhere('EX-05', 'Results', 'Key', 'T1005|IR-NYC');
    expect(cellShape(t1005['Notional_Match']!)).toEqual(b(false));
    expect(cellShape(t1005['All Match']!)).toEqual(b(false));

    const t1011 = await rowWhere('EX-05', 'Results', 'Key', 'T1011|FX-LDN');
    expect(cellShape(t1011['All Match']!)).toEqual(t('Only in Comparison.xlsx'));
    expect(cellShape(t1011['Key Status']!)).toEqual(t('Only in Comparison.xlsx'));
    for (const [header, value] of Object.entries(t1011)) {
      if (header.endsWith('_Reference.xlsx') || header.endsWith('_Match')) expect(cellShape(value), header).toEqual(E);
    }

    const annotated = sheetTable(await sheet('EX-05', 'Annotated Comparison'));
    const at = (row: number, header: string) => cellShape(annotated.rows[row - 2]![annotated.headers.indexOf(header)]!);
    expect(at(2, 'Notional')).toEqual(n(1250000, '#,##0.00'));
    expect(at(2, 'Trade Date')).toEqual(d('2027-03-01'));
    expect(at(2, 'Rate')).toEqual(n(0.0425, '0.00%'));
    expect(at(2, 'Notional_Match')).toEqual(b(true));
    expect(at(6, 'Notional_Match')).toEqual(b(false));
  });

  it('writes Excel error values as the text of the code (BL-06)', async () => {
    const b0601 = await rowWhere('BL-06', 'Results', 'Key', 'B0601');
    expect(cellShape(b0601['Notional_Comparison.xlsx']!)).toEqual(t('#N/A'));
    expect(cellShape(b0601['Notional_Reference.xlsx']!)).toEqual(t('#REF!'));
    expect(cellShape(b0601['Notional_Match']!)).toEqual(b(false));
    const b0602 = await rowWhere('BL-06', 'Results', 'Key', 'B0602');
    expect(cellShape(b0602['Notional_Comparison.xlsx']!)).toEqual(t('#N/A'));
    expect(cellShape(b0602['Notional_Reference.xlsx']!)).toEqual(n(5));
  });

  it('fills a compared value that is itself FALSE light red, as on screen (TX-05, Phase 5 decision F6)', async () => {
    const x0502 = await rowWhere('TX-05', 'Results', 'Key', 'X0502');
    expect(cellShape(x0502['Confirmed_Reference.xlsx']!)).toEqual(b(false));
    expect(fillOf(x0502['Confirmed_Reference.xlsx']!)).toBe(FILL_FALSE);
    expect(fillOf(x0502['Confirmed_Comparison.xlsx']!)).toBeNull();
  });

  it('writes booleans as booleans and text as text (TX-05)', async () => {
    const x0501 = await rowWhere('TX-05', 'Results', 'Key', 'X0501');
    expect(cellShape(x0501['Confirmed_Comparison.xlsx']!)).toEqual(b(true));
    expect(cellShape(x0501['Confirmed_Reference.xlsx']!)).toEqual(t('true'));
    const x0502 = await rowWhere('TX-05', 'Results', 'Key', 'X0502');
    expect(cellShape(x0502['Confirmed_Reference.xlsx']!)).toEqual(b(false));
    expect(cellShape(x0502['Confirmed_Comparison.xlsx']!)).toEqual(t('false'));
    const x0503 = await rowWhere('TX-05', 'Results', 'Key', 'X0503');
    expect(cellShape(x0503['Confirmed_Reference.xlsx']!)).toEqual(b(true));
    expect(cellShape(x0503['Confirmed_Comparison.xlsx']!)).toEqual(b(true));
    for (const row of [x0501, x0502, x0503]) expect(cellShape(row['Confirmed_Match']!)).toEqual(b(true));
  });

  it('writes date cells as real dates and text dates as text (DT-01)', async () => {
    const d0102 = await rowWhere('DT-01', 'Results', 'Key', 'D0102');
    expect(cellShape(d0102['Trade Date_Reference.xlsx']!)).toEqual(d('2027-06-30'));
    expect(cellShape(d0102['Trade Date_Comparison.xlsx']!)).toEqual(d('2027-06-30'));
    const d0101 = await rowWhere('DT-01', 'Results', 'Key', 'D0101');
    expect(cellShape(d0101['Trade Date_Reference.xlsx']!)).toEqual(d('2027-03-15'));
    expect(cellShape(d0101['Trade Date_Comparison.xlsx']!)).toEqual(t('15/03/2027'));
  });

  it('writes aggregated results as numbers (AG-01)', async () => {
    for (const [key, sum] of [['T0101', 1000000], ['T0102', 400000], ['T0103', 500000]] as const) {
      const row = await rowWhere('AG-01', 'Results', 'Key', key);
      const shape = cellShape(row['Notional_Comparison.xlsx']!);
      expect(shape.type, key).toBe('number');
      expect(shape.type === 'number' && shape.number, key).toBe(sum);
    }
  });

  it('writes the error cell of EX-08 as text on the Annotated Comparison and Results sheets', async () => {
    const annotated = sheetTable(await sheet('EX-08', 'Annotated Comparison'));
    expect(cellShape(annotated.rows[5 - 2]![annotated.headers.indexOf('Counterparty')]!)).toEqual(t('#N/A'));
    const e0803 = await rowWhere('EX-08', 'Results', 'Key', 'E0803|IR-LDN');
    expect(cellShape(e0803['Counterparty_Comparison.xlsx']!)).toEqual(t('#N/A'));
  });
});

/** The coordinates (`Key column`) of the cells of a sheet with a fill, and the fill. */
async function fills(run: string, name: string, keyColumn: string): Promise<string[]> {
  const { headers, rows } = sheetTable(await sheet(run, name));
  const k = headers.indexOf(keyColumn);
  const filled: string[] = [];
  rows.forEach((row, r) =>
    row.forEach((cell, c) => {
      const fill = fillOf(cell);
      if (fill) filled.push(`${keyColumn === 'row' ? r + 2 : cellDisplay(row[k]!)} ${headers[c]} ${fill}`);
    }),
  );
  return filled.sort();
}

describe('EX-06 formatting', () => {
  it('fills exactly the FALSE and Only in Comparison cells of the Results sheet (run EX-06)', async () => {
    const red = (cell: string) => `${cell} ${FILL_FALSE}`;
    const amber = (cell: string) => `${cell} ${FILL_ONLY_IN_COMPARISON}`;
    expect(await fills('EX-06', 'Results', 'Key')).toEqual(
      [
        red('T1005|IR-NYC Notional_Match'),
        red('T1005|IR-NYC All Match'),
        red('T1008|CR-LDN Trade Date_Match'),
        red('T1008|CR-LDN All Match'),
        red('T1010|EQ-HKG Counterparty_Match'),
        red('T1010|EQ-HKG All Match'),
        red('T1012|FX-LDN Rate_Match'),
        red('T1012|FX-LDN All Match'),
        red('T1014|IR-NYC Notional_Match'),
        red('T1014|IR-NYC Rate_Match'),
        red('T1014|IR-NYC All Match'),
        amber('T1011|FX-LDN Key Status'),
        amber('T1011|FX-LDN All Match'),
        amber('T1015|IR-NYC Key Status'),
        amber('T1015|IR-NYC All Match'),
      ].sort(),
    );
  });

  it('fills the FALSE Match cells of the Annotated Comparison sheet light red (runs EX-06 and EX-08)', async () => {
    const red = (await fills('EX-06', 'Annotated Comparison', 'row')).filter((cell) => cell.endsWith(FILL_FALSE));
    expect(red).toEqual(
      [
        `6 Notional_Match ${FILL_FALSE}`,
        `9 Trade Date_Match ${FILL_FALSE}`,
        `11 Counterparty_Match ${FILL_FALSE}`,
        `13 Rate_Match ${FILL_FALSE}`,
        `15 Notional_Match ${FILL_FALSE}`,
        `15 Rate_Match ${FILL_FALSE}`,
      ].sort(),
    );
    expect((await fills('EX-08', 'Annotated Comparison', 'row')).filter((cell) => cell.endsWith(FILL_FALSE))).toEqual(
      [`3 Notional_Match ${FILL_FALSE}`, `5 Counterparty_Match ${FILL_FALSE}`].sort(),
    );
  });

  it('colour-codes the header cells of each compared column and frames its columns (decision F18)', async () => {
    const expectBands = async (name: string, groups: string[][], others: string[]) => {
      const ws = await sheet('EX-06', name);
      const { headers, rows } = sheetTable(ws);
      groups.forEach((group, i) => {
        for (const header of group) expect(fillOf(ws.getRow(1).getCell(headers.indexOf(header) + 1)), `${name} ${header}`).toBe(BAND_FILLS[i % BAND_FILLS.length]);
        const first = headers.indexOf(group[0]!) + 1;
        const last = headers.indexOf(group.at(-1)!) + 1;
        for (let r = 1; r <= rows.length + 1; r++) {
          expect(ws.getRow(r).getCell(first).border?.left?.style, `${name} row ${r} ${group[0]}`).toBe('medium');
          expect(ws.getRow(r).getCell(last).border?.right?.style, `${name} row ${r} ${group.at(-1)}`).toBe('medium');
        }
      });
      for (const header of others) expect(fillOf(ws.getRow(1).getCell(headers.indexOf(header) + 1)), `${name} ${header}`).toBeNull();
    };
    const columns = ['Notional', 'Trade Date', 'Counterparty', 'Rate'];
    await expectBands('Results', columns.map((c) => [`${c}_Reference.xlsx`, `${c}_Comparison.xlsx`, `${c}_Match`]), ['Key', 'Key Status', 'Duplicate Note', 'All Match']);
    await expectBands('Annotated Comparison', columns.map((c) => [c, `${c}_Reference.xlsx`, `${c}_Match`]), ['Key', 'Key Status', 'Duplicate Note', 'Trade ID', 'Book', 'Currency']);
    // The four compared columns get four different colours.
    expect(new Set(BAND_FILLS).size).toBe(4);
  });

  it.each(['EX-06', 'AG-01'])('makes row 1 of every sheet of run %s a bold, frozen header row with a filter', async (run) => {
    for (const ws of (await exported(run)).worksheets) {
      const width = ws.getRow(1).cellCount;
      expect(width, ws.name).toBeGreaterThan(0);
      for (let c = 1; c <= width; c++) {
        const cell = ws.getRow(1).getCell(c);
        if (cell.value !== null) expect(cell.font?.bold, `${ws.name} ${cell.address}`).toBe(true);
      }
      const view = ws.views[0] as ExcelJS.WorksheetViewFrozen;
      expect(view.state, ws.name).toBe('frozen');
      expect(view.ySplit, ws.name).toBe(1);
      const lastColumn = ws.getRow(1).getCell(width).address.replace(/\d+$/, '');
      expect(ws.autoFilter, ws.name).toBe(`A1:${lastColumn}1`);
    }
  });
});

// ---- EX-07: the Results sheet against the screen, for every run with a grid -------------------------------------

const expectedFiles: ExpectedFile[] = readdirSync(path.join(TEST_DATA, 'expected'))
  .filter((name) => name.endsWith('.json'))
  .map((name) => loadExpected(name.replace(/\.json$/, '')));

/** Every run of the scenarios EX-07 references that produces a results grid, with the expectation its chain ends at. */
function gridRuns(): { run: string; expectation: RunExpectation }[] {
  const references = loadExpected('EX-07').references ?? [];
  const runs: { run: string; expectation: RunExpectation }[] = [];
  for (const id of references) {
    for (const run of loadExpected(id).runs) {
      if (run.scope === 'blocked') continue;
      const expectation = run.scope === 'sameResultsAs' ? findRunExpectation(run.sameResultsAs, expectedFiles) : run;
      if (expectation.scope === 'blocked') continue;
      if (!runs.some((known) => known.run === run.run)) runs.push({ run: run.run, expectation });
    }
  }
  return runs;
}

const matchText = (match: boolean | null) => (match === null ? '' : match ? 'TRUE' : 'FALSE');

describe('EX-07 Results sheet against the screen', () => {
  const runs = gridRuns();

  it('covers every run with a grid', () => {
    expect(runs.length).toBeGreaterThan(120);
  });

  it.each(runs.map((entry) => [entry.run, entry]))('run %s', async (run, { expectation }) => {
    const outcome = runFull(run);
    if (outcome.kind !== 'results') throw new Error(`run ${run} is blocked`);
    const { headers, rows } = sheetTable(await sheet(run, 'Results'));
    // The screen: the results grid's columns, display text and highlights (src/ui/state/results.ts), with the side
    // labels in full (F26).
    const labels = sideLabels(outcome.setup);
    const columns = gridColumns(outcome.results.compareColumns, labels);
    expect(headers).toEqual(columns.map((column) => column.header));
    expect(rows.length).toBe(outcome.results.grid.length);
    outcome.results.grid.forEach((gridRow, r) => {
      const screen = gridRowTexts(gridRow, labels);
      const highlights = gridRowHighlights(gridRow);
      columns.forEach(({ id, header }, c) => {
        const cell = rows[r]![c]!;
        const where = `run ${run}, key ${gridRow.key}, column ${header}`;
        expect(cellDisplay(cell), where).toBe(screen[id]);
        const highlight = highlights[id];
        expect(fillOf(cell), where).toBe(highlight === 'false' ? FILL_FALSE : highlight === 'only-in-comparison' ? FILL_ONLY_IN_COMPARISON : null);
        if (id === 'All Match' || id.endsWith('_Match')) {
          const shape = cellShape(cell);
          expect(['boolean', 'empty'].includes(shape.type) || (shape.type === 'text' && shape.text === onlyInText(labels.comparison)), where).toBe(true);
        }
      });
    });
    // The expected grid, where the run's chain ends at a full expectation (as RS-08).
    if (expectation.scope !== 'full') return;
    expect(rows.map((row) => cellDisplay(row[0]!))).toEqual(expectation.grid.map((row) => row.key));
    const onlyIn = onlyInText(labels.comparison);
    expectation.grid.forEach((want, r) => {
      const got = Object.fromEntries(columns.map(({ id }, c) => [id, cellDisplay(rows[r]![c]!)]));
      expect(got['Key Status']).toBe(want.keyStatus === 'Only in Comparison' ? onlyIn : want.keyStatus);
      expect(got['Duplicate Note']).toBe(labelledNote(want.duplicateNote, labels));
      expect(got['All Match']).toBe(want.allMatch === 'Only in Comparison' ? onlyIn : want.allMatch ? 'TRUE' : 'FALSE');
      for (const column of want.columns) {
        const where = `run ${run}, key ${want.key}, column ${column.column}`;
        expect(got[`${column.column}_Reference`], where).toBe(column.reference === null ? '' : expectedDisplay(column.reference));
        expect(got[`${column.column}_Comparison`], where).toBe(expectedDisplay(column.comparison));
        expect(got[`${column.column}_Match`], where).toBe(matchText(column.match));
      }
    });
  });
});

/** An expected Duplicate Note (worded with roles, as the engine stores it) worded with the side labels (F26). */
function labelledNote(note: string, labels: SideLabels): string {
  if (note === '') return '';
  return note
    .split('; ')
    .map((part) => {
      const match = /^(Comparison|Reference): (first|last) of (\d+) rows used$/.exec(part);
      if (!match) throw new Error(`unexpected Duplicate Note part: ${part}`);
      return `${match[1] === 'Comparison' ? labels.comparison : labels.reference}: ${match[2]} of ${match[3]} rows used`;
    })
    .join('; ');
}

// ---- EX-08: Annotated Comparison ------------------------------------------------------------------------------

describe('EX-08 Annotated Comparison', () => {
  it('inserts the added columns, keeps source row numbers and renames a clashing header (run EX-08)', async () => {
    const { headers, rows } = sheetTable(await sheet('EX-08', 'Annotated Comparison'));
    expect(headers).toEqual([
      'Key', 'Key Status', 'Duplicate Note', 'Trade ID', 'Book', 'Notional', 'Notional_Reference.xlsx (2)', 'Notional_Match',
      'Notional_Reference.xlsx', 'Counterparty', 'Counterparty_Reference.xlsx', 'Counterparty_Match', 'Currency',
    ]);
    expect(rows.map(shapes)).toEqual([
      [t('E0801|FX-LDN'), t('Found'), E, t('E0801'), t('FX-LDN'), n(1000000), n(1000000), b(true), n(1000000), t('Barclays'), t('Barclays'), b(true), t('USD')],
      [t('E0802|FX-LDN'), t('Found'), E, t('E0802'), t('FX-LDN'), n(2000000), n(2500000), b(false), n(2400000), t('HSBC'), t('HSBC'), b(true), t('GBP')],
      headers.map(() => E),
      [t('E0803|IR-LDN'), t('Found'), E, t('E0803'), t('IR-LDN'), n(500000), n(500000), b(true), n(500000), t('#N/A'), t('UBS'), b(false), t('EUR')],
      [t('E0804|CR-LDN'), t('Only in Comparison.xlsx'), E, t('E0804'), t('CR-LDN'), n(750000), E, E, n(750000), t('Nomura'), E, E, t('USD')],
    ]);
  });

  it('sets Key Status per row and carries the Duplicate Note (run DU-06)', async () => {
    const { headers, rows } = sheetTable(await sheet('DU-06', 'Annotated Comparison'));
    expect(headers).toEqual([
      'Key', 'Key Status', 'Duplicate Note', 'Trade ID', 'Notional', 'Notional_Reference.xlsx', 'Notional_Match', 'Counterparty',
      'Counterparty_Reference.xlsx', 'Counterparty_Match',
    ]);
    const at = (row: number, header: string) => cellDisplay(rows[row - 2]![headers.indexOf(header)]!);
    expect([at(2, 'Key'), at(2, 'Key Status'), at(2, 'Duplicate Note'), at(2, 'Notional_Reference.xlsx'), at(2, 'Notional_Match')]).toEqual(['T8601', 'Found', '', '1000000', 'TRUE']);
    expect([at(3, 'Key'), at(3, 'Key Status'), at(3, 'Duplicate Note'), at(3, 'Notional'), at(3, 'Notional_Reference.xlsx'), at(3, 'Notional_Match')]).toEqual([
      'T8602', 'Found', 'Comparison.xlsx: first of 3 rows used', '2000000', '3000000', 'FALSE',
    ]);
    expect(fillOf(rows[1]![headers.indexOf('Notional_Match')]!)).toBe(FILL_FALSE);
    expect([at(3, 'Counterparty_Reference.xlsx'), at(3, 'Counterparty_Match')]).toEqual(['HSBC', 'TRUE']);
    for (const row of [4, 5]) expect([at(row, 'Key'), at(row, 'Key Status')]).toEqual(['T8602', 'Duplicate (not used)']);
    expect([at(6, 'Key'), at(6, 'Key Status'), at(6, 'Duplicate Note'), at(6, 'Notional_Reference.xlsx'), at(6, 'Notional_Match')]).toEqual([
      'T8603', 'Found', 'Reference.xlsx: first of 2 rows used', '500000', 'TRUE',
    ]);
    expect([at(7, 'Key'), at(7, 'Key Status'), at(7, 'Duplicate Note'), at(7, 'Notional_Reference.xlsx'), at(7, 'Notional_Match')]).toEqual([
      'T8604', 'Found', 'Comparison.xlsx: first of 2 rows used; Reference.xlsx: first of 2 rows used', '750000', 'TRUE',
    ]);
    expect([at(8, 'Key'), at(8, 'Key Status')]).toEqual(['T8604', 'Duplicate (not used)']);
  });

  it('sets Key Status under Exclude (run DU-04)', async () => {
    const { headers, rows } = sheetTable(await sheet('DU-04', 'Annotated Comparison'));
    const at = (row: number, header: string) => cellDisplay(rows[row - 2]![headers.indexOf(header)]!);
    expect([2, 3, 4, 5, 6, 7].map((row) => [at(row, 'Key'), at(row, 'Key Status')])).toEqual([
      ['T8401', 'Found'],
      ['T8402', 'Duplicate (excluded)'],
      ['T8403', 'Only in Comparison.xlsx'],
      ['T8402', 'Duplicate (excluded)'],
      ['T8405', 'Duplicate (excluded)'],
      ['T8405', 'Duplicate (excluded)'],
    ]);
    expect(['Notional_Reference.xlsx', 'Notional_Match', 'Counterparty_Reference.xlsx', 'Counterparty_Match'].map((h) => at(2, h))).toEqual(['1000000', 'TRUE', 'Barclays', 'TRUE']);
    expect(['Notional_Reference.xlsx', 'Notional_Match', 'Counterparty_Reference.xlsx', 'Counterparty_Match'].map((h) => at(4, h))).toEqual(['', '', '', '']);
  });

  it('holds the sheet after unmerging (run IN-16)', async () => {
    const ws = await sheet('IN-16', 'Annotated Comparison');
    expect(Object.keys((ws as unknown as { _merges: Record<string, unknown> })._merges)).toEqual([]);
    const { headers, rows } = sheetTable(ws);
    const at = (row: number, header: string) => cellDisplay(rows[row - 2]![headers.indexOf(header)]!);
    expect([2, 3, 4, 5].map((row) => at(row, 'Counterparty'))).toEqual(['Barclays', 'Barclays', 'Barclays', 'HSBC']);
    expect([2, 3, 4, 5].map((row) => at(row, 'Counterparty_Match'))).toEqual(['TRUE', 'TRUE', 'TRUE', 'TRUE']);
  });

  it('keeps skipped empty rows in place with blank added columns (run IN-14)', async () => {
    const { headers, rows } = sheetTable(await sheet('IN-14', 'Annotated Comparison'));
    const at = (row: number, header: string) => cellDisplay(rows[row - 2]![headers.indexOf(header)]!);
    expect([2, 4, 6].map((row) => [at(row, 'Key'), at(row, 'Key Status'), at(row, 'Notional_Match'), at(row, 'Counterparty_Match')])).toEqual([
      ['T8201', 'Found', 'TRUE', 'TRUE'],
      ['T8202', 'Found', 'TRUE', 'TRUE'],
      ['T8203', 'Found', 'TRUE', 'TRUE'],
    ]);
    const added = ['Key', 'Key Status', 'Duplicate Note', 'Notional_Reference.xlsx', 'Notional_Match', 'Counterparty_Reference.xlsx', 'Counterparty_Match'];
    for (const row of [3, 5]) for (const header of added) expect(at(row, header), `row ${row} ${header}`).toBe('');
    expect(rows[3 - 2]!.map(cellShape)).toEqual(headers.map(() => E));
  });
});

// ---- EX-09: Duplicates ----------------------------------------------------------------------------------------

describe('EX-09 Duplicates sheet', () => {
  const sortRows = (rows: CellShape[][]) => [...rows].map((row) => JSON.stringify(row)).sort();

  it('lists every row of every duplicate key from both sides, laid out as in SPEC §6.7 (run EX-09)', async () => {
    const { headers, rows } = sheetTable(await sheet('EX-09', 'Duplicates'));
    expect(headers).toEqual([
      'Side', 'Source Row', 'Key', 'Key Status', 'Handling Applied', 'Differing Columns', 'Trade ID', 'Notional / Notional Amt',
      'Quantity', 'Counterparty', 'Book', 'Trader', 'Region', 'Status',
    ]);
    const lead = (side: string, row: number, key: string, differing: CellShape) => [t(side), n(row), t(key), t('Duplicate (excluded)'), t('Excluded'), differing, t(key)];
    const differs = t('Notional / Notional Amt, Trader, Status');
    expect(sortRows(rows.map(shapes))).toEqual(
      sortRows([
        [...lead('Comparison.xlsx', 2, 'T9201', differs), n(1000000, '#,##0.00'), n(100), t('Barclays'), t('FX-LDN'), t('A. Shah'), E, E],
        [...lead('Comparison.xlsx', 3, 'T9201', differs), n(1250000, '#,##0.00'), n(100), t('BARCLAYS'), t('FX-LDN'), t('R. Iyer'), E, E],
        [...lead('Reference.xlsx', 2, 'T9201', differs), t('1,000,000.00'), t('100.00'), t('barclays'), E, E, t('EMEA'), t('Live')],
        [...lead('Reference.xlsx', 3, 'T9201', differs), n(1000000), n(100), t('Barclays'), E, E, t('EMEA'), t('Amended')],
        [...lead('Comparison.xlsx', 5, 'T9203', E), n(500000, '#,##0.00'), n(50), t('UBS'), t('FX-LDN'), t('R. Iyer'), E, E],
        [...lead('Comparison.xlsx', 6, 'T9203', E), n(500000, '#,##0.00'), n(50), t('UBS'), t('FX-LDN'), t('R. Iyer'), E, E],
        [...lead('Reference.xlsx', 5, 'T9203', E), n(500000), n(50), t('UBS'), E, E, t('EMEA'), t('Live')],
      ]),
    );
  });

  it('gives Key Status and Handling Applied under First occurrence (run DU-06)', async () => {
    const { headers, rows } = sheetTable(await sheet('DU-06', 'Duplicates'));
    expect(headers).toEqual(['Side', 'Source Row', 'Key', 'Key Status', 'Handling Applied', 'Differing Columns', 'Trade ID', 'Notional', 'Counterparty']);
    expect(rows.length).toBe(11);
    const t8604 = rows.map(shapes).filter((row) => JSON.stringify(row[2]) === JSON.stringify(t('T8604')));
    expect(sortRows(t8604)).toEqual(
      sortRows([
        [t('Comparison.xlsx'), n(7), t('T8604'), t('Found'), t('First row used'), t('Notional'), t('T8604'), n(750000), t('Nomura')],
        [t('Comparison.xlsx'), n(8), t('T8604'), t('Duplicate (not used)'), t('First row used'), t('Notional'), t('T8604'), n(800000), t('Nomura')],
        [t('Reference.xlsx'), n(6), t('T8604'), t('Found'), t('First row used'), t('Notional'), t('T8604'), n(750000), t('Nomura')],
        [t('Reference.xlsx'), n(7), t('T8604'), t('Duplicate (not used)'), t('First row used'), t('Notional'), t('T8604'), n(800000), t('Nomura')],
      ]),
    );
    const status = (side: string, row: number) =>
      cellDisplay(rows.find((cells) => cellDisplay(cells[0]!) === side && cellDisplay(cells[1]!) === String(row))![3]!);
    expect([status('Comparison.xlsx', 3), status('Comparison.xlsx', 4), status('Comparison.xlsx', 5)]).toEqual(['Found', 'Duplicate (not used)', 'Duplicate (not used)']);
    expect([status('Reference.xlsx', 4), status('Reference.xlsx', 5)]).toEqual(['Found', 'Duplicate (not used)']);
    expect([status('Comparison.xlsx', 6), status('Reference.xlsx', 3)]).toEqual(['Found', 'Found']);
  });
});

// ---- RF-16: row filters in the export (F31, design §10) --------------------------------------------------------

describe('RF-16 row filters in the export', () => {
  it('keeps every Comparison source row on the Annotated Comparison sheet; the filtered-out row is marked and unhighlighted', async () => {
    const { headers, rows } = sheetTable(await sheet('RF-16', 'Annotated Comparison'));
    expect(headers).toEqual(['Key', 'Key Status', 'Duplicate Note', 'Trade ID', 'Desk', 'Notional', 'Notional_Reference.xlsx', 'Notional_Match']);
    expect(rows.map(shapes)).toEqual([
      [t('T0401'), t('Found'), E, t('T0401'), t('FX-LDN'), n(1), n(1), b(true)],
      [t('T0402'), t('Filtered out'), E, t('T0402'), t('IR-LDN'), n(2), E, E],
      [t('T0403'), t('Found'), E, t('T0403'), t('FX-LDN'), n(3), n(3), b(true)],
    ]);
    // Source row 3 is sheet row 3: no cell of the filtered-out row has a fill.
    expect(rows[3 - 2]!.map(fillOf)).toEqual(headers.map(() => null));
  });

  it('gives no fill to a filtered-out row, even to a cell showing FALSE (SPEC §9.4, ruling R17)', async () => {
    // RF-16's run with the filtered-out row holding FALSE as text in Desk and as a boolean in Notional.
    const outcome = runFull('RF-16');
    if (outcome.kind !== 'results') throw new Error('run RF-16 is blocked');
    const { results } = outcome;
    const removed = results.comparison.filteredOutRows;
    expect(removed.map((row) => row.row)).toEqual([3]);
    const cells = [...removed[0]!.cells];
    cells[1] = { type: 'text', text: 'FALSE' };
    cells[2] = { type: 'boolean', boolean: false };
    const changed = { ...results, comparison: { ...results.comparison, filteredOutRows: [{ ...removed[0]!, cells }] } };
    const workbook = await openWorkbook(await buildExportWorkbook({ results: changed, ranAt: RAN_AT, sheets: outcome.sheets }));
    const { headers, rows } = sheetTable(workbook.getWorksheet('Annotated Comparison')!);
    expect(shapes(rows[3 - 2]!)).toEqual([t('T0402'), t('Filtered out'), E, t('T0402'), t('FALSE'), b(false), E, E]);
    expect(rows[3 - 2]!.map(fillOf)).toEqual(headers.map(() => null));
  });

  it('adds the row filter lines to the Summary sheet', async () => {
    const records = sheetRecords(await sheet('RF-16', 'Summary'));
    const rowOf = (section: string, item: string) => records.find((record) => record.Section === section && record.Item === item);
    expect(rowOf('Row counts', 'Comparison.xlsx: Removed by row filters')?.Value).toBe('1');
    expect(rowOf('Row counts', 'Reference.xlsx: Removed by row filters')?.Value).toBe('0');
    expect(rowOf('Row counts', 'Comparison.xlsx: Hidden or filtered in Excel')?.Value).toBe('0');
    expect(rowOf('Row counts', 'Comparison.xlsx: Hidden or filtered rows')).toBeUndefined();
    expect(rowOf('Key counts', 'Only in Reference.xlsx, of which match rows the row filters removed from Comparison.xlsx')?.Value).toBe('1');
    expect(rowOf('Run settings', 'Row filter 1: Comparison (Comparison.xlsx)')?.Value).toBe('Desk Equal to FX-LDN');
    expect(rowOf('Note', 'Hidden and filtered rows')?.Value).toBe('Neither sheet has rows hidden or filtered in Excel. The row filters were then applied.');

    // The sheet's own order: Source rows, Removed by row filters; the sub-line right after its Only in line; the filter
    // line after the Compare Pair rows and before the Aggregation rows.
    const items = records.map((record) => record.Item!);
    const at = (item: string) => items.indexOf(item);
    expect(at('Comparison.xlsx: Removed by row filters')).toBe(at('Comparison.xlsx: Source rows') + 1);
    expect(at('Only in Reference.xlsx, of which match rows the row filters removed from Comparison.xlsx')).toBe(at('Only in Reference.xlsx') + 1);
    expect(at('Row filter 1: Comparison (Comparison.xlsx)')).toBe(at('Compare Pair 1') + 1);
    expect(at('Aggregation: Comparison (Comparison.xlsx)')).toBe(at('Row filter 1: Comparison (Comparison.xlsx)') + 1);
  });

  it('writes nothing about row filters when there are none (run EX-04)', async () => {
    const items = sheetRecords(await sheet('EX-04', 'Summary')).map((record) => record.Item!);
    expect(items.filter((item) => /row filter|Removed by/i.test(item))).toEqual([]);
  });
});
