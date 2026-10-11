/**
 * Export to Excel (SPEC §9.4) in the browser: writing the workbook into the folder (EX-01, EX-02), the download when
 * write access is denied (EX-03) and in read-only folder mode (EX-11), and source files left unchanged (IN-23).
 * Chromium runs live folder mode, WebKit read-only folder mode. The browser clock is fixed at 09:30 on 1 April 2027 in
 * Asia/Kolkata, so the file name's time stamp is known. Workbook contents are checked in detail by the Node tests
 * (tests/export/); here each workbook is compared cell by cell with the one Node builds for the same run.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from './support/fixtures';
import { runSetupToResults } from './support/app';
import { setupPath } from './support/expect-results';
import {
  EXPORT_TIME_ZONE,
  MAIN_EXPORT_BASE,
  expectedExportSnapshot,
  exportAsDownload,
  exportSnapshot,
  exportToFolder,
  fixExportClock,
  sha256,
  sourceHashes,
} from './support/export';
import { TEST_DATA } from './support/folder';

test.use({ timezoneId: EXPORT_TIME_ZONE });

const SOURCES = ['Comparison.xlsx', 'Reference.xlsx'];
const MAIN_FILES = [...SOURCES];

const originalHashes = () => Object.fromEntries(SOURCES.map((name) => [name, sha256(readFileSync(path.join(TEST_DATA, name)))]));

test.describe('live folder mode', () => {
  test.beforeEach(({ browserName }) => {
    test.skip(browserName !== 'chromium', 'live folder mode runs in Chromium');
  });

  test('EX-01 writes the workbook into the folder, named after both files and the time', async ({ page, folder }) => {
    await fixExportClock(page);
    await folder.fill({ only: MAIN_FILES });
    await folder.choose();
    await runSetupToResults(page, setupPath('EX-01'));
    const before = await folder.names();
    const exported = await exportToFolder(page, folder);
    expect(exported.name).toBe(`${MAIN_EXPORT_BASE}.xlsx`);
    expect(exported.name).toMatch(/^Comparison_vs_Reference_\d{8}_\d{4}\.xlsx$/);
    expect((await folder.names()).sort()).toEqual([...before, exported.name].sort());
    expect(await exportSnapshot(exported.bytes)).toEqual(await expectedExportSnapshot('EX-01'));
    expect(await sourceHashes(folder, SOURCES)).toEqual(originalHashes());
  });

  test('EX-02 adds _2 and _3 to later exports in the same minute and never overwrites', async ({ page, folder }) => {
    await fixExportClock(page);
    await folder.fill({ only: MAIN_FILES });
    await folder.choose();
    await runSetupToResults(page, setupPath('EX-02'));
    const first = await exportToFolder(page, folder);
    expect(first.name).toBe(`${MAIN_EXPORT_BASE}.xlsx`);
    const second = await exportToFolder(page, folder);
    expect(second.name).toBe(`${MAIN_EXPORT_BASE}_2.xlsx`);
    expect(second.name).toMatch(/^Comparison_vs_Reference_\d{8}_\d{4}_2\.xlsx$/);
    expect(sha256(await folder.read(first.name)), 'the first export is unchanged').toBe(sha256(first.bytes));
    const third = await exportToFolder(page, folder);
    expect(third.name).toBe(`${MAIN_EXPORT_BASE}_3.xlsx`);
    expect(sha256(await folder.read(first.name))).toBe(sha256(first.bytes));
    expect(sha256(await folder.read(second.name))).toBe(sha256(second.bytes));
  });

  test('EX-02 adds _2 when a file with the name is already in the folder', async ({ page, folder }) => {
    await fixExportClock(page);
    await folder.fill({ only: MAIN_FILES });
    const placeholder = Buffer.from('an existing file');
    await folder.putBytes(`${MAIN_EXPORT_BASE}.xlsx`, placeholder);
    await folder.choose();
    await runSetupToResults(page, setupPath('EX-02'));
    const first = await exportToFolder(page, folder);
    expect(first.name).toBe(`${MAIN_EXPORT_BASE}_2.xlsx`);
    expect(await folder.read(`${MAIN_EXPORT_BASE}.xlsx`)).toEqual(placeholder);
  });

  test.describe('with write access denied', () => {
    test.use({ denyWrite: true });

    test('EX-03 offers the workbook as a download and writes nothing to the folder', async ({ page, folder }) => {
      await fixExportClock(page);
      await folder.fill({ only: MAIN_FILES });
      await folder.choose();
      await runSetupToResults(page, setupPath('EX-03'));
      const before = (await folder.names()).sort();
      const exported = await exportAsDownload(page);
      expect(exported.name).toBe(`${MAIN_EXPORT_BASE}.xlsx`);
      expect(exported.name).toMatch(/^Comparison_vs_Reference_\d{8}_\d{4}\.xlsx$/);
      expect((await folder.names()).sort(), 'the folder is unchanged').toEqual(before);
      await expect(page.getByTestId('export-notice')).toHaveAttribute('data-tone', 'info');
      await expect(page.getByTestId('results-screen')).toBeVisible();
      expect(await exportSnapshot(exported.bytes)).toEqual(await expectedExportSnapshot('EX-03'));
      expect(await sourceHashes(folder, SOURCES)).toEqual(originalHashes());
    });
  });
});

test.describe('read-only folder mode', () => {
  test.beforeEach(({ browserName }) => {
    test.skip(browserName !== 'webkit', 'read-only folder mode runs in WebKit');
  });

  test('EX-11 saves the workbook as a download with the same name and contents as live folder mode', async ({ page, folder }) => {
    await fixExportClock(page);
    await folder.fill({ only: MAIN_FILES });
    await folder.choose();
    await runSetupToResults(page, setupPath('EX-11'));
    const before = (await folder.names()).sort();
    const exported = await exportAsDownload(page);
    expect(exported.name).toBe(`${MAIN_EXPORT_BASE}.xlsx`);
    expect(exported.name).toMatch(/^Comparison_vs_Reference_\d{8}_\d{4}\.xlsx$/);
    // EX-01 checks that live folder mode writes this same workbook (both are compared with the Node-built one).
    expect(await exportSnapshot(exported.bytes)).toEqual(await expectedExportSnapshot('EX-11'));
    expect((await folder.names()).sort(), 'nothing is written into the folder').toEqual(before);
    expect(await sourceHashes(folder, SOURCES)).toEqual(originalHashes());
  });
});

test('IN-23 leaves the source files unchanged by a full run and an export', async ({ page, folder, browserName }) => {
  await fixExportClock(page);
  await folder.fill({ only: MAIN_FILES });
  await folder.choose();
  const before = await sourceHashes(folder, SOURCES);
  expect(before).toEqual(originalHashes());
  await runSetupToResults(page, setupPath('IN-23'));
  expect(await sourceHashes(folder, SOURCES), 'after the run').toEqual(before);
  if (browserName === 'chromium') await exportToFolder(page, folder);
  else await exportAsDownload(page);
  expect(await sourceHashes(folder, SOURCES), 'after the export').toEqual(before);
});
