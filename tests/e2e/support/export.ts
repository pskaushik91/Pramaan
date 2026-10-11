/**
 * Export to Excel from the e2e tests (SPEC §9.4): clicking the button, finding the workbook in the folder or in the
 * browser's downloads, and the workbook the same run gives when built in Node, to compare cell by cell.
 */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import { buildExportWorkbook } from '../../../src/export/workbook';
import { runFull } from '../../engine/harness';
import { openWorkbook, sheetTable, workbookSnapshot } from '../../export/read-export';
import type { TestFolder } from './folder';

/** 09:30 on 1 April 2027 in Asia/Kolkata, the browser time zone of the export tests (`test.use({ timezoneId })`). */
export const EXPORT_CLOCK = new Date(Date.UTC(2027, 3, 1, 4, 0));
export const EXPORT_TIME_ZONE = 'Asia/Kolkata';
export const EXPORT_RUN_TIME = '01/04/2027 09:30';
export const MAIN_EXPORT_BASE = 'Comparison_vs_Reference_20270401_0930';

/** Fixes the browser clock (not its timers) at EXPORT_CLOCK, so the file name's time stamp is known. */
export async function fixExportClock(page: Page): Promise<void> {
  await page.clock.setFixedTime(EXPORT_CLOCK);
}

export interface Exported {
  name: string;
  bytes: Buffer;
}

async function clickExport(page: Page): Promise<void> {
  const notice = page.getByTestId('export-notice');
  if (await notice.isVisible()) {
    await notice.getByRole('button').click();
    await expect(notice).toHaveCount(0);
  }
  await page.getByRole('button', { name: 'Export to Excel', exact: true }).click();
}

/**
 * Export to Excel, expecting the workbook to be written into the chosen folder (live folder mode with write access):
 * exactly one new file appears, and no download is offered.
 */
export async function exportToFolder(page: Page, folder: TestFolder): Promise<Exported> {
  const before = new Set(await folder.names());
  let downloads = 0;
  const onDownload = () => downloads++;
  page.on('download', onDownload);
  await clickExport(page);
  const notice = page.getByTestId('export-notice');
  await expect(notice).toHaveText(/^Exported .+ to the folder\.$/);
  const name = (await notice.textContent())!.match(/^Exported (.+) to the folder\.$/)![1]!;
  expect((await folder.names()).filter((file) => !before.has(file))).toEqual([name]);
  page.off('download', onDownload);
  expect(downloads, 'downloads offered').toBe(0);
  return { name, bytes: await folder.read(name) };
}

/** Export to Excel, expecting the workbook as a browser download (read-only folder mode, or write access denied). */
export async function exportAsDownload(page: Page): Promise<Exported> {
  const download = page.waitForEvent('download');
  await clickExport(page);
  const saved = await download;
  const name = saved.suggestedFilename();
  await expect(page.getByTestId('export-notice')).toHaveText(`Exported ${name} as a download.`);
  return { name, bytes: readFileSync((await saved.path())!) };
}

/**
 * Everything compared about an exported workbook (sheets, cells, types, number formats, fills, header formatting),
 * after checking that its Summary records the run at EXPORT_RUN_TIME.
 */
export async function exportSnapshot(bytes: Uint8Array): Promise<unknown> {
  const workbook = await openWorkbook(bytes);
  const summary = sheetTable(workbook.getWorksheet('Summary')!);
  const runTime = summary.rows.find((row) => row[1]!.value === 'Date and time of the run');
  expect(runTime?.[2]!.value, 'the Summary run time').toBe(EXPORT_RUN_TIME);
  return workbookSnapshot(workbook);
}

/**
 * The workbook Export to Excel gives for a run when Run was clicked at EXPORT_CLOCK, built in Node from the test
 * data. Its Summary run time is set to the browser's local time (the Node process may be in another time zone).
 */
export async function expectedExportSnapshot(run: string): Promise<unknown> {
  const outcome = runFull(run);
  if (outcome.kind !== 'results') throw new Error(`run ${run} is blocked`);
  const bytes = await buildExportWorkbook({ results: outcome.results, ranAt: EXPORT_CLOCK.getTime(), sheets: outcome.sheets });
  const workbook = await openWorkbook(bytes);
  const summary = workbook.getWorksheet('Summary')!;
  const row = sheetTable(summary).rows.find((cells) => cells[1]!.value === 'Date and time of the run')!;
  row[2]!.value = EXPORT_RUN_TIME;
  return workbookSnapshot(workbook);
}

export function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** The hashes of the source files in the folder now (IN-23). */
export async function sourceHashes(folder: TestFolder, names: string[]): Promise<Record<string, string>> {
  const hashes: Record<string, string> = {};
  for (const name of names) hashes[name] = sha256(await folder.read(name));
  return hashes;
}
